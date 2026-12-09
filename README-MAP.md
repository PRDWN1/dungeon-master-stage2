# Dungeon Map Stage — registered-ID release

Target: PRDWN1/dungeon-master-stage2. This is an overlay for the existing official stage-template repository, not a standalone application.

1. Extract the source archive. Upload its contents (src, public, tests, tsconfig.engine.json, MAP-PROMPT.txt, README-MAP.md) into the root of the existing repo. Do not delete the original template files.
2. Replace .github/workflows/deploy.yml using the separate deploy.yml file. Commit to main.
3. Keep the existing CHUB_AUTH_TOKEN repository secret. In Actions run Publish Dungeon Map Stage on main once.
4. Check the build and Upload to existing Chub Stage log for HTTP 2xx. Verify the Stage appears in My Stages and add it to a new chat. No registration request is made by this workflow.
5. After character creation, send /start 12345, then /map and /go E. Check that the map changes and survives a reload. Use MAP-PROMPT.txt in the character instructions to make the Stage authoritative for geometry instead of the original map-generation rules.

The engine supports 20 deterministic floors with 48 rooms each, fog of war, per-room notes, doors, stairs, and visited rooms. Commands: /start [seed], /go N|E|S|W [1-12], /up, /down, /open N, /close N, /map, /look, /note text, /recall F1R1. Free-form prose does not move the engine. Dynamic topology and forced movement are not implemented. Existing chat migration is not supported. Chub runtime integration and server-side state persistence are not yet verified.

The Stage remains PRIVATE (accessible to its owner) and uses ADJACENT positioning. The GitHub repo may be public, so do not upload private chat content or credentials. No token is contained in the archive.
