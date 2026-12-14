// Usage limits for Claude, ChatGPT, Grok, and agy (Antigravity CLI).
// Each one is read with the sign-in that tool already has. This plugin
// stores no credentials and does not refresh tokens.
//
// Every query returns { windows: [{ group, kind, title, fraction, reset }], plan }
//   kind: "5h" | "week" | "month" | "day" | "period", fraction: 0..1 used,
//   reset: Date or null, group: only for agy ("gemini" | "3p")
// Errors carry lines (two short lines for the key) and message (for the property inspector).
//
// Also runnable on its own: node bin/sources.js claude|chatgpt|grok|agy
const { execFile, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { t, lines } = require("./i18n");

const HOME = os.homedir();
const LOCAL = process.env.LOCALAPPDATA || path.join(HOME, "AppData", "Local");
const TEMP = path.join(os.tmpdir(), "kiverbrauch");

// interval: how often to query while a usage key for that provider is visible
const PROVIDERS = {
  claude: { interval: 2 * 60e3, query: claude },
  chatgpt: { interval: 5 * 60e3, query: chatgpt },
  grok: { interval: 5 * 60e3, query: grok },
  agy: { interval: 5 * 60e3, query: agy },
};

function fail(lines, message, extra) {
  return Object.assign(new Error(message), { lines }, extra);
}

// A known install path, otherwise the name on PATH
function program(name, ...candidates) {
  return candidates.find((p) => fs.existsSync(p)) || name;
}

function run(file, args, options) {
  return new Promise((resolve, reject) =>
    execFile(file, args, { windowsHide: true, maxBuffer: 8 << 20, ...options }, (err, stdout, stderr) => {
      if (err && err.code === "ENOENT") reject(fail(lines("short.notInstalled"), t("error.notFound", { file })));
      else if (err && !stdout) reject(fail(lines("short.error"), `${path.basename(file)}: ${String(stderr || err.message).trim().slice(0, 300)}`));
      else resolve(String(stdout));
    }));
}

const parseDate = (s) => {
  const d = s ? new Date(s) : null;
  return d && !isNaN(d) && d.getFullYear() > 2000 ? d : null;
};

// --- Claude: the same query as /usage in Claude Code, using its sign-in
// from ~/.claude/.credentials.json. The token expires after a few hours.
// Only Claude Code itself refreshes it (the refresh token rotates, so a
// second refresher would sign Claude Code out).

const CLAUDE_CREDENTIALS = path.join(HOME, ".claude", ".credentials.json");

function claudeCredentials() {
  try { return JSON.parse(fs.readFileSync(CLAUDE_CREDENTIALS, "utf8")).claudeAiOauth || null; } catch { return null; }
}

// "default_claude_max_20x" -> "Max 20x"
function claudePlan(k) {
  const type = k.subscriptionType ? k.subscriptionType[0].toUpperCase() + k.subscriptionType.slice(1) : "";
  const factor = /_(\d+x)$/.exec(k.rateLimitTier || "");
  return [type, factor && factor[1]].filter(Boolean).join(" ");
}

async function claude() {
  let k = claudeCredentials();
  if (!k || !k.accessToken) throw fail(lines("short.notSignedIn"), t("claude.notSignedIn", { path: CLAUDE_CREDENTIALS }));
  if (k.expiresAt && k.expiresAt < Date.now() + 60e3) {
    // Claude Code refreshes an expired token on the next call that needs it
    await run(program("claude", path.join(HOME, ".local", "bin", "claude.exe")), ["auth", "status"], { timeout: 30000 }).catch(() => {});
    k = claudeCredentials() || k;
    if (k.expiresAt < Date.now()) throw fail(lines("short.loginExpired"), t("claude.tokenExpired"));
  }
  const r = await fetch("https://api.anthropic.com/api/oauth/usage", {
    headers: { Authorization: `Bearer ${k.accessToken}`, "anthropic-beta": "oauth-2025-04-20" },
    signal: AbortSignal.timeout(20000),
  }).catch((e) => { throw fail(lines("short.offline"), t("claude.offline", { text: e.message })); });
  if (r.status === 401) throw fail(lines("short.loginExpired"), t("claude.tokenRejected"));
  if (!r.ok) throw fail(lines("short.errorStatus", { status: r.status }), t("claude.http", { status: r.status }));
  const j = await r.json();
  const windows = [];
  if (j.five_hour) windows.push({ kind: "5h", title: t("title.5h"), fraction: j.five_hour.utilization / 100, reset: parseDate(j.five_hour.resets_at) });
  if (j.seven_day) windows.push({ kind: "week", title: t("title.week"), fraction: j.seven_day.utilization / 100, reset: parseDate(j.seven_day.resets_at) });
  if (!windows.length) throw fail(lines("short.noData"), t("claude.noLimits"));
  return { windows, plan: claudePlan(k) };
}

// --- ChatGPT: the Codex CLI as an app server (JSON-RPC over stdin/stdout).
// account/rateLimits/read is the same report as /status in a ChatGPT subscription
// (5 hours and week). The token stays in the CLI.

function codexProgram() {
  const pkg = process.arch === "arm64" ? "codex-win32-arm64" : "codex-win32-x64";
  const triple = process.arch === "arm64" ? "aarch64-pc-windows-msvc" : "x86_64-pc-windows-msvc";
  const rel = path.join("node_modules", "@openai", pkg, "vendor", triple, "bin", "codex.exe");
  const candidates = [];
  for (const d of (process.env.PATH || "").split(";")) {
    if (!d) continue;
    candidates.push(path.join(d, "codex.exe"), path.join(d, "node_modules", "@openai", "codex", rel));
  }
  if (process.env.APPDATA) candidates.push(path.join(process.env.APPDATA, "npm", "node_modules", "@openai", "codex", rel));
  return program("codex", ...candidates);
}

function codexRpcError(message) {
  const m = String(message || "unknown error").trim();
  if (/unauthorized|not logged|log in|login|401/i.test(m)) {
    return fail(lines("short.notSignedIn"), t("chatgpt.notSignedIn"));
  }
  return fail(lines("short.error"), t("chatgpt.error", { text: m.slice(0, 300) }));
}

// Same exchange as acp(), but the Codex CLI protocol:
// no jsonrpc field, and an "initialized" notification after initialize.
function codexRpc(file) {
  return new Promise((resolve, reject) => {
    let p;
    try { p = spawn(file, ["app-server"], { windowsHide: true, cwd: TEMP }); } catch (e) { return reject(e); }
    let rest = "", done = false;
    const finish = (err, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { p.stdin.end(); } catch { /* already closed */ }
      setTimeout(() => { try { p.kill(); } catch { /* already exited */ } }, 2000);
      err ? reject(err) : resolve(value);
    };
    const timer = setTimeout(() => finish(fail(lines("short.timedOut"), t("chatgpt.timedOut"))), 45000);
    const send = (obj) => p.stdin.write(JSON.stringify(obj) + "\n");
    p.on("error", (e) => finish(e.code === "ENOENT" ? fail(lines("short.notInstalled"), t("error.notFound", { file })) : e));
    p.stdin.on("error", () => {});
    p.stderr.on("data", () => {}); // otherwise the process blocks once the buffer fills
    p.on("exit", (code) => finish(fail(lines("short.error"), t("chatgpt.exited", { code }))));
    p.stdout.on("data", (d) => {
      rest += d;
      let i;
      while ((i = rest.indexOf("\n")) >= 0) {
        let m;
        try { m = JSON.parse(rest.slice(0, i)); } catch { m = null; }
        rest = rest.slice(i + 1);
        if (!m || m.id == null) continue;
        if (m.error) return finish(codexRpcError(m.error.message));
        if (m.id === 1) {
          send({ method: "initialized" });
          send({ method: "account/rateLimits/read", id: 2 });
        } else if (m.id === 2) finish(null, m.result);
      }
    });
    send({
      method: "initialize",
      id: 1,
      params: { clientInfo: { name: "kiverbrauch", title: "AI usage", version: "1.0.0" } },
    });
  });
}

// 300 minutes is the 5-hour window, 10080 is the week. A plan without a 5-hour
// window (currently Pro) returns only the longer one.
function chatgptWindow(w) {
  if (!w || typeof w.usedPercent !== "number") return null;
  const min = Number(w.windowDurationMins);
  let kind = "period";
  if (min > 0 && min <= 360) kind = "5h";
  else if (min <= 60 * 36) kind = "day";
  else if (min <= 60 * 24 * 10) kind = "week";
  else if (min <= 60 * 24 * 40) kind = "month";
  return {
    kind,
    title: t("title." + kind),
    fraction: Math.min(1, Math.max(0, w.usedPercent / 100)),
    reset: typeof w.resetsAt === "number" ? parseDate(new Date(w.resetsAt * 1000)) : null,
  };
}

function chatgptPlan(type) {
  const name = {
    plus: "Plus", pro: "Pro", prolite: "Pro Lite", team: "Team", free: "Free",
    go: "Go", business: "Business", enterprise: "Enterprise", edu: "Edu",
  }[String(type || "").toLowerCase()];
  if (name) return name;
  if (!type) return "";
  const s = String(type);
  return s.slice(0, 1).toUpperCase() + s.slice(1);
}

async function chatgpt() {
  fs.mkdirSync(TEMP, { recursive: true });
  const r = await codexRpc(codexProgram());
  const limits = (r && r.rateLimits) || {};
  const windows = [chatgptWindow(limits.primary), chatgptWindow(limits.secondary)].filter(Boolean);
  if (!windows.length) throw fail(lines("short.noData"), t("chatgpt.noLimits"));
  return { windows, plan: chatgptPlan(limits.planType) };
}

// --- Grok: start the Grok CLI as an ACP server (JSON-RPC over stdin/stdout)
// and call its _x.ai/billing extension. That is what /usage reads in the TUI.
// "grok usage" on the command line only works with Grok's background service.

function acp(file, method) {
  return new Promise((resolve, reject) => {
    let p;
    try { p = spawn(file, ["agent", "stdio"], { windowsHide: true, cwd: TEMP }); } catch (e) { return reject(e); }
    let rest = "", done = false;
    const finish = (err, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      p.stdin.end();
      setTimeout(() => p.kill(), 2000);
      err ? reject(err) : resolve(value);
    };
    const timer = setTimeout(() => finish(fail(lines("short.timedOut"), t("grok.timedOut"))), 30000);
    const send = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    p.on("error", (e) => finish(e.code === "ENOENT" ? fail(lines("short.notInstalled"), t("error.notFound", { file })) : e));
    p.stdin.on("error", () => {}); // process already exited; "exit" reports it
    p.on("exit", (code) => finish(fail(lines("short.error"), t("grok.exited", { code }))));
    p.stdout.on("data", (d) => {
      rest += d;
      let i;
      while ((i = rest.indexOf("\n")) >= 0) {
        let m;
        try { m = JSON.parse(rest.slice(0, i)); } catch { m = null; }
        rest = rest.slice(i + 1);
        if (!m || m.id == null) continue;
        if (m.error) return finish(fail(lines("short.error"), t("grok.error", { step: m.id === 1 ? "initialize" : method, text: m.error.message })));
        if (m.id === 1) send(2, method, {});
        else if (m.id === 2) finish(null, m.result);
      }
    });
    send(1, "initialize", { protocolVersion: 1, clientCapabilities: {} });
  });
}

const PERIOD = { WEEKLY: "week", MONTHLY: "month", DAILY: "day" };

// creditUsagePercent is missing at the start of a period, while nothing has
// been used yet. That is 0%, not an error: otherwise the key would keep the
// previous period and show it as stale.
function readGrok(r) {
  const c = (r && r.config) || {};
  const p = c.currentPeriod || {};
  const end = p.end || c.billingPeriodEnd;
  if (typeof c.creditUsagePercent !== "number" && !end) {
    throw fail(lines("short.noData"), t("grok.noUsage", { text: JSON.stringify(r).slice(0, 200) }));
  }
  const kind = PERIOD[String(p.type || "").replace("USAGE_PERIOD_TYPE_", "")] || "period";
  const fraction = typeof c.creditUsagePercent === "number" ? c.creditUsagePercent / 100 : 0;
  return { windows: [{ kind, title: t("title." + kind), fraction, reset: parseDate(end) }], plan: (r && r.subscription_tier) || "" };
}

async function grok() {
  fs.mkdirSync(TEMP, { recursive: true });
  return readGrok(await acp(program("grok", path.join(HOME, ".grok", "bin", "grok.exe")), "_x.ai/billing"));
}

// agy itself starts "agy --bg-updater" every 15 minutes. agy spawns that
// process, not this plugin, so windowsHide does not apply: on Windows a
// console window flashes. The check only looks at the age of
// last_check.timestamp and is skipped while the file is recent. A manual
// "agy update" still works. While an agy key is visible, each query pushes
// the automatic check further out.
function deferAgyUpdater() {
  if (process.platform !== "win32") return;
  const file = path.join(HOME, ".gemini", "antigravity-cli", "last_check.timestamp");
  try {
    if (!fs.existsSync(path.dirname(file))) return;
    const now = new Date();
    fs.closeSync(fs.openSync(file, "a"));
    fs.utimesSync(file, now, now);
  } catch { /* without the file agy tries the update, and the window can flash */ }
}

// --- agy: "agy -p /quota" is answered by the CLI itself, without a model.
// Each run would otherwise create its own log file, so --log-file points at
// one fixed file. Guard: if a model answer comes back (a future version no
// longer knows /quota in print mode), stop querying. Otherwise every query
// would spend quota.

async function agy() {
  deferAgyUpdater();
  fs.mkdirSync(TEMP, { recursive: true });
  const log = path.join(TEMP, "agy.log");
  try { fs.unlinkSync(log); } catch { /* not there yet */ }
  const output = await run(program("agy", path.join(LOCAL, "agy", "bin", "agy.exe")),
    ["-p", "/quota", "--output-format", "json", "--print-timeout", "60s", "--log-file", log],
    { cwd: TEMP, timeout: 90000 });
  let j;
  try { j = JSON.parse(output.slice(output.indexOf("{"), output.lastIndexOf("}") + 1)); } catch {
    throw fail(lines("short.error"), t("agy.output", { text: output.trim().slice(0, 200) }));
  }
  if (j.num_turns > 0 || j.conversation_id || (j.usage && j.usage.total_tokens > 0)) {
    throw fail(lines("short.stopped"), t("agy.stopped"), { lock: true });
  }
  const groups = j.command && j.command.data && j.command.data.groups;
  if (!Array.isArray(groups)) throw fail(lines("short.noData"), t("agy.reply", { text: String(j.response || j.status || t("agy.unknown")).trim().slice(0, 200) }));
  const windows = [];
  for (const g of groups) {
    for (const b of g.buckets || []) {
      if (typeof b.remaining_fraction !== "number") continue;
      const kind = b.window === "5h" ? "5h" : "week";
      windows.push({
        group: String(b.id || "").split("-")[0] || g.name,
        kind,
        title: t("title." + kind),
        fraction: Math.max(0, 1 - b.remaining_fraction),
        reset: parseDate(b.reset_time),
      });
    }
  }
  if (!windows.length) throw fail(lines("short.noData"), t("agy.noQuota"));
  return { windows, plan: "" };
}

module.exports = { PROVIDERS };

if (require.main === module) {
  const id = process.argv[2];
  if (!PROVIDERS[id]) { console.error("Usage: node sources.js claude|chatgpt|grok|agy"); process.exit(2); }
  const started = Date.now();
  PROVIDERS[id].query().then(
    (data) => console.log(JSON.stringify({ ms: Date.now() - started, ...data }, null, 1)),
    (e) => { console.error(`${e.lines ? e.lines.join(" ") + ": " : ""}${e.message}`); process.exit(1); });
}
