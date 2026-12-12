// Speed Test: hub connection speed (latency, download, upload) and history chart.
// Dependency-free ES module running in the dashboard's sandboxed iframe (protocol v1).

export const PROTOCOL = 1;

export const TEXTS = {
  en: {
    title: "Speed Test",
    intro: "Measures the hub's network connection (download, upload, latency) at regular intervals.",
    waiting: "Waiting for the dashboard…",
    loading: "Loading speed test history…",
    loadError: "Could not load speed test history: {message}",
    forbidden: "You do not have permission to view speed tests.",
    empty: "No speed tests have been recorded yet.",
    run: "Run test now",
    running: "Running…",
    download: "Download",
    upload: "Upload",
    latency: "Latency",
    history: "History",
    "col.when": "When",
    "col.download": "Download",
    "col.upload": "Upload",
    "col.latency": "Latency",
    "col.status": "Status",
    ok: "OK",
  },
  it: {
    title: "Test velocità",
    intro: "Misura la connessione di rete dell'hub (download, upload, latenza) a intervalli regolari.",
    waiting: "In attesa della dashboard…",
    loading: "Caricamento della cronologia…",
    loadError: "Impossibile caricare la cronologia: {message}",
    forbidden: "Non hai il permesso di vedere i test di velocità.",
    empty: "Nessun test di velocità registrato.",
    run: "Esegui test ora",
    running: "In esecuzione…",
    download: "Download",
    upload: "Upload",
    latency: "Latenza",
    history: "Cronologia",
    "col.when": "Quando",
    "col.download": "Download",
    "col.upload": "Upload",
    "col.latency": "Latenza",
    "col.status": "Stato",
    ok: "OK",
  },
};

export function normalizeLocale(locale) {
  return locale === "it" ? "it" : "en";
}

export function t(locale, key, vars = {}) {
  const table = TEXTS[normalizeLocale(locale)];
  const text = table[key] ?? TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}

export function initialState() {
  return { ready: false, locale: "en", theme: {}, history: { kind: "loading", samples: [], message: "" }, running: false };
}

function failure(error) {
  const code = error && typeof error === "object" ? String(error.code ?? "") : "";
  const status = error && typeof error === "object" ? Number(error.status) : NaN;
  const message = error && typeof error === "object" && error.message ? String(error.message) : "?";
  if (status === 403 || code === "forbidden" || code === "plugin_forbidden") return { kind: "forbidden", samples: [], message };
  return { kind: "error", samples: [], message };
}

export function createApp({ post }) {
  let state = initialState();
  let nextId = 1;
  let pending = new Map();

  const request = (op, params, kind) => {
    const id = nextId++;
    pending.set(id, kind);
    post({ regulus: PROTOCOL, type: "request", id, op, params });
  };

  return {
    get state() {
      return state;
    },
    start() {
      post({ regulus: PROTOCOL, type: "ready" });
    },
    runNow() {
      if (state.running) return;
      state = { ...state, running: true };
      request("plugin.run", {}, "run");
    },
    receive(msg) {
      if (!msg || typeof msg !== "object" || msg.regulus !== PROTOCOL) return false;
      switch (msg.type) {
        case "init":
          pending = new Map();
          state = { ready: true, locale: normalizeLocale(msg.locale), theme: msg.theme || {}, history: { kind: "loading", samples: [], message: "" }, running: false };
          request("plugin.history", {}, "history");
          return true;
        case "theme":
          state = { ...state, theme: msg.theme || {} };
          return true;
        case "response": {
          const kind = pending.get(msg.id);
          if (!kind) return false;
          pending.delete(msg.id);
          if (kind === "history") {
            if (msg.ok === true && msg.data && Array.isArray(msg.data.samples)) {
              state = { ...state, history: { kind: "ready", samples: msg.data.samples, message: "" } };
            } else if (msg.ok === true && Array.isArray(msg.data)) {
              state = { ...state, history: { kind: "ready", samples: msg.data, message: "" } };
            } else {
              state = { ...state, history: failure(msg.error || { message: "unexpected answer" }) };
            }
            return true;
          }
          if (kind === "run") {
            state = { ...state, running: false };
            if (msg.ok === true && msg.data) {
              const samples = state.history.kind === "ready" ? [...state.history.samples, msg.data] : [msg.data];
              state = { ...state, history: { kind: "ready", samples, message: "" } };
            }
            return true;
          }
          return false;
        }
        default:
          return false;
      }
    },
  };
}

const h = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false) });

export function sparklinePoints(values, width = 320, height = 64) {
  if (!values.length) return "";
  const max = Math.max(...values, 1);
  if (values.length === 1) return `0,${height / 2} ${width},${height / 2}`;
  return values
    .map((v, i) => {
      const x = ((i / (values.length - 1)) * width).toFixed(1);
      const y = (height - (Math.max(0, v) / max) * (height - 8) - 4).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
}

export function view(state) {
  const L = state.locale;
  if (!state.ready) return h("main", {}, h("p", { class: "muted", role: "status" }, t(L, "waiting")));

  const hist = state.history;
  const body = [];
  if (hist.kind === "loading") body.push(h("p", { class: "muted", role: "status" }, t(L, "loading")));
  else if (hist.kind === "forbidden") body.push(h("p", { role: "alert" }, t(L, "forbidden")));
  else if (hist.kind === "error") body.push(h("p", { role: "alert" }, t(L, "loadError", { message: hist.message })));
  else if (hist.samples.length === 0) body.push(h("p", { class: "muted" }, t(L, "empty")));
  else {
    const latest = hist.samples[hist.samples.length - 1];
    const stat = (label, val) => h("div", { class: "stat-box" }, h("div", { class: "stat-label" }, label), h("div", { class: "stat-val" }, val));
    body.push(
      h(
        "div",
        { class: "metrics-grid" },
        stat(t(L, "download"), `${Number(latest.download_mbps || 0).toFixed(1)} Mbps`),
        stat(t(L, "upload"), `${Number(latest.upload_mbps || 0).toFixed(1)} Mbps`),
        stat(t(L, "latency"), `${Number(latest.latency_ms || 0).toFixed(1)} ms`),
      ),
      h(
        "svg",
        { class: "chart", viewBox: "0 0 320 64", role: "img", "aria-label": t(L, "history") },
        h("polyline", { fill: "none", stroke: "var(--ok, #34d399)", "stroke-width": "2", points: sparklinePoints(hist.samples.map((s) => Number(s.download_mbps || 0))) }),
        h("polyline", { fill: "none", stroke: "var(--info, #22d3ee)", "stroke-width": "2", points: sparklinePoints(hist.samples.map((s) => Number(s.upload_mbps || 0))) }),
      ),
      h(
        "table",
        {},
        h("thead", {}, h("tr", {}, ["when", "download", "upload", "latency", "status"].map((c) => h("th", {}, t(L, `col.${c}`))))),
        h(
          "tbody",
          {},
          hist.samples
            .slice()
            .reverse()
            .slice(0, 50)
            .map((s) =>
              h(
                "tr",
                {},
                h("td", { class: "mono" }, String(s.at || "-")),
                h("td", {}, `${Number(s.download_mbps || 0).toFixed(1)} Mbps`),
                h("td", {}, `${Number(s.upload_mbps || 0).toFixed(1)} Mbps`),
                h("td", {}, `${Number(s.latency_ms || 0).toFixed(1)} ms`),
                h("td", {}, s.error ? String(s.error) : t(L, "ok")),
              ),
            ),
        ),
      ),
    );
  }
  return h(
    "main",
    {},
    h(
      "section",
      { class: "panel" },
      h("div", { class: "head" }, h("div", {}, h("h3", {}, t(L, "title")), h("p", { class: "muted" }, t(L, "intro"))), h("button", { type: "button", class: "btn", "data-action": "run" }, state.running ? t(L, "running") : t(L, "run"))),
      ...body,
    ),
  );
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function html(node) {
  if (typeof node === "string") return escapeHtml(node);
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${escapeHtml(String(v))}"`)
    .join("");
  return `<${node.tag}${attrs}>${node.kids.map(html).join("")}</${node.tag}>`;
}
