# Dungeon Map Stage V4 — graphic map and narrative movement

Upload the contents of this ZIP into the existing dungeon-master-stage2 repository root. Replace matching files, leave all other files unchanged. The ZIP intentionally contains no deployment workflow and no metadata file. Keep the existing registered Stage ID, token, public/chub_meta.yaml, package.json, yarn.lock, and .github/workflows/deploy.yml. Run Publish Dungeon Map Stage on main. Refresh the Chub chat and check the title reads Dungeon Map · v4.

## Changes
- SVG map: solid dark background, colored room/corridor/door/stairs tiles, gold player marker, wall outlines, no ASCII symbols or repeated 8s. Local and explored-floor views. Only discovered tiles are drawn.
- Same deterministic V3 layout and State v1 format; existing saved seeds, position, and exploration retain their geometry. No automatic migration of narrative-only movement that V3 did not record.
- Automatic initialization and the existing seed form. Regeneration is still persisted with the next normal chat message.
- Ordinary text and numbered selections can now move the engine. Before each prompt, the Stage provides legal geometry-based action IDs and the current turn. After the model's reply, it reads a structured MAP_UPDATE, validates it and applies at most one action. No guessing movement from prose alone. Invalid/missing tags preserve the position; the panel explains this. Commands still work as a fallback. Model compliance with the tag and movement intent is required. An optional notes array preserves neutral room facts. The model's update suffix is removed from the visible reply when the Chub hook supports replacement.
- Routes traverse contiguous passable tiles and cannot cross a closed door or teleport. The Stage does not automatically repair conflicting card instructions; MAP-PROMPT.txt is a compact optional replacement for older Stage-related map instructions. Do not delete the rest of the RPG prompt.

## Verify after deploying
1. New or existing chat, active Stage, reload. Confirm title v4, seed and graphical map.
2. Ask the character to travel through a visible, available exit into the next room using ordinary text. No /start or /go needed. Check room ID, position, map and status after the reply.
3. Try a numbered option whose text explicitly leads to the next room. Inspect a room without moving, then return via the correct exit. Verify the map doesn't move for inspection and persists after reload.
4. If panel says No map update received from AI, the model omitted the metadata. If Invalid or rejected, its tag or action was invalid. Use this evidence to adjust prompt instructions. Do not regenerate seed unless intentionally resetting exploration.

The TypeScript engine compiles and its test suite passes locally; React/SDK build, actual Chub response hooks, model compliance and SVG rendering still require live verification via the existing GitHub workflow and chat. No live deployment is performed by this package.
