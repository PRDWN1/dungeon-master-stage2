# Dungeon Map Stage V5.1 — labeled movement, streamlined panel

Upload all files from this ZIP to the root of the existing dungeon-master-stage2 repository, replacing matching files. Keep the existing deployment workflow, package.json, yarn.lock, metadata, ID, and token. Run Publish Dungeon Map Stage on main. Refresh the Chub chat and verify the title says Dungeon Map · v5.1.

## Changes
- V5.1 removes the Optional navigation commands section from the panel. Legacy commands remain supported internally; movement labels are the primary UI.
- Existing SVG map now labels visible exits with route codes such as S1 (enter south corridor) and S2 (reach next room south). Labels are anchored to discovered tiles, not hidden destinations. An explicit movement list under the map uses the same codes.
- Sending a code as its own chat message (S1, S2, N1, N2, E1, E2, W1, W2, UP, DOWN when displayed) selects a route deterministically, without slash commands or dependence on the model's MAP_UPDATE. The engine executes the selected route before narration. Codes are case-insensitive, and unavailable selections preserve position. The model receives the resulting state and must not apply a second move. These explicit codes bypass model-mediated movement checks; they enforce geometry and doors, not narrative hazards.
- Model receives the matching code/action/label list and instructions to use codes for travel choices; ordinary numeric selections and free text retain the V4 narrative update mechanism. Model cooperation remains necessary for that mechanism and for prose formatting. When the model moves via a narrative update, old codes should not be offered as new routes; the panel refreshes them.
- No changes to deterministic geometry or State v1. Existing seed, explored rooms and state remain intact. Seed regeneration stays opt-in. No deploy workflow or metadata is bundled.

## Test on Chub
1. Verify the panel says v5.1 and the current seed is unchanged.
2. From the initial room of seed 125354087416, if still at F1R1, the visible south exit offers S1 and S2. Send S2 as a separate message; check the new room and map. Then use an available return code displayed on the refreshed map.
3. Send an unavailable code and verify position is unchanged. Check ordinary inspection and normal numbered choices.
4. Check persistence after page reload. For narrative choices, the model still needs the valid MAP_UPDATE suffix. MAP-PROMPT.txt is an optional replacement for old map-specific instructions only, not the entire RPG prompt.

Local TypeScript engine tests: 21/21. Full React/SDK build, label layout in Chub, and actual chat persistence require live verification. This package has not been deployed.
