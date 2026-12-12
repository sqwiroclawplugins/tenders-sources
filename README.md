# tenders-sources

Tenders desk, read-only: the tender sources of the countries the owner opened, and the tender opportunities recorded, newest first.

TODO(plugin_repo): write this guide for people: what the plugin does and why, what it needs set, what it will not do, an example.

The SqwiroClaw template plugin: one read-only tool, `tenders-sources.greet`, that says hello. Copy this folder to start a plugin.
The guide is `docs/plugins.md`, which SqwiroClaw serves at `/docs/plugins`.

- **Supported platforms:** mac, as `plugin.json` lists them and where its tests ran.
- **Permissions:** none: no hosts, no folders, no store scopes.
- **Build:** `copy` (`plugin.json`'s `build`): `dist/index.mjs` is `src/index.mjs`, byte for byte (`cp src/index.mjs dist/index.mjs`). It
  imports only Node's own modules, so nothing is installed at run time. See "Builds are deterministic" in docs/plugins.md.
- **Test:** `node --test tests/`.
