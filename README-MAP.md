# Dungeon Map Stage V8 — Native Send

Complete update overlay for the registered Dungeon Map Stage (PRDWN1/dungeon-master-stage2). Upload the contents over V5.1, V6 or V7; no intermediate update required. Keep existing public/chub_meta.yaml, registered extension_id, deploy workflow, package files and token. Run Publish Dungeon Map Stage.

## Native buttons

The supplied SDK inspection archive contains @chub-ai/stages-ts 0.3.7. Its StageBase exposes `messenger`; dist/types/messaging/service.d.ts and dist/services/messaging-service.js define the production methods `impersonate` and `nudge`. A click creates one player message with `impersonate`, then asks the Dungeon Master to respond to that message with `nudge`. IDs are selected from active anonymized user/character IDs (or the most recent matching speaker in a multi-participant chat). No clipboard, local server or new registration. A failed or uncertain send is never retried automatically: check the visible chat first. The panel disables concurrent selections during an outstanding request. If the host acknowledges generation but does not call afterResponse, refresh the chat before sending another selection.

## Panel and state

- One movement button per reachable compass exit or applicable stairs. The movement is an attempt, not a pre-authorized relocation. The model may resolve it as STAY, the matching corridor entrance, or the requested destination. The engine rejects invalid or different routes. The map only advances when a valid turn-bound MAP_UPDATE confirms the movement. Combat resolution is performed by the DM, not independently simulated by the map.
- Actions & dialogue buttons come from the latest AI response's structured MAP_UPDATE choices list. Zero options is valid. Choices clear when the next input begins, and are replaced rather than accumulated. The model must comply with the structured protocol. Existing map geometry, seed, exploration, room memory and controls remain compatible. The model is instructed to leave ordinary descriptions in prose and avoid duplicate action menus.
- The Stage injects the protocol in stageDirections; the nudge also includes the prepared instructions to support hosts that omit BEFORE. The controller handles repeated matching BEFORE calls without incrementing the turn twice. Native request sequencing is tested with mocks, not against the actual Chub host. SDK response timing and callback payloads may vary; live testing is required.

## Verification

41/41 local tests passed: 30 existing engine tests, five messaging-adapter tests and six Stage-controller tests using mocked SDK calls. The adapter type-checks against the exact SDK declarations supplied in chub-sdk-inspection.zip. The full React/SDK build and production behavior remain to be verified by GitHub Actions and Chub. No changes were made to the user's repository or registered Stage. MAP-PROMPT.txt is optional integration guidance.

## Live test

After successful deployment, refresh the chat and confirm the panel displays v8. Click one valid movement or narrative button once. Verify the player message appears in the chat and the DM responds without manual paste/Send. If the DM prevents movement, verify the map remains at the correct position. If the response includes a valid MAP_UPDATE, choices and position update. If no update arrives, the engine preserves position. If sending fails, capture the panel error and browser console without credentials.
