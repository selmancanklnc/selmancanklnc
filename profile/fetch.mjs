// Reads public GitHub data for the configured user and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN; without it, prints a message and exits cleanly so render falls back to sample data.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping fetch, the cards will use sample data.');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) {
    throw new Error(`GitHub GraphQL failed (${res.status}): ${JSON.stringify(json.errors ?? json)}`);
  }
  return json.data;
}

const login = config.username;

const profile = await gql(
  `query($login: String!) {
    user(login: $login) {
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        contributionYears
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }`,
  { login },
);
const user = profile.user;

// All-time commits: one contributions query per year the account was active.
let commits = 0;
for (const year of user.contributionsCollection.contributionYears) {
  const data = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) { contributionsCollection(from: $from, to: $to) { totalCommitContributions } }
    }`,
    { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
  );
  commits += data.user.contributionsCollection.totalCommitContributions;
}

// Owned public repositories: count, stars and language sizes (forks left out).
let repos = 0;
let stars = 0;
const languages = {};
let cursor = null;
do {
  const data = await gql(
    `query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            stargazerCount
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name color } }
            }
          }
        }
      }
    }`,
    { login, cursor },
  );
  const page = data.user.repositories;
  repos = page.totalCount;
  for (const repo of page.nodes) {
    stars += repo.stargazerCount;
    for (const edge of repo.languages.edges) {
      const entry = (languages[edge.node.name] ??= { size: 0, color: edge.node.color });
      entry.size += edge.size;
    }
  }
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

const days = user.contributionsCollection.contributionCalendar.weeks.flatMap((w) =>
  w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: d.contributionLevel })),
);

const out = {
  fetchedAt: new Date().toISOString(),
  login,
  stats: {
    commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos,
    followers: user.followers.totalCount,
  },
  languages,
  calendar: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    days,
  },
};

await mkdir(join(here, 'data'), { recursive: true });
await writeFile(join(here, 'data', 'github.json'), JSON.stringify(out, null, 2) + '\n');
console.log(
  `Saved ${login}: ${commits} commits, ${out.stats.pullRequests} PRs, ${out.stats.issues} issues, ${stars} stars, ${repos} repos, ${days.length} days.`,
);
