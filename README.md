# Close Call

Endless arcade dodger for the booth. Your agent's token sits exactly on the cursor; enemy agents throw their abilities at you and only the glowing core can be hit. Survive as long as you can.

- Play: open `index.html`. It is one self-contained file (art, fonts and sound inlined) and works offline.
- Flow: title (pick agent) → enter name (on-screen letters or keyboard) → play until three hits → game over → back to title after 15 s idle. Top 5 is kept in localStorage.
- Booth: run `node scripts/serve.mjs`. After source changes, rebuild with `node scripts/build.mjs` first. Open the game at `http://127.0.0.1:4173/` and the second screen at `http://127.0.0.1:4173/leaderboard.html`. Scores persist in `.close-call-scores.json`; the standalone game keeps using localStorage.
- Edit: change files in `src/js/` (concatenated in filename order) or `src/template.html`, then run `node scripts/build.mjs`.
- Refresh art: `node scripts/fetch-assets.mjs` re-downloads agents, ability icons and rank badges from valorant-api.com into `assets/` (needs ImageMagick).
- Sound: recorded effects from Kenney's CC0 packs live in `assets/sfx/<cue>.<n>.mp3` (refresh with `bash scripts/fetch-sounds.sh`, picks listed in that script). Cues without a file fall back to the synth in `src/js/08-audio.js`.
- Scoring: point values are in `POINTS` in `src/js/02-state.js`; rank badges scale to `RANK_TOP`.
- Debug URL params: `?round=7` start at a round, `?god` no damage, `?autoplay` skip the title.

## Built with JetBrains tools

Developed in WebStorm, with shared run configurations in `.idea/runConfigurations/` (run `build` from the IDE or `pnpm build`). The offline leaderboard was built with Junie, WebStorm's AI agent. See [AI_SHOWCASE.md](AI_SHOWCASE.md) for the workflow.

## License

[MIT](LICENSE)
