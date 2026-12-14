// Language of the Stream Deck app, from the -info startup argument (application.language).
// Without that argument, for example when running bin/sources.js directly, the system language is used.
// Strings live in the language files next to the manifest, under "Localization".
// A missing string falls back to English. The codes are the ones Stream Deck knows.
const fs = require("fs");
const path = require("path");

const SUPPORTED = new Set(["de", "en", "es", "fr", "ja", "ko", "zh_CN", "zh_TW"]);
const ROOT = path.join(__dirname, "..");

function normalize(code) {
  if (!code) return null;
  const s = String(code).replace(/-/g, "_");
  if (SUPPORTED.has(s)) return s;
  const n = s.toLowerCase();
  if (n.startsWith("zh_tw") || n.startsWith("zh_hk") || n.startsWith("zh_mo") || n.startsWith("zh_hant")) return "zh_TW";
  if (n.startsWith("zh")) return "zh_CN";
  const short = n.slice(0, 2);
  return SUPPORTED.has(short) ? short : null;
}

function detectLanguage() {
  const i = process.argv.indexOf("-info");
  if (i >= 0 && process.argv[i + 1]) {
    try {
      const fromApp = normalize(JSON.parse(process.argv[i + 1]).application.language);
      if (fromApp) return fromApp;
    } catch { /* not JSON, use the system language */ }
  }
  try { return normalize(Intl.DateTimeFormat().resolvedOptions().locale) || "en"; }
  catch { return "en"; }
}

function readLocale(code) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, `${code}.json`), "utf8"));
    return j.Localization && typeof j.Localization === "object" ? j.Localization : {};
  } catch { return {}; }
}

const language = detectLanguage();
const en = readLocale("en");
const active = language === "en" ? en : { ...en, ...readLocale(language) };

function fill(s, vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (whole, name) => (vars[name] == null ? whole : String(vars[name])));
}

// String for a key. Placeholders are {name}. An array (weekdays) is returned as-is.
function t(key, vars) {
  const raw = active[key];
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return key;
  return fill(raw, vars);
}

// Two short lines for the key, separated by a newline in the string.
function lines(key, vars) {
  return t(key, vars).split("\n");
}

// Property inspector strings only. The inspector cannot read the language files itself.
function piStrings() {
  const out = {};
  for (const [key, value] of Object.entries(active)) if (key.startsWith("pi.") && typeof value === "string") out[key] = value;
  return out;
}

module.exports = { language, t, lines, piStrings };
