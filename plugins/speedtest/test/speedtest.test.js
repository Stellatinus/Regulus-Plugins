import test from "node:test";
import assert from "node:assert/strict";
import { PROTOCOL, TEXTS, t, initialState, createApp, view, html, sparklinePoints } from "../ui/speedtest.js";

test("English and Italian have exactly the same keys", () => {
  assert.deepEqual(Object.keys(TEXTS.it).sort(), Object.keys(TEXTS.en).sort());
});

test("t translates and falls back to English", () => {
  assert.equal(t("it", "title"), "Test velocità");
  assert.equal(t("fr", "title"), "Speed Test");
});

test("createApp requests plugin.history on init and renders chart + table", () => {
  const sent = [];
  const app = createApp({ post: (m) => sent.push(m) });
  app.start();
  assert.deepEqual(sent[0], { regulus: PROTOCOL, type: "ready" });
  app.receive({ regulus: PROTOCOL, type: "init", locale: "en", theme: {} });
  assert.equal(sent[1].op, "plugin.history");
  app.receive({
    regulus: PROTOCOL,
    type: "response",
    id: sent[1].id,
    ok: true,
    data: {
      samples: [
        { at: "2026-12-11T10:00:00Z", latency_ms: 12.4, download_mbps: 450.2, upload_mbps: 120.8 },
        { at: "2026-12-11T16:00:00Z", latency_ms: 10.1, download_mbps: 480.0, upload_mbps: 130.5 },
      ],
    },
  });
  const out = html(view(app.state));
  for (const want of ["480.0 Mbps", "130.5 Mbps", "10.1 ms", "<polyline"]) {
    assert.ok(out.includes(want), want);
  }
  assert.ok(sparklinePoints([10, 20, 30]).includes(","));
  assert.equal(initialState().ready, false);
});
