import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const USERNAME = "raosay";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "raosay-profile-bot",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function fetchJson(url) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function levelToNum(level) {
  const map = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };
  return map[level] ?? 0;
}

function formatUtcDate(date = new Date()) {
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const FALLBACK = {
  username: USERNAME,
  name: "raosay",
  sinceYear: 2015,
  yearsOnGithub: new Date().getUTCFullYear() - 2015,
  followers: 5,
  publicTotalRepos: 43,
  publicOriginalRepos: 17,
  publicStars: 2,
  contributions365d: 0,
  refreshedAt: formatUtcDate(),
  calendarWeeks: [],
};

async function main() {
  const outDir = path.resolve("data");
  const outFile = path.join(outDir, "profile.json");

  let existing = {};
  if (existsSync(outFile)) {
    try {
      existing = JSON.parse(await readFile(outFile, "utf8"));
    } catch {
      existing = {};
    }
  }

  const data = {
    ...FALLBACK,
    ...(typeof existing === "object" && existing ? existing : {}),
    username: USERNAME,
    sinceYear: 2015,
    yearsOnGithub: new Date().getUTCFullYear() - 2015,
    refreshedAt: formatUtcDate(),
    calendarWeeks: Array.isArray(existing.calendarWeeks) ? existing.calendarWeeks : [],
  };

  try {
    const [user, repos] = await Promise.all([
      fetchJson(`https://api.github.com/users/${USERNAME}`),
      fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`),
    ]);

    const publicRepos = repos.filter((r) => !r.private);
    const originals = publicRepos.filter((r) => !r.fork);
    const createdYear = user.created_at ? new Date(user.created_at).getUTCFullYear() : 2015;

    data.sinceYear = createdYear;
    data.yearsOnGithub = Math.max(1, new Date().getUTCFullYear() - createdYear);
    data.followers = typeof user.followers === "number" ? user.followers : data.followers;
    data.publicTotalRepos =
      typeof user.public_repos === "number" ? user.public_repos : publicRepos.length;
    data.publicOriginalRepos = originals.length;
    data.publicStars = originals.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
  } catch (err) {
    console.warn("REST refresh partial fallback:", err.message);
  }

  if (TOKEN) {
    try {
      const gqlRes = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          query: `{
            user(login: "${USERNAME}") {
              contributionsCollection {
                contributionCalendar {
                  totalContributions
                  weeks {
                    contributionDays {
                      contributionLevel
                    }
                  }
                }
              }
            }
          }`,
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (!gqlRes.ok) {
        throw new Error(`GraphQL HTTP ${gqlRes.status}`);
      }

      const gqlJson = await gqlRes.json();
      if (gqlJson.errors?.length) {
        throw new Error(gqlJson.errors.map((e) => e.message).join("; "));
      }

      const calendar = gqlJson?.data?.user?.contributionsCollection?.contributionCalendar;
      if (calendar?.weeks?.length) {
        data.contributions365d = calendar.totalContributions ?? 0;
        data.calendarWeeks = calendar.weeks
          .slice(-52)
          .map((w) => w.contributionDays.map((d) => levelToNum(d.contributionLevel)));
      }
    } catch (err) {
      console.warn("GraphQL refresh partial fallback:", err.message);
    }
  } else {
    console.warn("No GITHUB_TOKEN/GH_TOKEN provided; keeping existing calendarWeeks.");
  }

  await mkdir(outDir, { recursive: true });
  await writeFile(outFile, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(
    `Updated ${outFile}: ${data.publicTotalRepos} public repos (${data.publicOriginalRepos} original), ${data.calendarWeeks.length} weeks, ${data.contributions365d} contributions/365d`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
