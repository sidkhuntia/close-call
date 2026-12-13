# AI-powered workflow story

Close Call is a short arcade dodger for a Cloud9 booth (Category 3, Event Mini Game). This note covers how WebStorm and its AI agent were used to build it.

## Tools

| Tool | What it did in this project |
|---|---|
| **WebStorm** | Main IDE for the project. Shared npm run configurations (`build`, `fetch_sounds`) live in `.idea/runConfigurations/`. The repo also carries the project's inspection profile, Prettier settings and web resource roots under `.idea/`. `package.json` exposes the build and asset scripts so they run from the IDE, and ESLint and Prettier are installed as dev dependencies. |
| **WebStorm AI agent (Junie)** | Built the offline second-screen leaderboard from a written task (see below). The resulting commit, `d69068e`, carries a `Co-authored-by: Junie` trailer. |

## Task: offline live leaderboard

The game is vanilla JavaScript under `src/js/`, and `scripts/build.mjs` inlines everything into one `index.html`. A booth needs a high-score list on a second monitor with no Wi-Fi, so the task asked the agent to:

- add `scripts/serve.mjs`, using only built-in Node modules and binding to `127.0.0.1` by default
- serve the game at `/` and a full-screen scoreboard at `leaderboard.html`
- post each finished run's name and score to a same-origin endpoint, only when the game is served in booth mode
- validate input and persist scores to a git-ignored local JSON file that survives restarts
- show today's top five using the booth computer's local date, refreshing automatically
- keep the existing in-game `localStorage` top five working on the public demo and whenever the booth server is not running
- edit the source files and regenerate `index.html` with the build script

The screenshot below shows the task running in WebStorm's agent panel, with the project tree and the `build.mjs` run configuration visible. It was taken as the task started, so `serve.mjs` is not in the tree yet.

![WebStorm with the AI agent working on the leaderboard task](docs/ai-showcase/webstorm-agent-leaderboard.png)

## What came out

- `scripts/serve.mjs` — the booth server (about 175 lines)
- `scripts/serve.test.mjs` — 8 tests, run with `node --test scripts/serve.test.mjs`
- `src/leaderboard.html` — the second-screen scoreboard
- a small hook in `src/js/02-state.js` that posts the score in booth mode

## Other tools used

The first prototype of the game (commit `f512523`) was built with Claude Code in a terminal, outside the JetBrains tools.
