# Decisions: speedtest

### Hub-side measurement only (`Regulus#956`, 2026-12-11)
**Decision:** The plugin runs on the hub (`components.hub`) and measures the hub's own connection at regular intervals. **Why:** Plugins in Regulus run on hubs only (`Regulus#496`) and the maintainer chose hub-only measurement for this first version. **Consequence:** No agent-side RPC is needed; per-node measurement can be added later if an agent speedtest RPC is designed.

### `PluginCallService` over the plugin Unix socket (`Regulus#971`)
**Decision:** The UI module calls `plugin.history` and `plugin.run` through the hub's bridge (`POST /api/plugins/{id}/call`), which forwards `plugin.*` operations to `regulus.plugin.v1.PluginCallService/Call` on the plugin's Unix socket. **Why:** The UI module runs in a sandboxed iframe with no network access. **Consequence:** The hub program registers `PluginCallService` directly alongside `sdk.Serve` so it builds against the published `sdk` and works with `Regulus#971`.
