const { config } = require("../config");
const openai = require("../../ai/openai");

const TEMPLATES = new Set(["number_card", "step", "callout", "compare", "calendar"]);
const AREAS = new Set(["side", "lower", "top"]);

function normalizeArea(area, index = 0) {
  const value = String(area || "").toLowerCase();
  if (value === "lower" || value === "lower_third") return "lower";
  if (value === "side" || value === "left" || value === "right") return "side";
  if (value === "top") return "side"; // не широкая лента поверх лица — уводим в край
  return index % 2 ? "lower" : "side";
}

function isSubtitleDuplicate(label, phrases) {
  const clean = String(label || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!clean || clean.split(" ").length < 3) return false;
  return (phrases || []).some((p) => {
    const pt = String(p.text || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
    return pt && (pt === clean || pt.includes(clean) || clean.includes(pt));
  });
}

function heuristicGraphics(words, phrases, editNotes) {
  if (/без\s*график|только\s*субтитры|без\s*инфографик|только\s*склейка/i.test(String(editNotes || ""))) {
    return [];
  }
  const events = [];
  const full = (words || []).map((w) => w.text).join(" ");
  const numberMatch = full.match(/(\d+[.,]?\d*)\s*(%|‰|шт|руб|₽|кг|км|лет|года|год|мин|сек|человек|клиент(?:ов|а)?|дн(?:я|ей)|час(?:а|ов)?|коров|коровы)?/i);
  if (numberMatch) {
    const token = numberMatch[1];
    const unit = numberMatch[2] || "";
    const hit = (words || []).find((w) => w.text.includes(token.replace(",", ".")) || w.text.includes(token));
    const startMs = hit?.startMs ?? phrases?.[1]?.startMs ?? phrases?.[0]?.startMs ?? 800;
    events.push({
      id: "g_number",
      template: "number_card",
      label: unit ? `${token} ${unit}` : token,
      startMs,
      endMs: startMs + 2600,
      area: "side"
    });
  }

  const topicPhrase = (phrases || []).find((p, i) => i > 0 && p.text && p.text.length > 10 && !/привет|так мы/i.test(p.text))
    || (phrases || []).find((p) => p.text && p.text.length > 8);
  if (topicPhrase && events.length < 2) {
    const short = topicPhrase.text.split(/\s+/).slice(0, 4).join(" ");
    if (!isSubtitleDuplicate(short, phrases)) {
      events.push({
        id: "g_callout",
        template: "callout",
        label: short,
        startMs: Math.max(0, (topicPhrase.startMs || 0) - 100),
        endMs: (topicPhrase.startMs || 0) + 2600,
        area: "lower"
      });
    }
  }

  if (!events.length && phrases?.[0]) {
    const seed = phrases[Math.min(1, phrases.length - 1)];
    events.push({
      id: "g_marker",
      template: "callout",
      label: seed.text.split(/\s+/).slice(0, 3).join(" "),
      startMs: seed.startMs || 400,
      endMs: (seed.startMs || 400) + 2400,
      area: "side"
    });
  }
  return events.slice(0, 4);
}

function wordById(words, id) {
  return (words || []).find((w) => w.id === id) || null;
}

function clampEventToWords(event, words, durationMs, phrases, index = 0) {
  const startWord = wordById(words, event.startWordId) || wordById(words, event.startWordId?.replace?.(/^W/i, "w"));
  const endWord = wordById(words, event.endWordId) || startWord;
  let startMs = startWord?.startMs;
  let endMs = endWord?.endMs;
  if (startMs == null && Number.isFinite(event.startMs)) startMs = event.startMs;
  if (endMs == null && Number.isFinite(event.endMs)) endMs = event.endMs;
  if (startMs == null) return null;
  endMs = Math.max(startMs + 2200, endMs || startMs + 2600);
  if (durationMs) endMs = Math.min(endMs, durationMs);
  if (endMs - startMs < 1600 && durationMs) {
    endMs = Math.min(durationMs, startMs + 2200);
  }
  const template = TEMPLATES.has(event.template) ? event.template : "callout";
  const label = String(event.label || "").trim().slice(0, 42);
  if (!label) return null;
  if (isSubtitleDuplicate(label, phrases)) return null;
  return {
    id: String(event.id || `g_${template}_${startMs}`).slice(0, 40),
    template,
    label,
    startMs,
    endMs,
    area: normalizeArea(event.area, index),
    startWordId: startWord?.id || event.startWordId || null,
    endWordId: endWord?.id || event.endWordId || null
  };
}

function ensureMinGraphics(graphics, words, phrases, prefs, editNotes, durationMs) {
  if (prefs?.graphics?.enabled === false) return [];
  let list = [...(graphics || [])];
  if (list.length >= 1) return list.slice(0, 4);
  const fb = heuristicGraphics(words, phrases, editNotes).map((item, index) => ({
    ...item,
    endMs: Math.min(durationMs || item.endMs, item.startMs + 2600),
    area: normalizeArea(item.area, index)
  }));
  return fb.slice(0, 4);
}

function normalizeSkillPlan(raw, { words, phrases, prefs, durationMs, editNotes }) {
  const graphics = [];
  if (prefs?.graphics?.enabled !== false) {
    const list = Array.isArray(raw?.graphics) ? raw.graphics : [];
    list.forEach((item, index) => {
      const event = clampEventToWords(
        { ...item, id: item.id || `g_ai_${index + 1}` },
        words,
        durationMs,
        phrases,
        index
      );
      if (event) graphics.push(event);
    });
  }

  let broll = null;
  if (prefs?.broll?.enabled !== false && raw?.broll && raw.broll.enabled !== false) {
    const startWord = wordById(words, raw.broll.startWordId);
    const endWord = wordById(words, raw.broll.endWordId) || startWord;
    if (startWord) {
      const startMs = startWord.startMs;
      const endMs = Math.min(
        durationMs || startMs + 3000,
        Math.max(startMs + 1500, (endWord?.endMs || startMs) + 400)
      );
      broll = {
        enabled: true,
        startWordId: startWord.id,
        endWordId: endWord?.id || startWord.id,
        startMs,
        endMs,
        purpose: String(raw.broll.purpose || "illustrate_speech").slice(0, 80),
        subject: String(raw.broll.subject || startWord.text).slice(0, 120),
        visibleAction: String(raw.broll.visibleAction || "").slice(0, 160),
        shotDescription: String(raw.broll.shotDescription || "").slice(0, 240)
      };
    }
  }

  const captions = {
    enabled: prefs?.captions?.enabled !== false && raw?.captions?.enabled !== false,
    style: prefs?.captions?.style || raw?.captions?.style || "punch",
    position: prefs?.captions?.position || raw?.captions?.position || "below_face"
  };
  if (raw?.captions?.style === "calm" || raw?.captions?.style === "punch") {
    if (!/спокой|мягк|динамич|энергич/i.test(String(editNotes || ""))) {
      captions.style = raw.captions.style;
    }
  }
  if (raw?.captions?.position === "top" || raw?.captions?.position === "below_face") {
    if (!/субтитр.*верх|наверху|сверху/i.test(String(editNotes || ""))) {
      captions.position = raw.captions.position;
    }
  }

  const ensured = ensureMinGraphics(graphics, words, phrases, prefs, editNotes, durationMs);

  return {
    source: raw?._source || "skill_ai",
    captions,
    graphics: ensured.slice(0, 4),
    broll,
    hookPhraseId: raw?.hookPhraseIndex ?? null,
    notes: String(raw?.notes || "").slice(0, 300)
  };
}

function fallbackSkillPlan({ words, phrases, prefs, editNotes, durationMs }) {
  const graphics = prefs?.graphics?.enabled === false
    ? []
    : heuristicGraphics(words, phrases, editNotes).map((item, index) => ({
      ...item,
      area: normalizeArea(item.area, index)
    }));
  const mid = (phrases || []).find((p, i) => i > 0 && p.text && p.text.length > 10)
    || (phrases || [])[Math.floor((phrases || []).length / 2)]
    || null;
  return {
    source: "fallback_heuristics",
    captions: {
      enabled: prefs?.captions?.enabled !== false,
      style: prefs?.captions?.style || "punch",
      position: prefs?.captions?.position || "below_face"
    },
    graphics,
    broll: prefs?.broll?.enabled === false || !mid
      ? null
      : {
          enabled: true,
          startWordId: (mid.wordIds || [])[0] || null,
          endWordId: (mid.wordIds || []).slice(-1)[0] || null,
          startMs: mid.startMs,
          endMs: Math.min(durationMs || mid.endMs, mid.startMs + 2800),
          purpose: "illustrate_speech",
          subject: mid.text,
          visibleAction: mid.text,
          shotDescription: `Show a clear action that illustrates: ${mid.text}`
        },
    notes: "AI-план недоступен, использован запасной планировщик."
  };
}

async function planWithSkill({
  skillText,
  prefs,
  words,
  phrases,
  title = "",
  editNotes = "",
  durationMs = 0
}) {
  const compactWords = (words || []).slice(0, 220).map((w) => ({
    id: w.id,
    text: w.text,
    startMs: w.startMs,
    endMs: w.endMs
  }));
  const compactPhrases = (phrases || []).slice(0, 40).map((p, index) => ({
    index,
    text: p.text,
    startMs: p.startMs,
    endMs: p.endMs,
    wordIds: p.wordIds || []
  }));

  if (!config.liveAi || !config.ai.openaiKey) {
    return fallbackSkillPlan({ words, phrases, prefs, editNotes, durationMs });
  }

  const system = [
    "Ты серверный монтажёр вертикальных рилсов «Говорящая голова».",
    "Следуй монтажным правилам из скилла. Верни только JSON.",
    "Формат: {",
    '  "captions": {"enabled":true,"style":"punch|calm","position":"below_face|top"},',
    '  "graphics":[{"id":"g1","template":"number_card|step|callout|compare|calendar","label":"...","startWordId":"w3","endWordId":"w5","area":"side|lower"}],',
    '  "broll":{"enabled":true,"startWordId":"w10","endWordId":"w16","purpose":"...","subject":"...","visibleAction":"...","shotDescription":"..."},',
    '  "notes":"кратко"',
    "}",
    "graphics = МЕЛКАЯ инфографика ПОВЕРХ спикера (лицо остаётся в кадре): чип/счётчик/шаг у края или в нижней трети.",
    "broll = полная видеоперебивка (смена кадра). B-roll НЕ заменяет graphics.",
    "Если graphics.enabled=true — верни минимум 1–2 overlay-события (для ролика ≥12с лучше 2).",
    "area только side или lower. label — короткая метка (не целая фраза субтитров).",
    "Не выключай graphics/broll из‑за «спокойно» или «крупные субтитры».",
    "Выключай слой только если prefs.*.enabled=false или editNotes явно запрещает.",
    "B-roll: одна вставка 2–3.5с на смысловом действии.",
    "startWordId/endWordId только из списка words."
  ].join(" ");

  try {
    const raw = await openai.chatJson({
      apiKey: config.ai.openaiKey,
      model: config.ai.openaiTextModel || "gpt-4.1-mini",
      system: `${system}\n\n--- SKILL ---\n${String(skillText || "").slice(0, 12000)}`,
      user: JSON.stringify({
        title,
        editNotes,
        durationMs,
        prefs: {
          captions: prefs?.captions,
          graphics: prefs?.graphics,
          motionGraphics: prefs?.motionGraphics,
          broll: prefs?.broll,
          palette: prefs?.palette
        },
        supportedTemplates: [...TEMPLATES],
        supportedAreas: [...AREAS],
        words: compactWords,
        phrases: compactPhrases
      })
    });
    return normalizeSkillPlan(
      { ...raw, _source: "skill_ai" },
      { words, phrases, prefs, durationMs, editNotes }
    );
  } catch (error) {
    console.error("[skillPlan]", error.message || error);
    return fallbackSkillPlan({ words, phrases, prefs, editNotes, durationMs });
  }
}

module.exports = {
  planWithSkill,
  normalizeSkillPlan,
  fallbackSkillPlan
};
