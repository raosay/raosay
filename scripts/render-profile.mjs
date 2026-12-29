import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function detectImageMime(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "image/png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return "image/png";
}

function buildEmptyWeeks() {
  return Array.from({ length: 52 }, () => Array.from({ length: 7 }, () => 0));
}

function normalizeWeeks(rawWeeks) {
  const source = Array.isArray(rawWeeks) && rawWeeks.length > 0 ? rawWeeks.slice(-52) : buildEmptyWeeks();
  while (source.length < 52) {
    source.unshift(Array.from({ length: 7 }, () => 0));
  }
  return source.map((col) => (Array.isArray(col) ? col.slice(0, 7) : []));
}

/**
 * Generate a smooth, 90-degree orthogonal snake path across all 52 weeks.
 * Collects every real active cell (level > 0). When real activity is sparse,
 * supplements cruising waypoints across the grid so the snake always sweeps
 * gracefully from left to right while still hunting and lighting real cells.
 */
function buildSnakePath(weeks) {
  const cols = weeks.length;
  const rows = 7;
  const targetsMap = new Map();
  const key = (c, r) => `${c},${r}`;

  let activeCount = 0;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < weeks[c].length; r++) {
      const lvl = weeks[c][r] ?? 0;
      if (lvl > 0) {
        activeCount++;
        targetsMap.set(key(c, r), { c, r, lvl });
      }
    }
  }

  if (activeCount < 24) {
    const waypointRows = [1, 5, 2, 4, 1, 5, 3, 1, 4];
    let idx = 0;
    for (let c = 4; c <= cols - 2; c += 6) {
      const r = waypointRows[idx % waypointRows.length];
      idx++;
      const k = key(c, r);
      if (!targetsMap.has(k)) {
        targetsMap.set(k, { c, r, lvl: 0, waypoint: true });
      }
    }
  }

  // Always include a far-right anchor on a rendered day so the sweep spans all 52 weeks
  const lastColRows = Math.max(1, weeks[cols - 1].length);
  const anchorR = Math.min(3, lastColRows - 1);
  if (!targetsMap.has(key(cols - 1, anchorR))) {
    targetsMap.set(key(cols - 1, anchorR), { c: cols - 1, r: anchorR, lvl: 0, waypoint: true });
  }

  // Sort strictly left-to-right by column, alternating vertical direction per column cluster
  const targets = Array.from(targetsMap.values()).sort((a, b) => {
    if (a.c !== b.c) return a.c - b.c;
    return a.c % 2 === 0 ? a.r - b.r : b.r - a.r;
  });

  // Start on left edge at mid row (or first active cell near left edge)
  let cur = { c: 0, r: 3 };
  const snakePath = [{ ...cur }];
  const visited = new Set([key(cur.c, cur.r)]);
  const MAX_STEPS = 175;
  const inRenderedCell = (p) =>
    p && p.c >= 0 && p.c < cols && p.r >= 0 && p.r < rows && p.r < weeks[p.c].length;

  for (const target of targets) {
    if (snakePath.length >= MAX_STEPS) break;
    if (visited.has(key(target.c, target.r))) continue;

    // Limit long detours in very dense calendars while guaranteeing we keep moving forward
    let guard = 0;
    while ((cur.c !== target.c || cur.r !== target.r) && snakePath.length < MAX_STEPS && guard < 80) {
      guard++;
      const dc = Math.sign(target.c - cur.c);
      const dr = Math.sign(target.r - cur.r);
      const candidates = [];
      if (dc !== 0) candidates.push({ c: cur.c + dc, r: cur.r });
      if (dr !== 0) candidates.push({ c: cur.c, r: cur.r + dr });

      // Alternate orthogonal step direction for crisp organic turns
      const preferSecond = snakePath.length % 3 === 0;
      const ordered = (preferSecond ? [...candidates].reverse() : candidates).filter(inRenderedCell);
      let next = ordered.find((p) => !visited.has(key(p.c, p.r)));
      if (!next) {
        next = ordered[0];
      }
      if (!next) {
        break;
      }
      cur = next;
      snakePath.push({ ...cur });
      visited.add(key(cur.c, cur.r));
    }
  }

  return snakePath;
}

function buildSvg(data, avatarDataUri, theme) {
  const isLight = theme === "light";
  const weeks = normalizeWeeks(data.calendarWeeks);

  const c = isLight
    ? {
        bg: "#f8f5ef",
        card: "#f2ede4",
        border: "#dfd6c7",
        divider: "#e5ddd0",
        hatch: "rgba(23,20,16,0.065)",
        ink: "#171410",
        sub: "#4e473d",
        muted: "#7d7366",
        gold: "#9c681c",
        accent: "#b85d19",
        cells: ["#ebe5da", "#ebd7b2", "#d6ad69", "#b28034", "#7c5214"],
        eaten: "#f3eee5",
        flash: "#ff8c38",
        snakeHead: "#171410",
        snakeBody: "#b87a20",
        snakeTail: "#d4a359",
        avatarBg: "#efe9df",
      }
    : {
        bg: "#090807",
        card: "#12100e",
        border: "#2a241d",
        divider: "#221d17",
        hatch: "rgba(245,235,220,0.065)",
        ink: "#f5efe6",
        sub: "#d9d0c3",
        muted: "#8c8172",
        gold: "#d4a359",
        accent: "#f3b75f",
        cells: ["#171513", "#3f2f17", "#785826", "#b5843b", "#e6be7a"],
        eaten: "#110f0d",
        flash: "#fff4d6",
        snakeHead: "#fff4d6",
        snakeBody: "#f3b75f",
        snakeTail: "#b57b2a",
        avatarBg: "#15120f",
      };

  const sinceYear = Number(data.sinceYear) || 2015;
  const years = Number(data.yearsOnGithub) || Math.max(1, new Date().getUTCFullYear() - sinceYear);
  const publicRepos = Number(data.publicTotalRepos) || 43;
  const refreshedAt = escapeXml(data.refreshedAt || "29 Dec 2026");

  const cell = 12.2;
  const gap = 3.0;
  const step = cell + gap;
  const gx = 36;
  const gy = 318;

  const snakePath = buildSnakePath(weeks);
  const N = snakePath.length;
  const DUR = 20;
  const SNAKE_LEN = 8;

  const eatenAt = new Map();
  for (let i = 0; i < N; i++) {
    const k = `${snakePath[i].c},${snakePath[i].r}`;
    if (!eatenAt.has(k)) eatenAt.set(k, i);
  }

  const cellCss = [];
  const cellRects = [];
  let eatIdx = 0;

  for (let col = 0; col < weeks.length; col++) {
    const days = weeks[col];
    for (let row = 0; row < 7; row++) {
      if (row >= days.length) continue;
      const lvl = days[row] ?? 0;
      const x = (gx + col * step).toFixed(1);
      const y = (gy + row * step).toFixed(1);
      const baseFill = c.cells[lvl] || c.cells[0];
      const hitStep = eatenAt.get(`${col},${row}`);

      if (hitStep !== undefined && lvl > 0) {
        const cls = `e${eatIdx++}`;
        const pHit = ((hitStep / N) * 92).toFixed(2);
        const pBefore = Math.max(0, Number(pHit) - 0.15).toFixed(2);
        const pFlash = Math.min(95, Number(pHit) + 1.2).toFixed(2);
        cellCss.push(
          `.${cls}{animation:${cls} ${DUR}s linear infinite}@keyframes ${cls}{0%,${pBefore}%{fill:${baseFill}}${pHit}%{fill:${c.flash}}${pFlash}%,95%{fill:${c.eaten}}100%{fill:${baseFill}}}`,
        );
        cellRects.push(
          `<rect class="${cls}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${baseFill}"/>`,
        );
      } else {
        cellRects.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${baseFill}"/>`,
        );
      }
    }
  }

  const segCss = [];
  const segRects = [];
  const segSizes = [12.4, 11.6, 10.8, 10.0, 9.2, 8.4, 7.6, 6.8];
  const segOpacities = [1.0, 0.96, 0.9, 0.84, 0.76, 0.66, 0.54, 0.42];

  for (let s = 0; s < SNAKE_LEN; s++) {
    const frames = [];
    for (let i = 0; i < N; i++) {
      const idx = Math.max(0, i - s);
      const pt = snakePath[idx];
      const pct = ((i / Math.max(1, N - 1)) * 93).toFixed(2);
      const tx = (gx + pt.c * step + (cell - segSizes[s]) / 2).toFixed(1);
      const ty = (gy + pt.r * step + (cell - segSizes[s]) / 2).toFixed(1);
      frames.push(`${pct}%{transform:translate(${tx}px,${ty}px)}`);
    }
    const lastPt = snakePath[Math.max(0, N - 1 - s)];
    const ltx = (gx + lastPt.c * step + (cell - segSizes[s]) / 2).toFixed(1);
    const lty = (gy + lastPt.r * step + (cell - segSizes[s]) / 2).toFixed(1);
    frames.push(`95%{transform:translate(${ltx}px,${lty}px);opacity:${segOpacities[s]}}`);
    frames.push(`97.5%{transform:translate(${ltx}px,${lty}px);opacity:0}`);
    const p0 = snakePath[0];
    const tx0 = (gx + p0.c * step + (cell - segSizes[s]) / 2).toFixed(1);
    const ty0 = (gy + p0.r * step + (cell - segSizes[s]) / 2).toFixed(1);
    frames.push(`99%{transform:translate(${tx0}px,${ty0}px);opacity:0}`);
    frames.push(`100%{transform:translate(${tx0}px,${ty0}px);opacity:${segOpacities[s]}}`);

    segCss.push(`.s${s}{animation:s${s} ${DUR}s linear infinite}@keyframes s${s}{${frames.join("")}}`);

    const fill = s === 0 ? c.snakeHead : s >= 5 ? c.snakeTail : c.snakeBody;
    const rx = s === 0 ? 2.6 : 2.2;
    segRects.unshift(
      `<rect class="s${s}" x="0" y="0" width="${segSizes[s]}" height="${segSizes[s]}" rx="${rx}" fill="${fill}" opacity="${segOpacities[s]}"/>`,
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 472" width="860" height="472" role="img" aria-label="raosay (@raosay) — Systems Engineer &amp; AI-Native Tool Builder. ${years} years on GitHub, ${publicRepos} public repositories, live 52-week contribution grid.">
  <defs>
    <clipPath id="cardClip">
      <rect x="1" y="1" width="858" height="470" rx="6"/>
    </clipPath>
    <clipPath id="avatarClip">
      <rect x="769" y="29" width="52" height="52" rx="4"/>
    </clipPath>
    <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="8" stroke="${c.hatch}" stroke-width="1.6"/>
    </pattern>
    <style>
      .mono { font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace; }
      .serif { font-family: Georgia, "Instrument Serif", "Times New Roman", serif; }
      .pulse { animation: pulse 1.9s ease-in-out infinite; }
      @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.28; } }
      ${cellCss.join("\n      ")}
      ${segCss.join("\n      ")}
      @media (prefers-reduced-motion: reduce) {
        * { animation: none !important; }
      }
    </style>
  </defs>

  <!-- Outer Card &amp; 45-degree Architectural Hatched Rails -->
  <g clip-path="url(#cardClip)">
    <rect x="1" y="1" width="858" height="470" rx="6" fill="${c.bg}"/>
    <rect x="1" y="1" width="20" height="470" fill="url(#hatch)"/>
    <rect x="839" y="1" width="20" height="470" fill="url(#hatch)"/>
    <line x1="21" y1="1" x2="21" y2="471" stroke="${c.divider}" stroke-width="1"/>
    <line x1="839" y1="1" x2="839" y2="471" stroke="${c.divider}" stroke-width="1"/>
  </g>
  <rect x="1" y="1" width="858" height="470" rx="6" fill="none" stroke="${c.border}" stroke-width="1.2"/>

  <!-- Top Editorial Masthead -->
  <text x="36" y="42" class="mono" font-size="10.5" letter-spacing="2" fill="${c.gold}">ATELIER EDITION // @RAOSAY · UTC+8</text>
  <text x="36" y="81" class="serif" font-size="29.5" fill="${c.ink}">Make useful things, keep the <tspan fill="${c.gold}" font-style="italic">Method.</tspan></text>

  <!-- Top-Right Identity + Full-Color Avatar -->
  <text x="752" y="42" text-anchor="end" class="mono" font-size="12" font-weight="700" fill="${c.ink}">raosay</text>
  <text x="752" y="60" text-anchor="end" class="mono" font-size="10.5" fill="${c.muted}">Systems · Agents · Craft</text>
  <text x="752" y="77" text-anchor="end" class="mono" font-size="10.5" fill="${c.gold}">raosay-site.pages.dev</text>
  <rect x="766" y="26" width="58" height="58" rx="6" fill="${c.avatarBg}" stroke="${c.gold}" stroke-width="1.4"/>
  <image href="${avatarDataUri}" x="769" y="29" width="52" height="52" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)"/>

  <!-- Divider 1 -->
  <line x1="36" y1="108" x2="824" y2="108" stroke="${c.divider}" stroke-width="1"/>

  <!-- Middle Left: Aligned Terminal Dossier -->
  <g class="mono" font-size="12.5" fill="${c.sub}">
    <text x="36" y="148"><tspan fill="${c.gold}">$ whoami</tspan></text>
    <text x="110" y="148" fill="${c.muted}">→</text>
    <text x="130" y="148">Systems Engineer · AI-Native Tool Builder</text>

    <text x="36" y="176"><tspan fill="${c.gold}">$ focus</tspan></text>
    <text x="110" y="176" fill="${c.muted}">→</text>
    <text x="130" y="176">Multi-Agent Harnesses · Local-First Apps</text>

    <text x="36" y="204"><tspan fill="${c.gold}">$ craft</tspan></text>
    <text x="110" y="204" fill="${c.muted}">→</text>
    <text x="130" y="204">macOS Native · Media Pipelines · Micro-Apps</text>

    <text x="36" y="232"><tspan fill="${c.gold}">$ stack</tspan></text>
    <text x="110" y="232" fill="${c.muted}">→</text>
    <text x="130" y="232">TypeScript · Java · Go · Swift · Python · Astro</text>
  </g>

  <!-- Middle Right: Architectural Stamp Metric Boxes -->
  <g class="mono">
    <rect x="576" y="128" width="119" height="56" rx="4" fill="${c.card}" stroke="${c.border}"/>
    <text x="635.5" y="155" text-anchor="middle" font-size="20" font-weight="700" fill="${c.gold}">${years}y</text>
    <text x="635.5" y="173" text-anchor="middle" font-size="9.5" letter-spacing="1.2" fill="${c.muted}">ON GITHUB</text>

    <rect x="705" y="128" width="119" height="56" rx="4" fill="${c.card}" stroke="${c.border}"/>
    <text x="764.5" y="155" text-anchor="middle" font-size="20" font-weight="700" fill="${c.ink}">${publicRepos}</text>
    <text x="764.5" y="173" text-anchor="middle" font-size="9.5" letter-spacing="1.2" fill="${c.muted}">PUBLIC REPOS</text>

    <rect x="576" y="194" width="248" height="40" rx="4" fill="${c.card}" stroke="${c.border}"/>
    <text x="590" y="218" font-size="10" letter-spacing="1.1" fill="${c.muted}">AGENT</text>
    <text x="810" y="218" text-anchor="end" font-size="11" fill="${c.gold}">AGENTS.md · Index</text>
  </g>

  <!-- Divider 2 -->
  <line x1="36" y1="264" x2="824" y2="264" stroke="${c.divider}" stroke-width="1"/>

  <!-- Bottom Telemetry HUD + Live 52-Week Activity Grid -->
  <g class="mono">
    <text x="36" y="298" font-size="10.5" font-weight="700" fill="${c.accent}"><tspan class="pulse">▶</tspan> TELEMETRY · 52-WEEK ACTIVITY GRID</text>
    <text x="824" y="298" text-anchor="end" font-size="10.5" fill="${c.muted}">SINCE <tspan fill="${c.ink}" font-weight="700">${sinceYear}</tspan>  |  MODE <tspan fill="${c.gold}" font-weight="700">LOCAL-FIRST</tspan>  |  SYNC <tspan fill="${c.ink}" font-weight="700">DAILY CI</tspan></text>
  </g>

  <!-- 52-Week Contribution Grid -->
  <g>${cellRects.join("")}</g>

  <!-- Live Articulated Snake -->
  <g>${segRects.join("")}</g>

  <!-- Footer -->
  <g class="mono" font-size="10" fill="${c.muted}">
    <text x="36" y="448">Evidence-first engineering · Human-in-the-loop AI</text>
    <text x="824" y="448" text-anchor="end">Synced ${refreshedAt} UTC</text>
  </g>
</svg>
`;
}

async function resolveAvatarDataUri() {
  const candidates = ["avatar.webp", "avatar.png", "avatar.jpg", "avatar.jpeg"];
  for (const name of candidates) {
    const filePath = path.resolve("assets/sources", name);
    if (existsSync(filePath)) {
      const buf = await readFile(filePath);
      const mime = detectImageMime(buf);
      return `data:${mime};base64,${buf.toString("base64")}`;
    }
  }
  throw new Error("No avatar image found in assets/sources/");
}

async function main() {
  const data = JSON.parse(await readFile(path.resolve("data/profile.json"), "utf8"));
  const avatarDataUri = await resolveAvatarDataUri();
  const outDir = path.resolve("assets");
  await mkdir(outDir, { recursive: true });

  for (const theme of ["dark", "light"]) {
    const svg = buildSvg(data, avatarDataUri, theme);
    const outPath = path.join(outDir, `raosay-profile-${theme}.svg`);
    await writeFile(outPath, svg, "utf8");
    console.log(`Generated ${outPath} (${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
