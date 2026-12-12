# Close Call

Endless arcade dodger for the booth. Your agent's token sits exactly on the cursor; enemy agents throw their abilities at you and only the glowing core can be hit. Survive as long as you can.

- Play: open `index.html`. It is one self-contained file (art, fonts and sound inlined) and works offline.
- Flow: title (pick agent) → enter name (on-screen letters or keyboard) → play until three hits → game over → back to title after 15 s idle. Top 5 is kept in localStorage.
- Edit: change files in `src/js/` (concatenated in filename order) or `src/template.html`, then run `node scripts/build.mjs`.
- Refresh art: `node scripts/fetch-assets.mjs` re-downloads agents, ability icons and rank badges from valorant-api.com into `assets/` (needs ImageMagick).
- Sound: cues are synthesized in `src/js/08-audio.js`. Put `assets/sfx/<cue>.mp3` (cue names are the keys of `SYNTH`) to replace one, then rebuild.
- Debug URL params: `?round=7` start at a round, `?god` no damage, `?autoplay` skip the title.
