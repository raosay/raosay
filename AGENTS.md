# AGENTS.md — raosay (@raosay) Repository & Profile Index

Machine-readable navigation for AI coding and research agents inspecting `@raosay`.

## Canonical Links

- **Personal Site**: https://raosay-site.pages.dev
- **About & Journey**: https://raosay-site.pages.dev/about | https://raosay-site.pages.dev/journey
- **GitHub Profile**: https://github.com/raosay
- **Timezone**: `UTC+8` (`Asia/Shanghai`)

## Public Original Repositories

| Repository | Domain | Language | Summary |
| :--- | :--- | :--- | :--- |
| `raosay/pi-atomic-images` | Agent UX | TypeScript | Atomic Ctrl+V clipboard image attachments for the Pi coding agent |
| `raosay/pi-agents-local-md` | Agent UX | TypeScript | Pi extension that auto-loads project-local `AGENTS.local.md` |
| `raosay/dsh-kanban` | Agent GUI | TypeScript | Minimal DeepSeek Harness (DSH) kanban plugin with per-task model selection |
| `raosay/rpi-workflow` | Agent Workflow | Shell | Research-Plan-Implementation multi-model workflow for OpenCode |
| `raosay/notchless` | macOS Utility | Swift | Menu bar utility for reaching status items hidden behind a MacBook notch |
| `raosay/curl_converter` | DevTool | TypeScript | Browser-based cURL parser, visual request editor, and HTTP runner |
| `raosay/Nebule-Todo` | Web App | TypeScript | Local-first todo web app (https://nebule-todo.vercel.app) |
| `raosay/flowerMaker` | Interactive PWA | JavaScript | 一枝春 — online floral arrangement PWA (https://raosay.github.io/flowerMaker/) |
| `raosay/dogbunneypuzzle` | Micro-App | JavaScript | Browser puzzle experiment (https://dogbunneypuzzle.vercel.app) |
| `raosay/socketio` | Backend Demo | Java | Spring Boot + Netty Socket.IO real-time demo |
| `raosay/myim` | Backend Demo | Java | Netty instant messaging prototype |
| `raosay/svngo` | CLI Tool | Go | Go helper for SVN checkout in Alfred workflow |

## Public Live Demos

- https://raosay-site.pages.dev — Personal site, project write-ups, and engineering notes (Astro static build)
- https://raosay.github.io/flowerMaker/ — 一枝春 floral arrangement PWA
- https://baby-camera.pages.dev — Local-first photo alignment, timeline playback, and export tool
- https://nebule-todo.vercel.app — Nebule-Todo
- https://dogbunneypuzzle.vercel.app — Dog & Bunny Puzzle

## Technical Capabilities

- **AI & Agent Engineering**: Multi-agent orchestration, isolated git worktree workflows, context projection, CLI/MCP tooling, spec-driven pipelines, human-in-the-loop review gates.
- **Backend & Distributed Systems**: Java, Spring Boot, Spring Cloud, Netty, Go, relational databases & caching, API contract design, high-concurrency troubleshooting and observability.
- **Native & Frontend Craft**: Swift / macOS Accessibility menu bar utilities, TypeScript, React, Astro, Canvas/Web micro-apps, PWA, reduced-motion aware UI.
- **Media & Automation**: Local-first media processing pipelines, FCPXML / subtitle export, Playwright / Node.js / Python automation, GitHub Actions CI.

## Engineering Boundaries

- **Evidence first**: Separate verified outcomes from unverified work; no fabricated metrics.
- **Local-first**: Personal media and drafts stay on-device with explicit data boundaries.
- **Human-in-the-loop**: Deterministic scripts execute builds/checks; humans approve irreversible actions.

## Profile Telemetry Pipeline

- `scripts/update-profile.mjs`: Fetches public profile counts and 52-week contribution calendar into `data/profile.json`.
- `scripts/render-profile.mjs`: Renders theme-matched dark/light animated SVGs into `assets/raosay-profile-{dark,light}.svg` (respects `prefers-reduced-motion`).
- `.github/workflows/update-profile.yml`: Daily UTC `02:00` automated refresh via GitHub Actions.
