// Reads GitHub data for the configured user and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN; without it, prints a message and exits cleanly so render falls back to sample data.
// The counts cover every repository the token can read: the user's own token adds private ones,
// the Action's built-in token sees public ones only.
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

async function rest(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'profile-cards' },
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(`GitHub REST ${path} failed (${res.status}): ${JSON.stringify(json)}`);
  }
  return json;
}

const login = config.username;

const profile = await gql(
  `query($login: String!) {
    user(login: $login) {
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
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

// All-time commits: the contributions API reports organisation commits only as a private total,
// so commit search counts them instead (default branches of every repository the token can read).
const { total_count: commits } = await rest(`/search/commits?q=${encodeURIComponent(`author:${login}`)}&per_page=1`);

// Owned repositories, private ones included: count, stars and language sizes (forks left out).
let repos = 0;
let stars = 0;
const languages = {};
let cursor = null;
do {
  const data = await gql(
    `query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, isFork: false) {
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
