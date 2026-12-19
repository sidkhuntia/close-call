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

## From the prompt to a working second screen

The hardest part of the brief was deciding where scores belong. Two tabs in the same browser can share local storage, but the booth needs a list that survives a browser change and resets each day. The server marks the game page it serves. Only a [marked page posts the result](https://github.com/sidkhuntia/close-call/blob/d69068e8d62d43d39384742e7329a3b22ea5e082/src/js/02-state.js#L180-L188). The [server selects today’s scores](https://github.com/sidkhuntia/close-call/blob/d69068e8d62d43d39384742e7329a3b22ea5e082/scripts/serve.mjs#L84-L89) using the booth clock. That keeps the game playable from a single downloaded file while the event can run without Wi-Fi.

The [Junie co-authored commit](https://github.com/sidkhuntia/close-call/commit/d69068e8d62d43d39384742e7329a3b22ea5e082) records the original implementation and eight tests. The [WebStorm configuration commit](https://github.com/sidkhuntia/close-call/commit/2c810867223b1e2eb113071b8592920d5b71e2a3) shows how the build was shared. A [later change](https://github.com/sidkhuntia/close-call/commit/88522f164f4f3007a2a62bb3a2bfb130875d3f42) made repeat attempts more useful at a booth by keeping each name’s best score, so one enthusiastic player cannot fill every slot under the same name.

### Reproduce the workflow in WebStorm

1. Open the repository with a Node.js interpreter configured. Run [build](.idea/runConfigurations/build.xml) to regenerate both offline pages.
2. Run [test](.idea/runConfigurations/test.xml). The [leaderboard tests](scripts/serve.test.mjs) exercise score submission, date filtering and restart persistence.
3. Run [booth](.idea/runConfigurations/booth.xml). Open the [game](http://127.0.0.1:4173/) and [second screen](http://127.0.0.1:4173/leaderboard.html). Finish a run with a new name on an empty board and watch the result appear. Restart the booth configuration on the same day and refresh the board to check persistence.

The test and booth configurations were added later to make this demonstration repeatable.

## Original Junie task output

- `scripts/serve.mjs` — the booth server (about 175 lines)
- `scripts/serve.test.mjs` — 8 tests, run with `node --test scripts/serve.test.mjs`
- `src/leaderboard.html` — the second-screen scoreboard
- a small hook in `src/js/02-state.js` that posts the score in booth mode

## Other tools used

The first prototype of the game (commit `f512523`) was built with Claude Code in a terminal, outside the JetBrains tools.
