// Tests of the Disks tab, with node's test runner: no DOM, no network, no
// dependency. Run: node --test plugins/disks/test (make test does).
import test from "node:test";
import assert from "node:assert/strict";
import {
  PROTOCOL, TEXTS, t, formatBytes, diskState, infoTip, view, html, createApp, sanitizeTheme, toDom, MOVES_LIMIT,
} from "../ui/disks.js";

const disk = (over = {}) => ({
  key: "wwn:5000c500a1b2c3d4", kind: "wwn", identifiable: true, conflict: false, contested: false,
  agent: "n1", device: "sda", vendor: "ATA", model: "ST4000VN008", serial: "ZA1ABC23", size_bytes: 4000787030016,
  present: true, ...over,
});

const ready = (over = {}) => ({
  ready: true, locale: "en", node: "n1", theme: {},
  disks: { kind: "ready", items: [disk()], message: "" },
  moves: { kind: "ready", items: [], message: "" }, ...over,
});

test("English and Italian have exactly the same keys", () => {
  assert.deepEqual(Object.keys(TEXTS.it).sort(), Object.keys(TEXTS.en).sort());
});

test("t fills {vars} and falls back to English, then to the key", () => {
  assert.equal(t("it", "state.contested", { other: "n2" }), "Conflitto: anche il server n2 segnala questo disco");
  assert.equal(t("xx", "title"), "Disks");
  assert.equal(t("en", "no.such.key"), "no.such.key");
});

test("formatBytes is the dashboard's", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KiB");
  assert.equal(formatBytes(4000787030016), "3.6 TiB");
  assert.equal(formatBytes(-5), "0 B");
});

test("diskState: contested, not identifiable, absent, present", () => {
  assert.deepEqual(diskState(disk({ contested: true, contested_by: "n2" }), "n1"), { cls: "warn", key: "state.contested", vars: { other: "n2" } });
  // seen from the server that contests it, the holder is the other one
  assert.equal(diskState(disk({ contested: true, agent: "n2", contested_by: "n1" }), "n1").vars.other, "n2");
  assert.equal(diskState(disk({ identifiable: false, reason: "virtual" }), "n1").vars.reasonKey, "reason.virtual");
  assert.equal(diskState(disk({ identifiable: false, reason: "made-up" }), "n1").vars.reasonKey, "reason.other");
  assert.equal(diskState(disk({ present: false }), "n1").cls, "off");
  assert.equal(diskState(disk(), "n1").cls, "ok");
});

test("the view shows device, disk, serial, size, identity, kind and state", () => {
  const out = html(view(ready()));
  for (const want of ["sda", "ATA ST4000VN008", "ZA1ABC23", "3.6 TiB", "wwn:5000c500a1b2c3d4", "Identity type", "WWN", "present"]) assert.ok(out.includes(want), want);
});

test("each disk is a card as design v3.2 draws it, with the numbers the hub has", () => {
  const st = ready({ disks: { kind: "ready", items: [disk({ transport: "sata", first_seen: "2026-11-01T10:00:00Z", last_seen: "2026-11-28T10:00:00Z" }), disk({ device: "nvme0n1", serial: "S2", key: "wwn:2" })], message: "" } });
  const out = html(view(st));
  assert.equal(out.split('class="disk-card"').length - 1, 2);
  assert.ok(out.includes('<span class="pill">2</span>'));
  for (const want of ["sata", "ID / serial: ZA1ABC23", "First seen", "Last seen", "3.6 TiB"]) assert.ok(out.includes(want), want);
  assert.ok(html(view(ready())).includes('<span class="pill">1</span>'));
  assert.ok(html(view(ready({ disks: { kind: "ready", items: [], message: "" } }))).includes('<span class="pill">0</span>'));
  assert.ok(html(view(ready({ locale: "it" }))).includes('<span class="pill">1</span>'));
  assert.ok(!out.includes("disks reported") && !out.includes("disk reported"));
});

test("the section head, the status pill with its dot and the four boxes follow design v3.2", () => {
  const st = ready({ disks: { kind: "ready", items: [disk({ transport: "nvme", first_seen: "2026-11-01T10:00:00Z", last_seen: "2026-11-28T10:00:00Z" })], message: "" } });
  const out = html(view(st));
  // a head per part: the title with a count pill and no intro sentence
  assert.ok(out.includes('<h3 class="sec-title">Disks</h3><span class="pill">1</span>') && !out.includes('class="sec-sub"'));
  assert.ok(out.includes('<h3 class="sec-title">Moves of disks</h3>'));
  // the pill has its dot, and the interface is a pill of its own
  assert.ok(out.includes('<span class="status ok"><span class="dot"></span>present</span>'));
  assert.ok(out.includes('<span class="pill">nvme</span>'));
  // four boxes: size, identity type, first seen, last seen; the key and [i] are in the footer
  assert.equal(out.split('class="disk-stat-box"').length - 1, 4);
  assert.ok(out.includes("Identity type") && out.indexOf('class="disk-foot"') > out.indexOf("Last seen"));
  assert.ok(out.includes('aria-label="What is identity?"') && out.includes("The identity follows the drive"));
  // a disk with no identity has no type and no key
  const none = html(view(ready({ disks: { kind: "ready", items: [disk({ identifiable: false, reason: "virtual", key: "slot:n1:sda" })], message: "" } })));
  assert.ok(!none.includes("slot:n1:sda") && !none.includes("WWN"));
  assert.ok(none.includes('<span class="status warn">'));
  // Italian
  const itOut = html(view(ready({ locale: "it" })));
  assert.ok(itOut.includes('<h3 class="sec-title">Dischi</h3><span class="pill">1</span>'));
  assert.ok(itOut.includes("Tipo di identità"));
  assert.ok(itOut.includes('aria-label="Cos&#39;è l&#39;identità?"'));
  assert.ok(itOut.includes("L&#39;identità segue il disco"));
});

test("infoTip renders a focusable button with tooltip text as a text node, never markup", () => {
  const tip = html(infoTip('What is <x>?', 'Plain <b>text</b>'));
  assert.ok(tip.includes('type="button"') && tip.includes('aria-label="What is &lt;x&gt;?"'));
  assert.ok(tip.includes('role="tooltip">Plain &lt;b&gt;text&lt;/b&gt;</span>'));
  assert.ok(!tip.includes("<b>"));
});

test("nothing the hub does not have is drawn: no temperature, wear, hours, health or test buttons", () => {
  const out = html(view(ready()));
  for (const invented of ["°C", "PASSED", "Temp", "Wear", "Hours", "Reallocated", "Test"]) assert.ok(!out.includes(invented), invented);
  // No note block below the cards; each card has one neutral line and the section head has one pill with [i].
  assert.equal(out.split('role="note"').length - 1, 0);
  assert.ok(out.includes("S.M.A.R.T.: not collected yet"));
  assert.ok(out.includes("S.M.A.R.T.: not collected") && out.includes('aria-label="About S.M.A.R.T. collection"'));
  assert.ok(!out.includes("#149"));
  const itOut = html(view(ready({ locale: "it" })));
  assert.ok(itOut.includes("S.M.A.R.T.: non ancora raccolto"));
  assert.ok(itOut.includes("S.M.A.R.T.: non raccolto") && itOut.includes("non ha ancora segnalato"));
  // No pill or per-card note when there is no disk to talk about.
  assert.ok(!html(view(ready({ disks: { kind: "ready", items: [], message: "" } }))).includes("S.M.A.R.T."));
});

test("a disk that is not identifiable shows the reason, in Italian too", () => {
  const st = ready({ locale: "it", disks: { kind: "ready", items: [disk({ identifiable: false, reason: "usb-bridge", key: "slot:n1:sda" })], message: "" } });
  const out = html(view(st));
  assert.ok(out.includes("non identificabile: un contenitore USB senza WWN"));
  assert.ok(!out.includes("slot:n1:sda"), "the slot key says nothing about the drive");
});

test("hub text never becomes markup", () => {
  const evil = '<img src=x onerror="alert(1)">';
  const st = ready({
    disks: { kind: "ready", items: [disk({ serial: evil, model: evil, device: evil })], message: "" },
    moves: { kind: "ready", items: [{ id: 1, at: "2026-11-26T10:00:00Z", model: evil, serial: "", from: evil, to: "n1" }], message: "" },
  });
  const out = html(view(st));
  assert.ok(!out.includes("<img"), out);
  assert.ok(out.includes("&lt;img"));
  const err = html(view(ready({ disks: { kind: "error", items: [], message: evil } })));
  assert.ok(!err.includes("<img"));
});

test("loading, empty, forbidden and error states", () => {
  const L = (d, m) => html(view(ready({ disks: d, moves: m })));
  const ok = { kind: "ready", items: [], message: "" };
  assert.ok(L({ kind: "loading", items: [] }, ok).includes("Loading the disks"));
  assert.ok(L(ok, ok).includes("This server has reported no disks."));
  assert.ok(L({ kind: "forbidden", items: [] }, ok).includes("You do not have permission"));
  assert.ok(L({ kind: "error", items: [], message: "boom" }, ok).includes("Could not load the disks: boom"));
  assert.ok(L(ok, { kind: "error", items: [], message: "boom" }).includes("Could not load the disk moves: boom"));
  assert.ok(html(view({ ...ready(), ready: false })).includes("Waiting for the dashboard"));
});

test("moves: only those to or from this node, newest as given", () => {
  const mv = (id, from, to) => ({ id, at: "2026-11-26T10:00:00Z", key: "k", model: "M", serial: `S${id}`, from, to });
  const st = ready({ moves: { kind: "ready", items: [mv(1, "n1", "n2"), mv(2, "n3", "n4"), mv(3, "n2", "n1")], message: "" } });
  const out = html(view(st));
  assert.ok(out.includes("S1") && out.includes("S3") && !out.includes("S2"));
  assert.ok(out.includes('<h3 class="sec-title">Moves of disks</h3><span class="pill">2</span>'));
  assert.ok(html(view(ready({ moves: { kind: "ready", items: [mv(2, "n3", "n4")], message: "" } }))).includes("No disk has moved"));
  assert.ok(html(view(ready({ moves: { kind: "ready", items: [{ ...mv(5, "n1", "n2"), model: "", serial: "" }], message: "" } }))).includes("(unknown disk)"));
});

function harness() {
  const sent = [];
  const app = createApp({ post: (m) => sent.push(m) });
  return { app, sent };
}
const init = (over = {}) => ({ regulus: PROTOCOL, type: "init", locale: "it", theme: { "--ink": "#fff" }, context: { node: "n1" }, ...over });

test("start says ready; init asks for the disks, moves, and health of the node", () => {
  const { app, sent } = harness();
  app.start();
  assert.deepEqual(sent, [{ regulus: 1, type: "ready" }]);
  assert.equal(app.receive(init()), true);
  assert.deepEqual(sent.slice(1), [
    { regulus: 1, type: "request", id: 1, op: "inventory.disks", params: { node: "n1" } },
    { regulus: 1, type: "request", id: 2, op: "inventory.disk_moves", params: { limit: MOVES_LIMIT } },
    { regulus: 1, type: "request", id: 3, op: "inventory.disk_health", params: { node: "n1" } },
  ]);
  assert.equal(app.state.locale, "it");
  assert.deepEqual(app.state.theme, { "--ink": "#fff" });
});

test("responses fill the state: whole route JSON or a bare list", () => {
  const { app } = harness();
  app.receive(init());
  app.receive({ regulus: 1, type: "response", id: 1, ok: true, data: { agent: "n1", disks: [disk()] } });
  app.receive({ regulus: 1, type: "response", id: 2, ok: true, data: [] });
  app.receive({ regulus: 1, type: "response", id: 3, ok: true, data: { agent: "n1", state: "ok", disks: [] } });
  assert.equal(app.state.disks.kind, "ready");
  assert.equal(app.state.disks.items.length, 1);
  assert.equal(app.state.moves.kind, "ready");
  assert.equal(app.state.health.kind, "ready");
});

test("S.M.A.R.T. health verdict and metrics render on the disk card and hide the note", () => {
  const st = ready({
    health: {
      kind: "ready",
      message: "",
      data: {
        agent: "n1",
        state: "ok",
        disks: [
          {
            key: "wwn:5000c500a1b2c3d4",
            device: "sda",
            status: "ok",
            verdict: "passed",
            values: [
              { metric: "temperature_celsius", source: "smartctl:temperature.current", raw: 34 },
              { metric: "percentage_used", source: "ata:devstat.percentage_used", raw: 9 },
              { metric: "power_on_hours", source: "smartctl:power_on_time.hours", raw: 1200 },
              { metric: "reallocated_sectors", source: "ata:5", raw: 0 },
            ],
          },
        ],
      },
    },
  });
  const out = html(view(st));
  for (const want of ["Healthy (PASSED)", "34 °C", "9%", "1200 h"]) assert.ok(out.includes(want), want);
  assert.ok(!out.includes('role="note"'));
  assert.ok(!out.includes("S.M.A.R.T.: not collected"));
});

test("403 and forbidden are shown as no permission; other errors as errors; odd data as an error", () => {
  const { app } = harness();
  app.receive(init());
  app.receive({ regulus: 1, type: "response", id: 1, ok: false, error: { code: "forbidden", message: "no" } });
  app.receive({ regulus: 1, type: "response", id: 2, ok: false, error: { code: "http", status: 500, message: "down" } });
  assert.equal(app.state.disks.kind, "forbidden");
  assert.equal(app.state.moves.kind, "error");
  assert.equal(app.state.moves.message, "down");
  const b = harness();
  b.app.receive(init());
  b.app.receive({ regulus: 1, type: "response", id: 1, ok: false, error: { status: 403, message: "x" } });
  assert.equal(b.app.state.disks.kind, "forbidden");
  b.app.receive({ regulus: 1, type: "response", id: 2, ok: true, data: { nope: 1 } });
  assert.equal(b.app.state.moves.kind, "error");
});

test("messages that are not protocol 1, or unknown, or for an unknown request, change nothing", () => {
  const { app } = harness();
  app.receive(init());
  for (const m of [null, "x", {}, { regulus: 2, type: "init" }, { regulus: 1, type: "weird" }, { regulus: 1, type: "response", id: 99, ok: true, data: [] }]) {
    assert.equal(app.receive(m), false);
  }
  assert.equal(app.state.disks.kind, "loading");
});

test("a second init (another node) drops answers still in flight", () => {
  const { app, sent } = harness();
  app.receive(init({ context: { node: "n1" } }));
  app.receive(init({ context: { node: "n2" } }));
  assert.equal(sent.at(-3).params.node, "n2");
  // the answer to the first request (id 1) must not be drawn for n2
  assert.equal(app.receive({ regulus: 1, type: "response", id: 1, ok: true, data: [disk({ device: "OLD" })] }), false);
  assert.equal(app.state.disks.kind, "loading");
  assert.equal(app.receive({ regulus: 1, type: "response", id: 4, ok: true, data: [] }), true);
});

test("theme messages replace the theme; only plain custom properties pass", () => {
  assert.deepEqual(sanitizeTheme({ "--ink": "#fff", "--bg": "url(http://x/y)", color: "red", "--a;b": "1", "--ok": "1;2", "--long": "x".repeat(300), "--n": 5 }), { "--ink": "#fff" });
  assert.deepEqual(sanitizeTheme(null), {});
  const { app } = harness();
  app.receive(init());
  assert.equal(app.receive({ regulus: 1, type: "theme", theme: { "--ink": "#000" } }), true);
  assert.deepEqual(app.state.theme, { "--ink": "#000" });
});

test("toDom builds elements and text nodes, and only sets known attributes", () => {
  const made = [];
  const doc = {
    createTextNode: (s) => ({ text: s }),
    createElement: (tag) => {
      const el = { tag, attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, appendChild(k) { this.kids.push(k); } };
      made.push(el);
      return el;
    },
  };
  const el = toDom(doc, { tag: "p", attrs: { class: "a", onclick: "evil()" }, kids: ["<b>x</b>"] });
  assert.deepEqual(el.attrs, { class: "a" });
  assert.deepEqual(el.kids, [{ text: "<b>x</b>" }]);
});

test("section title is Disks/Dischi and virtual disks show a virtual/virtuale pill (Hyper-V, VMware, real SATA)", () => {
  const hyperVBeforeAgent = disk({ device: "sda", vendor: "MSFT", model: "Virtual Disk", transport: "scsi", serial: "", identifiable: false, kind: "none", reason: "virtual", key: "slot:n1:sda" });
  const hyperVWithFlag = disk({ device: "sdb", vendor: "MSFT", model: "Virtual Disk", transport: "scsi", serial: "", identifiable: false, kind: "none", reason: "virtual", virtual: true, key: "slot:n1:sdb" });
  const vmwareWithSerial = disk({ device: "sdc", vendor: "VMware", model: "Virtual disk", transport: "scsi", serial: "6000c29a1b2c3d4e", identifiable: true, kind: "model-serial", virtual: true, key: "ms:VMware:Virtual disk:6000c29a1b2c3d4e" });
  const realSata = disk({ device: "sdd", vendor: "ATA", model: "ST4000VN008", transport: "sata", serial: "ZA1ABC23", identifiable: true, kind: "wwn", virtual: false, key: "wwn:5000c500a1b2c3d4" });

  // English
  for (const d of [hyperVBeforeAgent, hyperVWithFlag, vmwareWithSerial]) {
    const out = html(view(ready({ locale: "en", disks: { kind: "ready", items: [d], message: "" } })));
    assert.ok(out.includes('<h3 class="sec-title">Disks</h3>'), "EN title");
    assert.ok(out.includes('<span class="pill">virtual</span>'), `EN virtual pill for ${d.model}`);
  }
  const vmwareEn = html(view(ready({ locale: "en", disks: { kind: "ready", items: [vmwareWithSerial], message: "" } })));
  assert.ok(vmwareEn.includes('<span class="status ok"><span class="dot"></span>present</span>'));

  const sataEn = html(view(ready({ locale: "en", disks: { kind: "ready", items: [realSata], message: "" } })));
  assert.ok(sataEn.includes('<span class="pill">sata</span>'));
  assert.ok(!sataEn.includes('<span class="pill">virtual</span>'));

  // Italian
  for (const d of [hyperVBeforeAgent, hyperVWithFlag, vmwareWithSerial]) {
    const out = html(view(ready({ locale: "it", disks: { kind: "ready", items: [d], message: "" } })));
    assert.ok(out.includes('<h3 class="sec-title">Dischi</h3>'), "IT title");
    assert.ok(out.includes('<span class="pill">virtuale</span>'), `IT virtual pill for ${d.model}`);
  }
  const vmwareIt = html(view(ready({ locale: "it", disks: { kind: "ready", items: [vmwareWithSerial], message: "" } })));
  assert.ok(vmwareIt.includes('<span class="status ok"><span class="dot"></span>presente</span>'));

  const sataIt = html(view(ready({ locale: "it", disks: { kind: "ready", items: [realSata], message: "" } })));
  assert.ok(sataIt.includes('<span class="pill">sata</span>'));
  assert.ok(!sataIt.includes('<span class="pill">virtuale</span>'));

  // Empty state in Italian
  const emptyIt = html(view(ready({ locale: "it", disks: { kind: "ready", items: [], message: "" } })));
  assert.ok(emptyIt.includes("Questo server non ha segnalato dischi."));
});

