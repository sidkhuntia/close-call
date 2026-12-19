# Close Call

Endless arcade dodger for the booth. Your agent's token sits exactly on the cursor; enemy agents throw their abilities at you and only the glowing core can be hit. Survive as long as you can.

- Play: open `index.html`. It is one self-contained file (art, fonts and sound inlined) and works offline.
- Public leaderboard: open `https://close-call.sidkhuntia.in/leaderboard.html` in another tab in the same browser profile as the game. It reads that browser's saved top five and updates when a score is saved; scores are not shared across browsers or devices. For a local public-mode preview, run `node scripts/build.mjs`, then `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/` and `http://127.0.0.1:8000/leaderboard.html` in the same browser.
- Flow: title (pick agent) → enter name (on-screen letters or keyboard) → play until three hits → game over → back to title after 15 s idle. Top 5 is kept in localStorage.
- Attract mode starts after 20 seconds idle on the title screen. A silent demo plays behind the invitation. Move the pointer, tap, or press a letter to return to agent selection. Demo runs never enter either leaderboard.
- Booth: run `node scripts/serve.mjs`. After source changes, rebuild with `node scripts/build.mjs` first. Open the game at `http://127.0.0.1:4173/` and the second screen at `http://127.0.0.1:4173/leaderboard.html`. Scores persist in `.close-call-scores.json`; the standalone game keeps using localStorage.
- Edit: change files in `src/js/` (concatenated in filename order), `src/template.html` or `src/leaderboard.html`, then run `node scripts/build.mjs`. The build generates the self-contained `index.html` and `leaderboard.html`; include both in the Cloudflare Worker static assets.
- Refresh art: `node scripts/fetch-assets.mjs` re-downloads agents, ability icons and rank badges from valorant-api.com into `assets/` (needs ImageMagick).
- Sound: recorded effects from Kenney's CC0 packs live in `assets/sfx/<cue>.<n>.mp3` (refresh with `bash scripts/fetch-sounds.sh`, picks listed in that script). Cues without a file fall back to the synth in `src/js/08-audio.js`.
- Scoring: point values are in `POINTS` in `src/js/02-state.js`; rank badges scale to `RANK_TOP`.
- Debug URL params: `?round=7` start at a round, `?god` no damage, `?autoplay` skip the title.

## Built with JetBrains tools

Developed in WebStorm, with shared run configurations in `.idea/runConfigurations/` (run `build` from the IDE or `pnpm build`). Run `test` for the automated checks after building, then `booth` to start the local server. The offline leaderboard was built with Junie, WebStorm's AI agent. See [AI_SHOWCASE.md](AI_SHOWCASE.md) for the workflow.

## License

[MIT](LICENSE)
