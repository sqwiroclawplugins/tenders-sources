# tenders-sources: the guide for agents

Tenders desk, read-only: the tender sources of the countries the owner opened, and the tender opportunities recorded, newest first.

TODO(plugin_repo): write this guide for agents: each tool with its arguments and answers, how to change and test it.

- **What it does:** `tenders-sources.greet { name }` returns "Hello, <name>!". It only reads, so its rule starts as `report`.
- **Supported platforms:** mac, as `plugin.json` lists them; its tests ran on a Mac.
- **To change it:**
  1. Edit `src/index.mjs`. Keep its `TOOLS` the same as `plugin.json`'s `tools` (names and argument schemas).
  2. Copy `src/index.mjs` to `dist/index.mjs` (its build is `copy`: the two are the same bytes) and run `node --test tests/`.
  3. Bump `version`, and push with `plugin_publish` (a release is `plugin_release`) in Sqwiro Code: never `git push`, no pull request.
- **What it may not do:** anything it did not declare in `plugin.json`. See "What no plugin gets" in docs/plugins.md.
