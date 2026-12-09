# Dungeon Map Stage V7 — dynamic movement and action buttons

Complete update overlay for the registered Dungeon Map Stage (PRDWN1/dungeon-master-stage2). Upload the contents over V5.1 or V6; no intermediate update required. Keep existing public/chub_meta.yaml, registered extension_id, deploy workflow, package files and token. Run Publish Dungeon Map Stage.

## Panel

- One movement button per available compass exit and applicable stairs, derived from the fixed map. When a corridor leads to a reachable next room, the single button requests traversal, which can still stop at the entrance. No separate entrance/room buttons for the same exit.
- Actions & dialogue buttons come from the latest AI response's structured MAP_UPDATE choices list. Zero options is valid. Choices clear when the next input begins, and are replaced rather than accumulated. The engine validates data, drops duplicate labels/prompts and exact duplicates of known movement prompts, with a defensive maximum of 32 entries. No fixed menu. AI is instructed to omit duplicate visible menus and keep prose natural. It must comply with the structured protocol; if no valid metadata arrives, narrative choices are not invented.
- Every selection prepares a natural chat prompt, tries to copy it, and offers a read-only text field for manual copying if clipboard access is denied. Paste and send using Chub's normal composer. Native automatic send is not implemented or verified: use the previously provided inspect-chub-sdk.yml separately to collect the installed SDK for analysis.
- The map never advances simply because a button was clicked. The DM adjudicates the attempt; the engine validates a turn-bound update. STAY preserves location; the requested action advances only along a valid geometric route, or stops at its corridor entrance. The model must correctly report whether movement succeeded; combat is not independently simulated by the map. Movement is discretized to room centers/corridor entrances and stairs.
- Existing seed, geometry, exploration and panel controls remain compatible. No new registration is needed.

## Verification

30/30 engine tests passed locally, including dynamic button counts, replacing actions each turn, duplicate and invalid input handling, stale responses, blocked attempts and persistence. Chub SDK/React build, rendered buttons, model adherence, clipboard behavior and any native automatic submit capability remain to be verified on Chub. MAP-PROMPT.txt is an optional integration instruction; the Stage also injects the protocol via stageDirections.
