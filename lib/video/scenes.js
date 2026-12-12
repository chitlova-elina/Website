/**
 * Анимированные иллюстрации поверх говорящей головы (ASS vector drawings).
 * Ферма: амбар → ворота → корова. Процесс: заявка → календарь → галочка.
 */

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

function findWord(words, pattern) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  return (words || []).find((w) => re.test(String(w.text || "").replace(/[.,!?…]/g, "")));
}

function findPhraseSpan(words, startRe, endRe) {
  const start = findWord(words, startRe);
  const end = findWord(words, endRe) || start;
  if (!start) return null;
  return { startMs: start.startMs, endMs: Math.max(start.endMs, end?.endMs || start.endMs), start, end };
}

/** Тайминги фермерской сцены по словам расшифровки. */
function resolveFarmSceneTiming(words, durationMs) {
  const farm = findWord(words, /ферм/i);
  const got = findWord(words, /получил/i);
  const cows = findWord(words, /коров/i);
  const show = findWord(words, /покаж|хочу/i);

  const barnStart = farm?.startMs ?? 3000;
  const gateStart = Math.max(barnStart + 800, got?.startMs ?? 5500);
  const cowStart = Math.max(gateStart + 350, cows?.startMs ?? gateStart + 600);
  const holdEnd = Math.max(cowStart + 1600, (cows?.endMs || cowStart) + 600);
  // Исчезновение — не раньше удержания финальной композиции
  const fadeStart = Math.max(holdEnd, show?.startMs ?? holdEnd);
  const fadeEnd = Math.min(durationMs || fadeStart + 400, fadeStart + 350);

  return {
    kind: "farm_cows",
    barnStartMs: barnStart,
    barnDrawnMs: barnStart + 350,
    gateStartMs: gateStart,
    cowStartMs: cowStart,
    holdEndMs: holdEnd,
    fadeStartMs: fadeStart,
    fadeEndMs: fadeEnd,
    description: {
      start: "Амбар: линия крыши и силуэт стен",
      change: "Ворота открываются; силуэт коровы идёт к воротам",
      end: "Корова у ворот, композиция держится ~0.5с",
      clear: "Амбар и корова исчезают на приглашении показать"
    }
  };
}

/** Сцена «заявка → время → подтверждение» для другой темы. */
function resolveBookingSceneTiming(words, durationMs) {
  const app = findWord(words, /заявк/i) || findWord(words, /клиент/i) || (words || [])[2];
  const time = findWord(words, /время|календар|выбира/i) || (words || [])[Math.floor((words || []).length * 0.45)];
  const done = findWord(words, /подтвержд|запис|готов/i) || (words || [])[Math.floor((words || []).length * 0.7)];
  if (!app) return null;
  const a0 = app.startMs;
  const t0 = time?.startMs ?? a0 + 2500;
  const d0 = done?.startMs ?? t0 + 2500;
  const clear = Math.min(durationMs || d0 + 3000, d0 + 2800);
  return {
    kind: "booking_flow",
    cardStartMs: a0,
    calendarStartMs: t0,
    checkStartMs: d0,
    holdEndMs: clear - 350,
    fadeEndMs: clear,
    description: {
      start: "Карточка заявки",
      change: "Ячейка календаря, затем галочка подтверждения",
      end: "Весь порядок действий виден коротко",
      clear: "Возврат к чистому кадру со спикером"
    }
  };
}

function detectAnimatedScene(words, phrases, editNotes, durationMs) {
  const text = [
    ...(words || []).map((w) => w.text),
    ...(phrases || []).map((p) => p.text),
    String(editNotes || "")
  ].join(" ").toLowerCase();

  if (/без\s*график|только\s*субтитры|только\s*склейка/i.test(String(editNotes || ""))) {
    return null;
  }
  if (/ферм|коров|амбар/.test(text)) {
    return resolveFarmSceneTiming(words, durationMs);
  }
  if (/заявк|календар|подтвержд|клиент оставля|выбирает время/.test(text)) {
    return resolveBookingSceneTiming(words, durationMs);
  }
  return null;
}

function assHeader(font, palette) {
  const textCol = hexToAss(palette?.text || "#FFFFFF");
  const accent = hexToAss(palette?.accent || "#FF997F");
  const line = hexToAss(palette?.text || "#FFFFFF");
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Draw,${font},40,${line},&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,5,40,40,40,1`,
    `Style: Accent,${font},40,${accent},&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,5,40,40,40,1`,
    `Style: Soft,${font},36,${textCol},&H000000FF,&H64000000,&H64000000,0,0,0,0,100,100,0,0,1,0,0,5,40,40,40,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ];
}

/**
 * Координаты сцены: нижняя треть слева от центра (на свитере), ~1/3 ширины кадра.
 * Центр композиции ≈ (340, 1180), ширина ≈ 320.
 */
function writeFarmSceneAss(scene, assPath, { font = "Manrope", palette = null } = {}) {
  const fs = require("fs");
  const lines = assHeader(font, palette);
  const accent = hexToAss(palette?.accent || "#FF997F");
  const white = hexToAss(palette?.text || "#FFFFFF");

  // На тёмном свитере, сбоку от центра, выше субтитров — не на лице
  const ox = 90;
  const oy = 1280;
  const s = 1.05;

  const tBarn0 = toAssTime(scene.barnStartMs / 1000);
  const tBarn1 = toAssTime(scene.barnDrawnMs / 1000);
  const tGate = toAssTime(scene.gateStartMs / 1000);
  const tCow = toAssTime(scene.cowStartMs / 1000);
  const tHold = toAssTime(scene.holdEndMs / 1000);
  const tFade0 = toAssTime(scene.fadeStartMs / 1000);
  const tFade1 = toAssTime(scene.fadeEndMs / 1000);

  // Крыша (линия) — появляется первой
  const roof = `m ${ox} ${oy + 70 * s} l ${ox + 140 * s} ${oy} l ${ox + 280 * s} ${oy + 70 * s}`;
  // \an7\pos(0,0) — координаты рисунка в пространстве PlayRes, иначе якорь стиля уносит сцену
  const origin = "{\\an7\\pos(0,0)}";
  lines.push(
    `Dialogue: 3,${tBarn0},${tFade0},Draw,,0,0,0,,${origin}{\\fad(80,0)\\p1\\bord4\\c${white}\\shad0}${roof}{\\p0}`
  );

  // Стены амбара (силуэт) после линии крыши
  const walls = [
    `m ${ox + 20 * s} ${oy + 70 * s} l ${ox + 260 * s} ${oy + 70 * s} l ${ox + 260 * s} ${oy + 200 * s} l ${ox + 20 * s} ${oy + 200 * s}`,
    `m ${ox + 40 * s} ${oy + 90 * s} l ${ox + 40 * s} ${oy + 180 * s}`,
    `m ${ox + 240 * s} ${oy + 90 * s} l ${ox + 240 * s} ${oy + 180 * s}`
  ].join(" ");
  lines.push(
    `Dialogue: 3,${tBarn1},${tFade0},Draw,,0,0,0,,${origin}{\\fad(120,0)\\p1\\bord3\\c${white}\\shad0}${walls}{\\p0}`
  );

  // Закрытые ворота (до «получили»)
  const gateL = `m ${ox + 100 * s} ${oy + 95 * s} l ${ox + 138 * s} ${oy + 95 * s} l ${ox + 138 * s} ${oy + 190 * s} l ${ox + 100 * s} ${oy + 190 * s}`;
  const gateR = `m ${ox + 142 * s} ${oy + 95 * s} l ${ox + 180 * s} ${oy + 95 * s} l ${ox + 180 * s} ${oy + 190 * s} l ${ox + 142 * s} ${oy + 190 * s}`;
  lines.push(
    `Dialogue: 4,${tBarn1},${tGate},Accent,,0,0,0,,${origin}{\\p1\\bord3\\c${accent}\\shad0}${gateL}{\\p0}`,
    `Dialogue: 4,${tBarn1},${tGate},Accent,,0,0,0,,${origin}{\\p1\\bord3\\c${accent}\\shad0}${gateR}{\\p0}`
  );

  // Открытые створки (разъехались)
  const gateLOpen = `m ${ox + 55 * s} ${oy + 95 * s} l ${ox + 90 * s} ${oy + 95 * s} l ${ox + 90 * s} ${oy + 190 * s} l ${ox + 55 * s} ${oy + 190 * s}`;
  const gateROpen = `m ${ox + 190 * s} ${oy + 95 * s} l ${ox + 225 * s} ${oy + 95 * s} l ${ox + 225 * s} ${oy + 190 * s} l ${ox + 190 * s} ${oy + 190 * s}`;
  lines.push(
    `Dialogue: 4,${tGate},${tFade0},Accent,,0,0,0,,${origin}{\\fad(100,0)\\p1\\bord3\\c${accent}\\shad0}${gateLOpen}{\\p0}`,
    `Dialogue: 4,${tGate},${tFade0},Accent,,0,0,0,,${origin}{\\fad(100,0)\\p1\\bord3\\c${accent}\\shad0}${gateROpen}{\\p0}`
  );

  // Силуэт коровы в профиль (упрощённый), движение к воротам
  const cowPath = [
    "m 0 28",
    "l 8 18 l 22 16 l 30 10 l 38 12 l 42 20", // head/neck
    "l 55 22 l 70 20 l 88 24 l 95 32 l 92 42", // back
    "l 78 44 l 70 38 l 55 40 l 40 42 l 28 40", // belly
    "l 22 48 l 16 48 l 14 40", // front leg
    "l 8 48 l 2 48 l 0 38", // back-ish
    "l 0 28"
  ].join(" ");
  const cowX0 = ox - 40;
  const cowY = oy + 150 * s;
  const cowX1 = ox + 70 * s;
  const cowDurMs = Math.max(900, scene.holdEndMs - scene.cowStartMs - 400);
  lines.push(
    `Dialogue: 5,${tCow},${tHold},Draw,,0,0,0,,{\\an7\\move(${cowX0},${cowY},${cowX1},${cowY},0,${cowDurMs})\\fad(80,0)\\p1\\bord3\\c${white}\\shad0\\fscx70\\fscy70}${cowPath}{\\p0}`
  );
  lines.push(
    `Dialogue: 5,${tHold},${tFade0},Draw,,0,0,0,,{\\an7\\pos(${cowX1},${cowY})\\p1\\bord3\\c${white}\\shad0\\fscx70\\fscy70}${cowPath}{\\p0}`
  );
  lines.push(
    `Dialogue: 6,${tFade0},${tFade1},Draw,,0,0,0,,${origin}{\\fad(0,220)\\alpha&H60&\\p1\\bord4\\c${white}}${roof}{\\p0}`
  );

  fs.writeFileSync(assPath, lines.join("\n"), "utf8");
  return { assPath, scene };
}

function writeBookingSceneAss(scene, assPath, { font = "Manrope", palette = null } = {}) {
  const fs = require("fs");
  const lines = assHeader(font, palette);
  const accent = hexToAss(palette?.accent || "#80B7FF");
  const white = hexToAss(palette?.text || "#FFFFFF");
  const ox = 700;
  const oy = 980;

  const t0 = toAssTime(scene.cardStartMs / 1000);
  const t1 = toAssTime(scene.calendarStartMs / 1000);
  const t2 = toAssTime(scene.checkStartMs / 1000);
  const tHold = toAssTime(scene.holdEndMs / 1000);
  const tFade = toAssTime(scene.fadeEndMs / 1000);

  // Карточка заявки
  const card = `m ${ox} ${oy} l ${ox + 160} ${oy} l ${ox + 160} ${oy + 110} l ${ox} ${oy + 110}`;
  const cardLine = `m ${ox + 18} ${oy + 36} l ${ox + 140} ${oy + 36} m ${ox + 18} ${oy + 58} l ${ox + 110} ${oy + 58}`;
  const origin = "{\\an7\\pos(0,0)}";
  lines.push(
    `Dialogue: 3,${t0},${tHold},Draw,,0,0,0,,${origin}{\\fad(120,0)\\p1\\bord3\\c${white}}${card}{\\p0}`,
    `Dialogue: 4,${t0},${tHold},Draw,,0,0,0,,${origin}{\\fad(160,0)\\p1\\bord3\\c${white}}${cardLine}{\\p0}`
  );

  // Ячейка календаря
  const cal = `m ${ox} ${oy + 140} l ${ox + 100} ${oy + 140} l ${ox + 100} ${oy + 240} l ${ox} ${oy + 240}`;
  const calHead = `m ${ox} ${oy + 140} l ${ox + 100} ${oy + 140} l ${ox + 100} ${oy + 168} l ${ox} ${oy + 168}`;
  lines.push(
    `Dialogue: 3,${t1},${tHold},Accent,,0,0,0,,${origin}{\\fad(120,0)\\p1\\bord3\\c${accent}}${cal}{\\p0}`,
    `Dialogue: 4,${t1},${tHold},Accent,,0,0,0,,${origin}{\\fad(120,0)\\p1\\bord3\\c${accent}}${calHead}{\\p0}`
  );

  // Галочка подтверждения
  const check = `m ${ox + 30} ${oy + 280} l ${ox + 55} ${oy + 305} l ${ox + 110} ${oy + 250}`;
  lines.push(
    `Dialogue: 5,${t2},${tHold},Accent,,0,0,0,,${origin}{\\fad(100,0)\\p1\\bord5\\c${accent}}${check}{\\p0}`
  );

  lines.push(
    `Dialogue: 6,${tHold},${tFade},Draw,,0,0,0,,${origin}{\\fad(0,280)\\alpha&H60&\\p1\\bord3\\c${white}}${card}{\\p0}`
  );

  fs.writeFileSync(assPath, lines.join("\n"), "utf8");
  return { assPath, scene };
}

function writeAnimatedSceneAss(scene, assPath, options = {}) {
  if (!scene) return null;
  if (scene.kind === "farm_cows") return writeFarmSceneAss(scene, assPath, options);
  if (scene.kind === "booking_flow") return writeBookingSceneAss(scene, assPath, options);
  return null;
}

module.exports = {
  detectAnimatedScene,
  resolveFarmSceneTiming,
  resolveBookingSceneTiming,
  writeAnimatedSceneAss,
  findWord,
  findPhraseSpan
};
