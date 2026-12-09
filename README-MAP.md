# Dungeon Map Stage v3 — automatic seed and panel

Update the existing registered Stage only. Extract the ZIP and upload the contained files to the root of the existing repository. Replace the matching files. Keep package.json, yarn.lock, template files, public/chub_meta.yaml, and .github/workflows/deploy.yml unchanged. Run Publish Dungeon Map Stage on main. Do not recreate the Stage or token.

New or unstarted chats initialize the map on Stage construction without commands. Existing message snapshots retain the map and seed. The seed form displays the current seed and allows explicit regeneration (blank = random) after inline confirmation. A regenerated map is displayed immediately, and is committed through the next normal message's beforePrompt hook. Do not reload before that message if you want to keep the new seed. Chat branch navigation restores saved message snapshots; old branches can retain their old seed. The host controls Stage visibility and right-side positioning (existing metadata uses ADJACENT). Navigation commands remain optional for movement; free-form prose does not move the engine automatically.

Engine tests are run in the existing deployment workflow. The React/SDK build and host rendering must be verified via GitHub Actions and Chub.
