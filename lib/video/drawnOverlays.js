const fs = require("fs");
const { resolveAssFont } = require("../render");

function hexToAss(hex, alpha = "00") {
  const raw = String(hex || "#FFFFFF").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return `&H${alpha}FFFFFF`;
  return `&H${alpha}${raw.slice(4, 6)}${raw.slice(2, 4)}${raw.slice(0, 2)}`.toUpperCase();
}

function toAssTime(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const cs = Math.floor((total - Math.floor(total)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

/**
 * Рисованный слой как в образце: тонкий светло-голубой штрих.
 * В ASS заливка прозрачная — видна только обводка (иначе bezier становится пятном).
 */
function assHeader(font) {
  const stroke = hexToAss("#9AD4FF");
  const outline = hexToAss("#9AD4FF");
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    // Primary прозрачный (заливка), Outline — цвет штриха
    `Style: Ink,${font},28,&HFFFFFF,${stroke},${outline},&H00000000,0,0,0,0,100,100,0,0,1,2,0,5,40,40,40,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ];
}

function pushStroke(lines, t0, t1, drawPath, { fadeIn = 90, fadeOut = 110, width = 2.2, glowWidth = 5.5 } = {}) {
  const origin = "{\\an7\\pos(0,0)}";
  // Мягкое свечение (толще, полупрозрачная обводка)
  lines.push(
    `Dialogue: 3,${t0},${t1},Ink,,0,0,0,,${origin}{\\fad(${fadeIn},${fadeOut})\\p1\\bord${glowWidth}\\shad0\\1a&HFF&\\3a&H90&\\3c&HFFD49A&}${drawPath}{\\p0}`
  );
  // Тонкий основной штрих
  lines.push(
    `Dialogue: 4,${t0},${t1},Ink,,0,0,0,,${origin}{\\fad(${fadeIn},${fadeOut})\\p1\\bord${width}\\shad0\\1a&HFF&\\3a&H00&\\3c&HFFD49A&}${drawPath}{\\p0}`
  );
}

function writeDrawnOverlayAss(events, assPath) {
  const font = resolveAssFont();
  const lines = assHeader(font);
  const list = (events || []).filter((e) => e && e.kind);

  list.forEach((ev) => {
    const t0 = toAssTime(ev.startSec);
    const t1 = toAssTime(Math.max((ev.startSec || 0) + 0.25, ev.endSec || 0));
    const x = Math.round(Number(ev.x) || 120);
    const y = Math.round(Number(ev.y) || 980);

    if (ev.kind === "record_dot") {
      const ring = `m ${x} ${y} b ${x + 16} ${y} ${x + 16} ${y + 32} ${x} ${y + 32} b ${x - 16} ${y + 32} ${x - 16} ${y} ${x} ${y}`;
      const dot = `m ${x} ${y + 12} l ${x + 0.1} ${y + 12}`;
      pushStroke(lines, t0, t1, ring, { width: 1.8, glowWidth: 4.5 });
      pushStroke(lines, t0, t1, dot, { width: 3.2, glowWidth: 5, fadeIn: 120 });
      return;
    }

    if (ev.kind === "arrow_to" || ev.kind === "path") {
      const x2 = Math.round(Number(ev.x2) != null ? ev.x2 : x + 180);
      const y2 = Math.round(Number(ev.y2) != null ? ev.y2 : y + 50);
      const dx = x2 - x;
      const dy = y2 - y;
      // Волнистая линия из ломаных сегментов — стабильнее bezier-заливки
      const pts = [];
      const steps = 10;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const wave = Math.sin(t * Math.PI * 2.2) * 22 * (1 - Math.abs(t - 0.5) * 0.4);
        const px = Math.round(x + dx * t);
        const py = Math.round(y + dy * t - wave);
        pts.push([px, py]);
      }
      let drawPath = `m ${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length; i += 1) {
        drawPath += ` l ${pts[i][0]} ${pts[i][1]}`;
      }
      // Маленький наконечник двумя штрихами
      const hx = pts[pts.length - 1][0];
      const hy = pts[pts.length - 1][1];
      const head = `m ${hx - 12} ${hy - 8} l ${hx} ${hy} l ${hx - 12} ${hy + 8}`;
      pushStroke(lines, t0, t1, drawPath, { width: 2.0, glowWidth: 5.5, fadeIn: 70, fadeOut: 120 });
      pushStroke(lines, t0, t1, head, { width: 1.8, glowWidth: 4.5, fadeIn: 100, fadeOut: 120 });
      return;
    }

    if (ev.kind === "check" || ev.kind === "clock") {
      const r = 20;
      const ring = `m ${x} ${y} b ${x + r} ${y} ${x + r} ${y + r * 2} ${x} ${y + r * 2} b ${x - r} ${y + r * 2} ${x - r} ${y} ${x} ${y}`;
      const hand1 = `m ${x} ${y + r} l ${x + 1} ${y + 7}`;
      const hand2 = `m ${x} ${y + r} l ${x + 11} ${y + r - 1}`;
      pushStroke(lines, t0, t1, ring, { width: 1.8, glowWidth: 4.8 });
      pushStroke(lines, t0, t1, hand1, { width: 1.7, glowWidth: 3.5, fadeIn: 100 });
      pushStroke(lines, t0, t1, hand2, { width: 1.7, glowWidth: 3.5, fadeIn: 100 });
      return;
    }

    if (ev.kind === "pointer") {
      const tip = `m ${x} ${y} l ${x + 20} ${y + 26} l ${x + 11} ${y + 24} l ${x + 16} ${y + 42}`;
      pushStroke(lines, t0, t1, tip, { width: 1.8, glowWidth: 4.5 });
    }
  });

  fs.writeFileSync(assPath, `${lines.join("\n")}\n`, "utf8");
  return { assPath, count: list.length };
}

module.exports = {
  writeDrawnOverlayAss,
  toAssTime
};
