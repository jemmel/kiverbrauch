// Key images as SVG, 144 x 144. The Stream Deck app scales them down.
// The app draws SVG with Qt, so only simple shapes: rect, circle, line,
// path with arcs, text with text-anchor, linear gradients. No CSS, no
// filters, no dominant-baseline (y is always the baseline).
const fs = require("fs");
const path = require("path");
const { t } = require("./i18n");

const FONT = "Segoe UI, Arial, sans-serif";
const GRAY = "#9a9a9a";
const TRACK = "#2e2e2e";
const GREEN = "#3fb950";
const YELLOW = "#d29922";
const RED = "#f85149";

// color: accent strip of the usage key; background: background of the logo key
const PROVIDERS = {
  claude: { name: "Claude", color: "#D97757", background: "#1F1E1D" },
  chatgpt: { name: "ChatGPT", color: "#10A37F", background: "#000000" },
  grok: { name: "Grok", color: "#E8E8E8", background: "#000000" },
  agy: { name: "agy", color: "#4285F4", background: "#202124" },
};

const z = (n) => Math.round(n * 10) / 10;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const svg = (body, background = "#111111") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
  `<rect width="144" height="144" fill="${background}"/>${body}</svg>`;
const text = (x, y, size, color, body, { anchor = "start", bold = false } = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}"` +
  `${bold ? ' font-weight="bold"' : ""} fill="${color}" text-anchor="${anchor}">${esc(body)}</text>`;

// Logos from @lobehub/icons-static-svg 1.107.0 (MIT, Copyright (c) 2023 LobeHub).
// The marks belong to their owners and only identify the provider here.
// A different mark: logos/<provider>.svg or .png. The colored Antigravity
// version needs masks and blurs that Qt does not draw, so the same shape
// sits under a gradient in the Google colors.

const MARKS = {
  claude: { path: "M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z", color: "#D97757", rule: "nonzero" },
  chatgpt: { path: "M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z", color: "#FFFFFF", rule: "evenodd" },
  grok: { path: "M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815", color: "#FFFFFF", rule: "evenodd" },
  agy: { path: "M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z", color: "url(#agy)", rule: "nonzero" },
};

function mark(id) {
  const m = MARKS[id] || MARKS.claude;
  const inset = 22;
  const s = z((144 - 2 * inset) / 24);
  // objectBoundingBox, so the gradient sticks to the shape and not to the
  // key's coordinate system. Qt otherwise treats userSpaceOnUse differently.
  const gradient = id === "agy"
    ? '<defs><linearGradient id="agy" x1="0" y1="1" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#4285F4"/><stop offset="0.35" stop-color="#34A853"/>' +
      '<stop offset="0.65" stop-color="#FBBC05"/><stop offset="1" stop-color="#EA4335"/></linearGradient></defs>'
    : "";
  return '<g transform="translate(' + inset + ',' + inset + ') scale(' + s + ')">' + gradient +
    '<path d="' + m.path + '" fill="' + m.color + '" fill-rule="' + m.rule + '"/></g>';
}

const MIME = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

// Custom logo from logos/<provider>.<ext>, otherwise null
function customLogo(id) {
  const dir = path.join(__dirname, "..", "logos");
  for (const ext of Object.keys(MIME)) {
    const file = path.join(dir, id + ext);
    try { return `data:${MIME[ext]};base64,${fs.readFileSync(file).toString("base64")}`; } catch { /* next extension */ }
  }
  return null;
}

function logo(id) {
  const a = PROVIDERS[id] || PROVIDERS.claude;
  return customLogo(id) || svg(mark(id in MARKS ? id : "claude"), a.background);
}

// --- Usage

const level = (fraction) => (fraction >= 0.8 ? RED : fraction >= 0.5 ? YELLOW : GREEN);
const percent = (fraction) => `${Math.round(fraction * 100)}%`;
const pad2 = (n) => String(n).padStart(2, "0");

// "15:19" today, "Wed 10:59" within the next week, otherwise the localized date.
function timestamp(d, now = new Date()) {
  const clock = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return clock;
  if (d - now < 6.5 * 86400e3) {
    const days = t("weekday");
    const name = Array.isArray(days) ? days[d.getDay()] : "";
    return `${name} ${clock}`;
  }
  return t("date", { day: d.getDate(), month: d.getMonth() + 1 });
}

function ring(cx, cy, r, fraction, color, width) {
  const track = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${TRACK}" stroke-width="${width}"/>`;
  if (fraction <= 0.005) return track;
  if (fraction >= 0.999) return track + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
  const w = (fraction * 360 - 90) * (Math.PI / 180);
  const arc = `M${cx} ${cy - r} A${r} ${r} 0 ${fraction > 0.5 ? 1 : 0} 1 ${z(cx + Math.cos(w) * r)} ${z(cy + Math.sin(w) * r)}`;
  return track + `<path d="${arc}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
}

function bar(x, y, width, height, fraction, color) {
  const track = `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="${TRACK}"/>`;
  if (fraction <= 0.005) return track;
  const w = Math.max(height, width * Math.min(fraction, 1));
  return track + `<rect x="${x}" y="${y}" width="${z(w)}" height="${height}" rx="${height / 2}" fill="${color}"/>`;
}

// view: { windows: [{ title, fraction, reset }], footer, stale } or { message: [line, line] }
// (Loading: message ["…"]). stale means the last query failed and the numbers are old.
function usage(id, view) {
  const a = PROVIDERS[id] || PROVIDERS.claude;
  let body = `<rect width="144" height="6" fill="${a.color}"/>`;
  if (view.message) {
    const [first, second] = view.message;
    body += second === undefined
      ? text(72, 88, first.length > 2 ? 22 : 52, "#ffffff", first, { anchor: "middle", bold: true })
      : text(72, 66, 22, "#ffffff", first, { anchor: "middle", bold: true }) + text(72, 94, 22, "#ffffff", second, { anchor: "middle", bold: true });
    return svg(body);
  }
  const value = view.stale ? GRAY : "#ffffff";
  const f = view.windows;
  if (f.length === 1) {
    body += text(72, 34, 22, GRAY, f[0].title, { anchor: "middle" });
    body += ring(72, 80, 34, f[0].fraction, level(f[0].fraction), 11);
    body += text(72, 90, 28, value, percent(f[0].fraction), { anchor: "middle", bold: true });
  } else {
    // Two rows: title on the left, percent on the right, bar underneath.
    // Next to a short title, "100%" only fits a little smaller.
    f.slice(0, 2).forEach((x, i) => {
      const top = 10 + i * 54;
      const p = percent(x.fraction);
      body += text(10, top + 24, 18, GRAY, x.title);
      body += text(134, top + 26, p.length > 3 ? 25 : 30, value, p, { anchor: "end", bold: true });
      body += bar(10, top + 34, 124, 10, x.fraction, level(x.fraction));
    });
  }
  if (view.footer) body += text(72, 137, 19, GRAY, view.footer, { anchor: "middle" });
  return svg(body);
}

module.exports = { PROVIDERS, logo, usage, timestamp };
