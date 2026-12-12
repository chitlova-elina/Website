const PALETTES = {
  auto: { id: "auto", label: "Авто", bg: "#171A20", text: "#FFFFFF", accent: "#80B7FF" },
  cobalt: { id: "cobalt", label: "Кобальт", bg: "#10285E", text: "#FFFFFF", accent: "#FF997F" },
  warm: { id: "warm", label: "Тёплый", bg: "#3A2424", text: "#FFF5E9", accent: "#FFB486" },
  mono: { id: "mono", label: "Монохром", bg: "#191919", text: "#FAFAFA", accent: "#D6D6D6" },
  custom: { id: "custom", label: "Своя", bg: "#171A20", text: "#FFFFFF", accent: "#80B7FF" }
};

const DEFAULTS = {
  captions: { enabled: true, position: "below_face", style: "punch" },
  graphics: { enabled: true, animated: true },
  motionGraphics: { enabled: true },
  broll: { enabled: true },
  music: { enabled: false },
  // Короткие SFX к анимациям — по умолчанию в содержательном ролике
  sfx: { enabled: true },
  palette: { ...PALETTES.auto, mode: "auto" }
};

function clonePrefs(value) {
  return JSON.parse(JSON.stringify(value || DEFAULTS));
}

function mergeByField(base, patch) {
  const out = clonePrefs(base);
  if (!patch || typeof patch !== "object") return out;
  Object.keys(patch).forEach((key) => {
    const value = patch[key];
    if (value && typeof value === "object" && !Array.isArray(value) && out[key] && typeof out[key] === "object") {
      out[key] = { ...out[key], ...value };
    } else if (value !== undefined) {
      out[key] = value;
    }
  });
  return out;
}

function normalizePalette(input) {
  const mode = String(input?.mode || input?.id || "auto").toLowerCase();
  if (mode === "custom") {
    return {
      mode: "custom",
      id: "custom",
      label: "Своя",
      bg: sanitizeHex(input.bg, PALETTES.custom.bg),
      text: sanitizeHex(input.text, PALETTES.custom.text),
      accent: sanitizeHex(input.accent, PALETTES.custom.accent)
    };
  }
  const preset = PALETTES[mode] || PALETTES.auto;
  return { mode: preset.id, ...preset };
}

function sanitizeHex(value, fallback) {
  const raw = String(value || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
  return fallback;
}

function applyEditNotes(prefs, editNotes) {
  const text = String(editNotes || "").toLowerCase();
  const next = clonePrefs(prefs);
  if (!text) return next;

  if (/только\s+спикер\s+и\s+субтитры|только\s+склейка\s+и\s+субтитры/.test(text)) {
    next.graphics.enabled = false;
    next.motionGraphics.enabled = false;
    next.broll.enabled = false;
    next.music.enabled = false;
    next.sfx.enabled = false;
    next.captions.enabled = true;
  }
  if (/без\s*b-?roll|без\s*перебив|убери\s+видеоперебив|без\s+видеоперебив|без\s+генерац/.test(text)) {
    next.broll.enabled = false;
  }
  if (/без\s*график|без\s*инфографик|без\s*карточек/.test(text)) {
    next.graphics.enabled = false;
  }
  if (/без\s*анимац/.test(text)) {
    next.motionGraphics.enabled = false;
    next.graphics.animated = false;
    next.sfx.enabled = false;
  }
  if (/без\s*субтитров/.test(text)) {
    next.captions.enabled = false;
  }
  if (/без\s*музык/.test(text)) next.music.enabled = false;
  // Только эффекты; графика и перебивки сохраняются
  if (/без\s*звук(овых)?\s*эффект|без\s*sfx|no\s*sfx/.test(text)) {
    next.sfx.enabled = false;
  } else if (/без\s*звук/.test(text) && !/без\s*звук(овых)?\s*эффект/.test(text)) {
    next.sfx.enabled = false;
  }
  if (/спокой|мягк|лайт|minimal|минимал/.test(text)) next.captions.style = "calm";
  // «крупные субтитры» — про размер/читаемость, не про энергичный punch
  if (/динамич|энергич|punch/.test(text)) next.captions.style = "punch";
  if (/спокой|мягк/.test(text) && /динамич|энергич/.test(text) === false) next.captions.style = "calm";
  if (/субтитр.*верх|наверху|сверху/.test(text)) next.captions.position = "top";
  if (/бел(ые|ый)\s+субтитр/.test(text)) next.palette.text = "#FFFFFF";
  if (/голуб|синие\s+субтитр/.test(text)) next.palette.text = "#80B7FF";

  return next;
}

function resolveTalkingHeadPreferences({
  accountPreferences = null,
  previous = null,
  remake = false,
  editNotes = "",
  palette = null
} = {}) {
  const base = mergeByField(DEFAULTS, accountPreferences || {});
  const start = remake && previous ? mergeByField(base, previous) : base;
  let effective = applyEditNotes(start, editNotes);
  if (palette) {
    effective.palette = normalizePalette(palette);
  }
  return effective;
}

module.exports = {
  PALETTES,
  DEFAULTS,
  mergeByField,
  normalizePalette,
  applyEditNotes,
  resolveTalkingHeadPreferences
};
