// Stream Deck plugin "AI usage": two actions, both with a provider choice
// (Claude, ChatGPT, Grok, agy) in the property inspector (pi/index.html).
//   Logo:  shows the provider's mark
//   Usage: shows how much of the limit is used (5 hours and/or week)
// Pressing either key refreshes that provider immediately.
//
// A provider is queried only while one of its usage keys is visible, on the
// interval from sources.js (Claude 2 min, ChatGPT, Grok, and agy 5 min).
// All keys of one provider share one query. Keys are redrawn every 30 s
// because the reset time depends on the clock.
const WebSocket = require("ws");
const sources = require("./sources");
const images = require("./images");
const { t, lines, piStrings, language } = require("./i18n");

const LOGO = "de.janemmel.kiverbrauch.logo";
const USAGE = "de.janemmel.kiverbrauch.usage";
const TICK_MS = 30000;

const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
const ws = new WebSocket(`ws://127.0.0.1:${arg("-port")}`);
const keys = new Map(); // context -> { action, settings, rendered }
const state = {};       // provider -> { data, error, at, pending, locked }
let inspectorKey = null;
let timer = null;

const send = (obj) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(obj));

function settingsOf(s = {}) {
  return {
    provider: s.provider in sources.PROVIDERS ? s.provider : "claude",
    window: ["both", "5h", "week"].includes(s.window) ? s.window : "both",
    group: s.group === "3p" ? "3p" : "gemini",
  };
}

// What the usage key shows. See images.usage.
function viewOf(e) {
  const st = state[e.provider] || {};
  if (!st.data) {
    if (st.error) return { message: st.error.lines || lines("short.error") };
    return { message: ["…"] };
  }
  const now = Date.now();
  let windows = st.data.windows.filter((f) => !f.group || f.group === e.group);
  const chosen = windows.filter((f) => e.window === "both" || (e.window === "5h") === (f.kind === "5h"));
  if (chosen.length) windows = chosen; // Grok has no 5-hour window, so the week is shown
  // 5 hours first. A window whose reset has passed stays at 0 until the next query.
  windows = windows
    .map((f) => (f.reset && f.reset.getTime() <= now ? { ...f, fraction: 0, reset: null } : f))
    .sort((a, b) => (a.kind === "5h" ? 0 : 1) - (b.kind === "5h" ? 0 : 1))
    .slice(0, 2);
  // Footer: reset time of the window closest to its limit
  const tightest = windows.filter((f) => f.reset).sort((a, b) => b.fraction - a.fraction)[0];
  return {
    windows,
    stale: !!st.error,
    footer: st.error ? t("stale") : tightest ? t("reset", { time: images.timestamp(tightest.reset) }) : "",
  };
}

function draw(c) {
  const k = keys.get(c);
  if (!k) return;
  const e = k.settings;
  const image = k.action === LOGO ? images.logo(e.provider) : images.usage(e.provider, viewOf(e));
  if (image === k.rendered) return;
  k.rendered = image;
  const payload = image.startsWith("data:") ? image : `data:image/svg+xml;base64,${Buffer.from(image).toString("base64")}`;
  send({ event: "setImage", context: c, payload: { image: payload, target: 0 } });
}

function drawAll(provider) {
  for (const [c, k] of keys) {
    if (k.action === USAGE && (!provider || k.settings.provider === provider)) draw(c);
  }
}

// Text for the property inspector: plan, time of the last query, error
function status(provider) {
  const st = state[provider] || {};
  const interval = sources.PROVIDERS[provider].interval / 60e3;
  if (st.pending && !st.at) return t("status.checking");
  const parts = [];
  if (st.data && st.data.plan) parts.push(t("status.plan", { plan: st.data.plan }));
  if (st.at) parts.push(t("status.checked", { time: images.timestamp(new Date(st.at)), interval }));
  if (st.error) parts.push(st.error.message);
  return parts.join(" · ") || t("status.notYet");
}

function sendStatus() {
  const k = inspectorKey && keys.get(inspectorKey);
  if (!k) return;
  send({
    event: "sendToPropertyInspector",
    context: inspectorKey,
    payload: { status: status(k.settings.provider), strings: piStrings(), language },
  });
}

// Query when the last result is older than the interval (or immediately)
function refresh(provider, immediate = false) {
  const st = (state[provider] = state[provider] || {});
  if (st.pending) return st.pending;
  if (st.locked) return Promise.resolve(false);
  if (!immediate && st.at && Date.now() - st.at < sources.PROVIDERS[provider].interval) return Promise.resolve(true);
  st.pending = sources.PROVIDERS[provider].query().then(
    (data) => { st.data = data; st.error = null; return true; },
    (err) => { st.error = err; if (err.lock) st.locked = true; return false; },
  ).then((ok) => {
    st.at = Date.now();
    st.pending = null;
    drawAll(provider);
    sendStatus();
    return ok;
  });
  return st.pending;
}

// Providers that currently have a visible usage key
function needed() {
  const ids = new Set();
  for (const k of keys.values()) if (k.action === USAGE) ids.add(k.settings.provider);
  return ids;
}

function tick() {
  const now = Date.now();
  for (const id of needed()) {
    const st = state[id] || {};
    // A window reset since the last query: ask again right away
    const reset = st.data && st.data.windows.some((f) => f.reset && f.reset.getTime() <= now && f.reset.getTime() > st.at);
    refresh(id, reset);
  }
  drawAll();
}

function update(c) {
  const k = keys.get(c);
  draw(c);
  if (k.action === USAGE) refresh(k.settings.provider);
  if (!timer) timer = setInterval(tick, TICK_MS);
}

ws.on("open", () => send({ event: arg("-registerEvent"), uuid: arg("-pluginUUID") }));
ws.on("message", async (raw) => {
  let msg;
  try { msg = JSON.parse(raw); } catch { return; }
  const c = msg.context;
  switch (msg.event) {
    case "willAppear":
      keys.set(c, { action: msg.action, settings: settingsOf(msg.payload.settings || {}), rendered: null });
      update(c);
      break;
    case "willDisappear":
      keys.delete(c);
      if (!keys.size && timer) { clearInterval(timer); timer = null; }
      break;
    case "didReceiveSettings":
      if (!keys.has(c)) break;
      keys.get(c).settings = settingsOf(msg.payload.settings || {});
      update(c);
      if (c === inspectorKey) sendStatus();
      break;
    case "keyDown": {
      const k = keys.get(c);
      if (!k) break;
      const ok = await refresh(k.settings.provider, true);
      send({ event: ok ? "showOk" : "showAlert", context: c });
      break;
    }
    case "propertyInspectorDidAppear":
      inspectorKey = c;
      sendStatus();
      break;
    case "propertyInspectorDidDisappear":
      if (inspectorKey === c) inspectorKey = null;
      break;
    case "sendToPlugin":
      if (msg.payload && msg.payload.request === "status") { inspectorKey = c; sendStatus(); }
      break;
  }
});
ws.on("close", () => process.exit(0));
