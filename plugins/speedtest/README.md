# Speed Test

Measures the hub's network connection (latency, download, and upload) at regular intervals, stores the history under `REGULUS_PLUGIN_DATA_DIR`, and charts it in the dashboard (`Regulus#956`).

## What it does

- Runs a periodic speed test from the hub (default every 6 hours, configurable via `SPEEDTEST_INTERVAL`, target via `SPEEDTEST_TARGET_URL`).
- Stores up to 500 samples in `history.json` inside `REGULUS_PLUGIN_DATA_DIR`.
- Exposes `plugin.history` (read) and `plugin.run` (on-demand measurement) over `PluginCallService`.
- Renders latency, download, and upload cards, an SVG history chart, and a sample table in English and Italian.
