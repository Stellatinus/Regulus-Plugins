// Disks: the "Disks" tab of the node window (Regulus plugin `disks`).
//
// ONE dependency-free ES module. It runs in a sandboxed iframe with an opaque
// origin (no cookie, no storage, no network): the only door is postMessage to
// the dashboard, protocol v1 (docs/plugins/README.md in Regulus, "How widget
// code is isolated from the session"):
//
//   dashboard -> module  {regulus:1, type:"init", locale:"en"|"it", theme:{"--var":"value"}, context:{node}}
//                        {regulus:1, type:"response", id, ok:true, data}
//                        {regulus:1, type:"response", id, ok:false, error:{code, message}}
//                        {regulus:1, type:"theme", theme:{...}}
//   module -> dashboard  {regulus:1, type:"ready"}
//                        {regulus:1, type:"request", id, op, params}
//                        {regulus:1, type:"resize", height}
//
// Ops used, both read-only: `inventory.disks` {node} (the JSON of
// GET /api/agents/{id}/disks) and `inventory.disk_moves` {limit} (the JSON of
// GET /api/disks/moves). The dashboard decides whether the viewer may read them
// (inventory.read); a refusal arrives as an error and is shown as such.
//
// Shape of the file: pure functions first (texts, formatting, the state, the
// view as a tree of plain nodes), tested with node's test runner; then a thin
// DOM layer that is started only inside a browser frame. Text from the hub
// (serials, models, server ids) is NEVER put in markup: it is always a text
// node, and `html()` below escapes it for tests.

export const PROTOCOL = 1;
export const MOVES_LIMIT = 200;

const KINDS = ["wwn", "eui64", "nguid", "model-serial", "none"];
const REASONS = ["no-identifier", "virtual", "usb-bridge", "placeholder-serial", "duplicate"];

// The texts are those of the Physical disks panel of the core (servers.disks.*),
// plus the ones a frame needs that the page did not.
export const TEXTS = {
  en: {
    title: "Disks",
    "info.identity.label": "What is identity?",
    "info.identity.body": "The identity follows the drive, not the device name: it stays the same when the disk is moved to another server.",
    loading: "Loading the disks…",
    loadError: "Could not load the disks: {message}",
    none: "This server has reported no disks.",
    forbidden: "You do not have permission to see the disks of this server.",
    waiting: "Waiting for the dashboard…",
    "pill.virtual": "virtual",
    "column.device": "Device",
    "column.disk": "Disk",
    "column.serial": "Serial",
    "column.size": "Size",
    "column.identity": "Identity",
    "column.state": "State",
    "card.serial": "ID / serial",
    "card.identityType": "Identity type",
    "card.firstSeen": "First seen",
    "card.lastSeen": "Last seen",
    "smart.title": "S.M.A.R.T.",
    "smart.notCollected": "S.M.A.R.T.: not collected yet",
    "smart.pill": "S.M.A.R.T.: not collected",
    "smart.infoLabel": "About S.M.A.R.T. collection",
    "smart.body": "Health, temperature, wear and hours of use need S.M.A.R.T. data that the server has not reported yet.",
    "smart.passed": "Healthy (PASSED)",
    "smart.failed": "S.M.A.R.T. FAILED",
    "smart.standby": "Standby",
    "smart.noSmart": "No S.M.A.R.T.",
    "smart.error": "S.M.A.R.T. error",
    "smart.temp": "Temperature",
    "smart.wear": "Wear",
    "smart.hours": "Power-on hours",
    "smart.reallocated": "Reallocated sectors",
    "smart.state.not_granted": "S.M.A.R.T. reading is not enabled on this server (systemctl enable --now regulus-agent-smart.path).",
    "smart.state.smartctl_missing": "smartmontools is not installed on this server.",
    "smart.state.no_helper": "The S.M.A.R.T. helper unit is not installed (run regulus host-sync).",
    "smart.state.helper_failed": "The S.M.A.R.T. helper failed: {message}",
    "kind.wwn": "WWN",
    "kind.eui64": "EUI-64",
    "kind.nguid": "NGUID",
    "kind.model-serial": "model and serial",
    "kind.none": "none",
    "state.ok": "present",
    "state.absent": "not reported now",
    "state.contested": "Conflict: server {other} reports this disk too",
    "state.notIdentifiable": "not identifiable: {reason}",
    "reason.no-identifier": "the drive reports no identifier",
    "reason.virtual": "a virtual disk (its serial is not the drive's)",
    "reason.usb-bridge": "a USB enclosure without a WWN",
    "reason.placeholder-serial": "the serial is a filler",
    "reason.duplicate": "two disks report the same identifier",
    "reason.other": "no reliable identifier",
    "moves.title": "Moves of disks",
    "moves.loadError": "Could not load the disk moves: {message}",
    "moves.loading": "Loading the moves…",
    "moves.none": "No disk has moved to or from this server.",
    "moves.column.when": "When",
    "moves.column.disk": "Disk",
    "moves.column.from": "From",
    "moves.column.to": "To",
    "moves.unknownDisk": "(unknown disk)",
  },
  it: {
    title: "Dischi",
    "info.identity.label": "Cos'è l'identità?",
    "info.identity.body": "L'identità segue il disco, non il nome del dispositivo: resta la stessa quando il disco passa a un altro server.",
    loading: "Caricamento dei dischi…",
    loadError: "Impossibile caricare i dischi: {message}",
    none: "Questo server non ha segnalato dischi.",
    forbidden: "Non hai il permesso di vedere i dischi di questo server.",
    waiting: "In attesa della dashboard…",
    "pill.virtual": "virtuale",
    "column.device": "Dispositivo",
    "column.disk": "Disco",
    "column.serial": "Seriale",
    "column.size": "Dimensione",
    "column.identity": "Identità",
    "column.state": "Stato",
    "card.serial": "ID / seriale",
    "card.identityType": "Tipo di identità",
    "card.firstSeen": "Visto la prima volta",
    "card.lastSeen": "Visto l'ultima volta",
    "smart.title": "S.M.A.R.T.",
    "smart.notCollected": "S.M.A.R.T.: non ancora raccolto",
    "smart.pill": "S.M.A.R.T.: non raccolto",
    "smart.infoLabel": "Informazioni sulla raccolta S.M.A.R.T.",
    "smart.body": "Salute, temperatura, usura e ore di funzionamento richiedono dati S.M.A.R.T. che il server non ha ancora segnalato.",
    "smart.passed": "In salute (PASSED)",
    "smart.failed": "S.M.A.R.T. NON SUPERATO",
    "smart.standby": "Standby",
    "smart.noSmart": "Nessun S.M.A.R.T.",
    "smart.error": "Errore S.M.A.R.T.",
    "smart.temp": "Temperatura",
    "smart.wear": "Usura",
    "smart.hours": "Ore di accensione",
    "smart.reallocated": "Settori riallocati",
    "smart.state.not_granted": "La lettura S.M.A.R.T. non è abilitata su questo server (systemctl enable --now regulus-agent-smart.path).",
    "smart.state.smartctl_missing": "smartmontools non è installato su questo server.",
    "smart.state.no_helper": "La unit helper S.M.A.R.T. non è installata (esegui regulus host-sync).",
    "smart.state.helper_failed": "L'helper S.M.A.R.T. ha restituito un errore: {message}",
    "kind.wwn": "WWN",
    "kind.eui64": "EUI-64",
    "kind.nguid": "NGUID",
    "kind.model-serial": "modello e seriale",
    "kind.none": "nessuna",
    "state.ok": "presente",
    "state.absent": "non segnalato ora",
    "state.contested": "Conflitto: anche il server {other} segnala questo disco",
    "state.notIdentifiable": "non identificabile: {reason}",
    "reason.no-identifier": "il disco non segnala alcun identificativo",
    "reason.virtual": "un disco virtuale (il seriale non è quello del disco)",
    "reason.usb-bridge": "un contenitore USB senza WWN",
    "reason.placeholder-serial": "il seriale è un valore segnaposto",
    "reason.duplicate": "due dischi segnalano lo stesso identificativo",
    "reason.other": "nessun identificativo affidabile",
    "moves.title": "Spostamenti di dischi",
    "moves.loadError": "Impossibile caricare gli spostamenti dei dischi: {message}",
    "moves.loading": "Caricamento degli spostamenti…",
    "moves.none": "Nessun disco è passato da o verso questo server.",
    "moves.column.when": "Quando",
    "moves.column.disk": "Disco",
    "moves.column.from": "Da",
    "moves.column.to": "A",
    "moves.unknownDisk": "(disco sconosciuto)",
  },
};

export function normalizeLocale(locale) {
  return locale === "it" ? "it" : "en";
}

// t returns the text for a key in a language (English when the Italian one is
// missing), with {name} replaced by vars.name. A value is inserted as text.
export function t(locale, key, vars = {}) {
  const table = TEXTS[normalizeLocale(locale)];
  const text = table[key] ?? TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}

const BYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

// Same rule as the dashboard's formatBytes: "512 B", "1.5 KiB", "15.3 GiB".
export function formatBytes(bytes) {
  let value = Math.max(0, Number(bytes) || 0);
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${BYTE_UNITS[unit]}`;
}

export function formatWhen(iso, locale) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso ?? "-");
  try {
    return d.toLocaleString(normalizeLocale(locale));
  } catch {
    return d.toISOString();
  }
}

// diskState decides the state of one disk as seen from `node` (a server id):
// on the page of the server that contests a disk, the other server is the one
// that holds it. Returns {cls, key, vars}: a severity class and a text key.
export function diskState(disk, node) {
  if (disk.contested) {
    const other = disk.agent === node ? disk.contested_by : disk.agent;
    return { cls: "warn", key: "state.contested", vars: { other: other || "?" } };
  }
  if (!disk.identifiable) {
    const reason = REASONS.includes(disk.reason) ? disk.reason : "other";
    return { cls: "warn", key: "state.notIdentifiable", vars: { reasonKey: `reason.${reason}` } };
  }
  if (!disk.present) return { cls: "off", key: "state.absent", vars: {} };
  return { cls: "ok", key: "state.ok", vars: {} };
}

// ---- The view: a tree of {tag, attrs, kids}; a kid is a node or a string. ----

const h = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false) });

// infoTip draws a small [i] button with a tooltip shown on hover, focus, and tap.
// Both label and text are inserted as text/escaped attributes, never markup.
export function infoTip(label, text) {
  return h(
    "span",
    { class: "info-wrap" },
    h("button", { type: "button", class: "info-btn", "aria-label": label, title: text }, "i"),
    h("span", { class: "info-tip", role: "tooltip" }, text),
  );
}

// A part of the tab with the section head of design v3.2 (`ws-section-head`): a
// small upper-case title with an optional count pill next to it, and an optional extra on the right.
function section(title, count, body, extra = null) {
  const right = extra ? h("div", { class: "sec-right" }, extra) : null;
  return h(
    "section",
    { class: "panel" },
    h("div", { class: "sec-head" }, h("div", { class: "sec-title-wrap" }, h("h3", { class: "sec-title" }, title), count !== null && count !== undefined ? h("span", { class: "pill" }, String(count)) : null), right),
    ...body,
  );
}

// One disk as a card, as design v3.2 draws it (docs/design-system/regulus-console-v3.2.html
// in Regulus, `.disk-card`): the device and how it is attached, the model, the
// serial and the state; a row of four boxes; and a footer. The boxes hold what
// the hub has (size, kind of identity, first and last seen); the design's used
// space, temperature, wear, hours, reallocated sectors and its test buttons are
// not here: the hub has none of them (S.M.A.R.T., Regulus#149) and no node
// takes commands. The identity key takes the place of the buttons' row.
function findSmartDisk(state, disk) {
  const disks = state.health && state.health.kind === "ready" && state.health.data && Array.isArray(state.health.data.disks) ? state.health.data.disks : null;
  if (!disks) return null;
  if (disk.identifiable && disk.key) {
    const byKey = disks.find((s) => s.key === disk.key);
    if (byKey) return byKey;
  }
  return disks.find((s) => s.device === disk.device) || null;
}

function smartVal(sd, metric) {
  if (!sd || !Array.isArray(sd.values)) return null;
  return sd.values.find((v) => v.metric === metric) || null;
}

function smartSection(state, sd) {
  const L = state.locale;
  let badgeCls = "off";
  let badgeText = t(L, "smart.noSmart");
  if (sd.status === "ok") {
    if (sd.verdict === "passed") {
      badgeCls = "ok";
      badgeText = t(L, "smart.passed");
    } else if (sd.verdict === "failed") {
      badgeCls = "warn";
      badgeText = t(L, "smart.failed");
    }
  } else if (sd.status === "standby") {
    badgeText = t(L, "smart.standby");
  } else if (sd.status === "error") {
    badgeCls = "warn";
    badgeText = t(L, "smart.error");
  }
  const temp = smartVal(sd, "temperature_celsius");
  const pctUsed = smartVal(sd, "percentage_used");
  const wearLvl = smartVal(sd, "wear_leveling");
  const hours = smartVal(sd, "power_on_hours");
  const realloc = smartVal(sd, "reallocated_sectors");
  const wearText = pctUsed ? `${pctUsed.raw}%` : wearLvl && wearLvl.normalized ? `${wearLvl.normalized}/100` : "-";
  const stat = (label, value) => h("div", { class: "disk-smart-box" }, h("div", { class: "disk-stat-label" }, label), h("div", { class: "disk-stat-val" }, value));
  return h(
    "div",
    { class: "disk-smart" },
    h("div", { class: "disk-smart-head" }, h("span", { class: "disk-stat-label" }, t(L, "smart.title")), h("span", { class: `status ${badgeCls}` }, h("span", { class: "dot" }), badgeText)),
    sd.status === "ok"
      ? h(
          "div",
          { class: "disk-metrics-grid" },
          stat(t(L, "smart.temp"), temp ? `${temp.raw} °C` : "-"),
          stat(t(L, "smart.wear"), wearText),
          stat(t(L, "smart.hours"), hours ? `${hours.raw} h` : "-"),
          stat(t(L, "smart.reallocated"), realloc ? String(realloc.raw) : "-"),
        )
      : null,
  );
}

function isVirtualDisk(disk) {
  return disk.virtual === true || disk.reason === "virtual" || disk.identity_reason === "virtual";
}

function diskCard(state, disk) {
  const L = state.locale;
  const st = diskState(disk, state.node);
  const stateText = st.vars.reasonKey ? t(L, st.key, { reason: t(L, st.vars.reasonKey) }) : t(L, st.key, st.vars);
  const model = [disk.vendor, disk.model].filter(Boolean).join(" ") || "-";
  const kind = KINDS.includes(disk.kind) ? t(L, `kind.${disk.kind}`) : String(disk.kind ?? "");
  const stat = (label, value) => h("div", { class: "disk-stat-box" }, h("div", { class: "disk-stat-label" }, label), h("div", { class: "disk-stat-val" }, value));
  const sd = findSmartDisk(state, disk);
  const virtual = isVirtualDisk(disk);
  return h(
    "article",
    { class: "disk-card" },
    h(
      "div",
      { class: "disk-head" },
      h(
        "div",
        { class: "disk-id" },
        h(
          "div",
          { class: "disk-device" },
          h("span", { class: "disk-name mono" }, String(disk.device ?? "")),
          disk.transport ? h("span", { class: "pill" }, String(disk.transport)) : null,
          virtual ? h("span", { class: "pill" }, t(L, "pill.virtual")) : null,
        ),
        h("div", { class: "disk-model" }, model),
        h("div", { class: "disk-serial mono" }, `${t(L, "card.serial")}: ${disk.serial || "-"}`),
      ),
      h("span", { class: `status ${st.cls}` }, h("span", { class: "dot" }), stateText),
    ),
    h(
      "div",
      { class: "disk-metrics-grid" },
      stat(t(L, "column.size"), disk.size_bytes ? formatBytes(disk.size_bytes) : "-"),
      stat(t(L, "card.identityType"), disk.identifiable ? kind : "-"),
      stat(t(L, "card.firstSeen"), disk.first_seen ? formatWhen(disk.first_seen, L) : "-"),
      stat(t(L, "card.lastSeen"), disk.last_seen ? formatWhen(disk.last_seen, L) : "-"),
    ),
    sd ? smartSection(state, sd) : h("div", { class: "disk-smart" }, h("span", { class: "muted small" }, t(L, "smart.notCollected"))),
    h(
      "div",
      { class: "disk-foot" },
      h("span", { class: "disk-foot-label" }, h("span", { class: "disk-stat-label" }, t(L, "column.identity")), infoTip(t(L, "info.identity.label"), t(L, "info.identity.body"))),
      disk.identifiable ? h("span", { class: "mono key" }, String(disk.key ?? "")) : h("span", { class: "muted" }, "-"),
    ),
  );
}

// smartSummaryPill shows one quiet pill with [i] in the section head when S.M.A.R.T. is not collected.
function smartSummaryPill(state) {
  const L = state.locale;
  const hd = state.health && state.health.kind === "ready" ? state.health.data : null;
  if (hd && hd.state === "ok") return null;
  let body = t(L, "smart.body");
  if (hd && hd.state && hd.state !== "not_reported") {
    const k = `smart.state.${hd.state}`;
    if (TEXTS.en[k]) body = t(L, k, { message: hd.message || "" });
  }
  return h("span", { class: "smart-summary" }, h("span", { class: "pill" }, t(L, "smart.pill")), infoTip(t(L, "smart.infoLabel"), body));
}

function movesTable(state, mine) {
  const L = state.locale;
  const heads = ["when", "disk", "from", "to"].map((c) => h("th", { scope: "col" }, t(L, `moves.column.${c}`)));
  const rows = mine.map((m) =>
    h(
      "tr",
      {},
      h("td", {}, formatWhen(m.at, L)),
      h("td", {}, m.model || m.serial ? [m.model, m.serial].filter(Boolean).join(" ") : t(L, "moves.unknownDisk")),
      h("td", { class: "mono" }, String(m.from ?? "")),
      h("td", { class: "mono" }, String(m.to ?? "")),
    ),
  );
  return h("div", { class: "table-wrap" }, h("table", { class: "cards" }, h("thead", {}, h("tr", {}, ...heads)), h("tbody", {}, ...rows)));
}

// view turns the state into the tree to draw. No data is ever markup.
export function view(state) {
  const L = state.locale;
  if (!state.ready) return h("main", {}, h("p", { class: "muted", role: "status" }, t(L, "waiting")));

  const d = state.disks;
  const body = [];
  let count = null;
  let extra = null;
  if (d.kind === "loading") body.push(h("p", { class: "muted", role: "status" }, t(L, "loading")));
  else if (d.kind === "forbidden") body.push(h("p", { role: "alert" }, t(L, "forbidden")));
  else if (d.kind === "error") body.push(h("p", { role: "alert" }, t(L, "loadError", { message: d.message })));
  else {
    count = d.items.length;
    if (d.items.length === 0) body.push(h("p", { class: "muted" }, t(L, "none")));
    else {
      extra = smartSummaryPill(state);
      body.push(h("div", { class: "disks-grid" }, ...d.items.map((x) => diskCard(state, x))));
    }
  }
  const parts = [section(t(L, "title"), count, body, extra)];

  const m = state.moves;
  const movesBody = [];
  let movesCount = null;
  if (m.kind === "loading") movesBody.push(h("p", { class: "muted", role: "status" }, t(L, "moves.loading")));
  else if (m.kind === "forbidden") movesBody.push(h("p", { role: "alert" }, t(L, "forbidden")));
  else if (m.kind === "error") movesBody.push(h("p", { role: "alert" }, t(L, "moves.loadError", { message: m.message })));
  else {
    const mine = m.items.filter((x) => x.from === state.node || x.to === state.node);
    if (mine.length > 0) movesCount = mine.length;
    movesBody.push(mine.length === 0 ? h("p", { class: "muted" }, t(L, "moves.none")) : movesTable(state, mine));
  }
  parts.push(section(t(L, "moves.title"), movesCount, movesBody));
  return h("main", {}, ...parts);
}

// html serializes a tree with every text escaped. The frame does not use it
// (it builds DOM nodes); the tests do, to check that no data becomes markup.
export function html(node) {
  if (typeof node === "string") return escapeHtml(node);
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${escapeHtml(String(v))}"`)
    .join("");
  return `<${node.tag}${attrs}>${node.kids.map(html).join("")}</${node.tag}>`;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ---- The state machine: messages in, requests out. No DOM, no window. ----

const THEME_NAME = /^--[a-z0-9-]{1,40}$/;

// sanitizeTheme keeps only CSS custom properties with short plain values: the
// theme is the dashboard's, but the module does not trust a message with
// anything that could load a resource.
export function sanitizeTheme(theme) {
  const out = {};
  if (!theme || typeof theme !== "object") return out;
  for (const [name, value] of Object.entries(theme)) {
    if (!THEME_NAME.test(name) || typeof value !== "string" || value.length > 200) continue;
    if (/url\s*\(|@import|expression\s*\(|[;{}]/i.test(value)) continue;
    out[name] = value;
  }
  return out;
}

const idle = () => ({ kind: "loading", items: [], message: "" });

export function initialState() {
  return { ready: false, locale: "en", node: "", theme: {}, disks: idle(), moves: idle(), health: idle() };
}

function failure(error) {
  const code = error && typeof error === "object" ? String(error.code ?? "") : "";
  const status = error && typeof error === "object" ? Number(error.status) : NaN;
  const message = error && typeof error === "object" && error.message ? String(error.message) : "?";
  if (status === 403 || code === "forbidden" || code === "permission_denied") return { kind: "forbidden", items: [], message };
  return { kind: "error", items: [], message };
}

function listOf(data, field) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && Array.isArray(data[field])) return data[field];
  return null;
}

// createApp holds the state and talks only through `post(message)`, which the
// frame binds to window.parent. `receive(message)` handles one message from
// the dashboard and returns true when the state changed and must be redrawn.
export function createApp({ post }) {
  let state = initialState();
  let nextId = 1;
  let pending = new Map(); // request id -> {field, listField}

  const request = (op, params, field, listField) => {
    const id = nextId++;
    pending.set(id, { field, listField });
    post({ regulus: PROTOCOL, type: "request", id, op, params });
  };

  return {
    get state() {
      return state;
    },
    start() {
      post({ regulus: PROTOCOL, type: "ready" });
    },
    receive(msg) {
      if (!msg || typeof msg !== "object" || msg.regulus !== PROTOCOL) return false;
      switch (msg.type) {
        case "init": {
          const node = msg.context && typeof msg.context.node === "string" ? msg.context.node : "";
          // A new node (or a second init) drops what is still in flight: a
          // late answer for another node must never be drawn here.
          pending = new Map();
          state = { ready: true, locale: normalizeLocale(msg.locale), node, theme: sanitizeTheme(msg.theme), disks: idle(), moves: idle(), health: idle() };
          request("inventory.disks", { node }, "disks", "disks");
          request("inventory.disk_moves", { limit: MOVES_LIMIT }, "moves", "moves");
          request("inventory.disk_health", { node }, "health", null);
          return true;
        }
        case "theme":
          state = { ...state, theme: sanitizeTheme(msg.theme) };
          return true;
        case "response": {
          const p = pending.get(msg.id);
          if (!p) return false;
          pending.delete(msg.id);
          if (msg.ok === true) {
            if (p.listField === null) {
              state = { ...state, [p.field]: msg.data && typeof msg.data === "object" ? { kind: "ready", data: msg.data, message: "" } : failure({ message: "unexpected answer" }) };
            } else {
              const items = listOf(msg.data, p.listField);
              state = { ...state, [p.field]: items ? { kind: "ready", items, message: "" } : failure({ message: "unexpected answer" }) };
            }
          } else {
            state = { ...state, [p.field]: failure(msg.error) };
          }
          return true;
        }
        default:
          return false;
      }
    },
  };
}

// ---- The DOM layer: only runs in a browser frame, never under test. ----

const ATTRS = new Set(["class", "role", "scope", "title", "type", "aria-label"]);

export function toDom(doc, node) {
  if (typeof node === "string") return doc.createTextNode(node);
  const el = doc.createElement(node.tag);
  for (const [k, v] of Object.entries(node.attrs)) if (ATTRS.has(k)) el.setAttribute(k, String(v));
  for (const kid of node.kids) el.appendChild(toDom(doc, kid));
  return el;
}

// The frame has no inline <style> (the host's policy forbids it) and no
// stylesheet to load: the look is a constructable stylesheet, which is CSSOM,
// not markup. Every colour comes from the dashboard's variables, with the
// dashboard's dark theme as the fallback.
export const STYLE = `
:root { color-scheme: dark light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 2px 2px 10px; font: 14px/1.45 var(--f-body, 'Inter', system-ui, sans-serif); color: var(--ink, #eef0f5); background: transparent; }
main { display: flex; flex-direction: column; gap: 28px; }
p { margin: 6px 0; } .muted { color: var(--muted, #9aa3b5); } .faint { color: var(--faint, #70798d); }
.mono { font-family: var(--f-mono, 'JetBrains Mono', ui-monospace, monospace); word-break: break-all; }
.small { font-size: 11.5px; }
.sec-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
.sec-right { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.smart-summary { display: inline-flex; align-items: center; gap: 6px; }
.sec-right .info-tip { left: auto; right: 0; bottom: auto; top: calc(100% + 6px); }
.sec-title-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sec-title { margin: 0; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.09em; color: var(--faint, #70798d); }
.sec-sub { margin: 3px 0 0; font-size: 12px; color: var(--muted, #9aa3b5); }
.disks-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.disk-card { display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: 18px 20px; border: 1px solid var(--line, rgba(255,255,255,0.08)); border-radius: 16px; background: var(--surface, #161920); box-shadow: var(--shadow-card, 0 10px 28px -14px rgba(0,0,0,0.5)), inset 0 1px 0 color-mix(in srgb, var(--ink, #fff) 4%, transparent); }
.disk-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.disk-id { min-width: 0; }
.disk-device { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.disk-name { font-size: 14.5px; font-weight: 700; color: var(--ink, #eef0f5); }
.disk-model { margin-top: 3px; font-size: 12.5px; color: var(--muted, #9aa3b5); }
.disk-serial { margin-top: 2px; font-size: 10.5px; color: var(--faint, #70798d); }
.pill { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 7px; font: 500 11px var(--f-mono, ui-monospace, monospace); --c: var(--chart-disk, var(--info, #22d3ee)); color: var(--c); background: color-mix(in srgb, var(--c) 12%, transparent); border: 1px solid color-mix(in srgb, var(--c) 26%, transparent); }
.status { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 500; flex-shrink: 0; max-width: 60%; text-align: left; color: var(--sev); background: color-mix(in srgb, var(--sev) 10%, transparent); border: 1px solid color-mix(in srgb, var(--sev) 22%, transparent); }
.status .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--sev); flex-shrink: 0; }
.status.ok { --sev: var(--ok, #34d399); } .status.warn { --sev: var(--warn, #fbbf24); } .status.off { --sev: var(--off, #8a90a2); }
.status.ok .dot { animation: pulse 2.6s ease-in-out infinite; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .status.ok .dot { animation: none; } }
.disk-metrics-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.disk-stat-box { min-width: 0; padding: 9px 10px; border-radius: 10px; background: var(--surface-deep, #11141b); border: 1px solid color-mix(in srgb, var(--ink, #fff) 6%, transparent); }
.disk-stat-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint, #70798d); }
.disk-stat-val { margin-top: 3px; font: 600 12.5px var(--f-mono, ui-monospace, monospace); color: var(--ink, #eef0f5); word-break: break-word; }
.disk-smart { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--ink, #fff) 6%, transparent); }
.disk-smart-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.disk-smart-box { min-width: 0; padding: 8px 10px; border-radius: 10px; background: var(--surface-deep, #11141b); border: 1px solid color-mix(in srgb, var(--ink, #fff) 6%, transparent); }
.disk-foot { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--ink, #fff) 6%, transparent); }
.disk-foot-label { display: inline-flex; align-items: center; gap: 6px; }
.disk-foot .key { font-size: 11.5px; color: var(--muted, #9aa3b5); }
.info-wrap { position: relative; display: inline-flex; align-items: center; }
.info-btn { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; padding: 0; border-radius: 999px; border: 1px solid var(--line-2, rgba(255,255,255,0.2)); background: transparent; color: var(--muted, #9aa3b5); font: 600 10px/1 var(--f-body, system-ui, sans-serif); cursor: pointer; }
.info-btn:hover, .info-btn:focus-visible { color: var(--ink, #eef0f5); border-color: var(--ink, #eef0f5); outline: 2px solid var(--chart-disk, var(--info, #22d3ee)); outline-offset: 1px; }
.info-tip { display: none; position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 10; width: max-content; max-width: 260px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line, rgba(255,255,255,0.12)); background: var(--surface-deep, #11141b); color: var(--ink, #eef0f5); font: 400 11.5px/1.4 var(--f-body, system-ui, sans-serif); text-transform: none; letter-spacing: normal; box-shadow: var(--shadow-card, 0 10px 28px -14px rgba(0,0,0,0.5)); }
.info-wrap:hover .info-tip, .info-wrap:focus-within .info-tip, .info-wrap.open .info-tip { display: block; }
.note { margin: 16px 0 0; padding: 12px 14px; border: 1px dashed var(--line-2, rgba(255,255,255,0.16)); border-radius: 12px; background: var(--surface-deep, #11141b); font-size: 12px; } .note p { margin: 4px 0 0; }
.table-wrap { overflow-x: auto; border: 1px solid var(--line, rgba(255,255,255,0.08)); border-radius: 14px; background: var(--surface, #161920); }
table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--line, rgba(255,255,255,0.08)); vertical-align: top; }
tbody tr:last-child td { border-bottom: 0; }
th { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint, #70798d); white-space: nowrap; }
td.mono { font-size: 11.5px; word-break: normal; overflow-wrap: anywhere; white-space: nowrap; }
@media (max-width: 960px) { .disks-grid { grid-template-columns: 1fr; } .disk-metrics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .disk-card { padding: 16px; } .disk-head { flex-direction: column; } .status { max-width: 100%; } }
`;

// mount binds the state machine to a browser frame. It is the only place that
// touches window and document.
export function mount(win, doc) {
  let target = "*"; // the dashboard's origin, known from its first message
  const app = createApp({ post: (m) => win.parent.postMessage(m, target) });
  let lastHeight = -1;

  try {
    const sheet = new win.CSSStyleSheet();
    sheet.replaceSync(STYLE);
    doc.adoptedStyleSheets = [sheet];
  } catch {
    // No constructable stylesheets: the tab is plain but readable.
  }

  // report tells the dashboard how tall the tab is, when that changed.
  const report = () => {
    const height = Math.ceil(doc.documentElement.scrollHeight);
    if (height !== lastHeight) {
      lastHeight = height;
      win.parent.postMessage({ regulus: PROTOCOL, type: "resize", height }, target);
    }
  };

  const draw = () => {
    const st = app.state;
    doc.documentElement.lang = st.locale;
    for (const [name, value] of Object.entries(st.theme)) doc.documentElement.style.setProperty(name, value);
    doc.body.replaceChildren(toDom(doc, view(st)));
    report();
  };

  doc.body.addEventListener("click", (event) => {
    const btn = event.target && event.target.closest ? event.target.closest(".info-btn") : null;
    for (const el of doc.body.querySelectorAll(".info-wrap.open")) {
      if (!btn || el !== btn.parentElement) el.classList.remove("open");
    }
    if (btn && btn.parentElement) btn.parentElement.classList.toggle("open");
  });
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const el of doc.body.querySelectorAll(".info-wrap.open")) el.classList.remove("open");
  });

  win.addEventListener("message", (event) => {
    if (event.source !== win.parent) return; // only the dashboard
    if (event.origin && event.origin !== "null") target = event.origin;
    if (app.receive(event.data)) draw();
  });
  if (typeof win.ResizeObserver === "function") new win.ResizeObserver(report).observe(doc.body);

  draw();
  app.start();
  return app;
}

if (typeof window !== "undefined" && typeof document !== "undefined" && window.parent !== window) {
  mount(window, document);
}
