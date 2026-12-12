const ai = require("../../ai");
const openai = require("../../ai/openai");
const { config } = require("../config");
const assets = require("./assets");
const {
  hasFarmFixtures,
  copyFarmFixturesToJob,
  buildFarmPngLayersFromWords,
  validatePngAsset
} = require("./pngLayers");

function wantsNoGraphics(editNotes) {
  return /без\s*график|только\s*субтитры|только\s*склейка|no\s*graphics/i.test(String(editNotes || ""));
}

function fullText(words, phrases, title, idea, editNotes) {
  return [
    title,
    idea,
    editNotes,
    ...(words || []).map((w) => w.text),
    ...(phrases || []).map((p) => p.text)
  ].join(" ").toLowerCase();
}

function isFarmTopic(text) {
  return /ферм|коров|амбар/.test(text);
}

function isBookingTopic(text) {
  return /заявк|календар|подтвержд|клиент оставля|выбирает время|запись клиент/.test(text);
}

function findWord(words, pattern) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  return (words || []).find((w) => re.test(String(w.text || "").replace(/[.,!?…]/g, "")));
}

function styleHint(prefs) {
  const mode = prefs?.palette?.mode;
  if (mode && mode !== "auto") return `Цветовой акцент палитры «${mode}» допустим на деталях, но материалы остаются реалистичными.`;
  return "Нейтральная редакционная палитра, без кислотных цветов.";
}

function farmFixturePlan({ jobId, words, durationMs }) {
  const paths = copyFarmFixturesToJob(jobId);
  const layers = buildFarmPngLayersFromWords(words, durationMs, paths);
  return {
    source: "fixtures",
    kind: "farm_cows",
    assets: [
      { id: "barn", path: paths.barn, url: paths.barnUrl, cue: "с нашей фермы" },
      { id: "cow", path: paths.cow, url: paths.cowUrl, cue: "получили сегодня новых коров" }
    ],
    layers,
    notes: "Готовые PNG из examples/farm для проверки монтажа."
  };
}

function bookingObjectSpecs(words, durationMs, prefs) {
  const app = findWord(words, /заявк/) || findWord(words, /клиент/) || (words || [])[2];
  const time = findWord(words, /время|календар|выбира/) || (words || [])[Math.floor((words || []).length * 0.45)];
  const done = findWord(words, /подтвержд|запис|готов/) || (words || [])[Math.floor((words || []).length * 0.7)];
  const a0 = (app?.startMs ?? 800) / 1000;
  const t0 = Math.max(a0 + 1.2, (time?.startMs ?? a0 * 1000 + 2500) / 1000);
  const d0 = Math.max(t0 + 1.2, (done?.startMs ?? t0 * 1000 + 2500) / 1000);
  const clear = Math.min((durationMs || 12000) / 1000, d0 + 2.4);
  const hint = styleHint(prefs);

  return [
    {
      id: "form",
      cue: "заявку",
      width: 300,
      x: 64,
      y: 1120,
      yFrom: 1140,
      startSec: a0,
      endSec: clear,
      fadeInSec: 0.35,
      fadeOutSec: 0.25,
      moveSec: 0.35,
      prompt:
        "Editorial 3D product illustration of a single paper application form clipboard with a pen, " +
        "isolated object only, no people, no text readable as words, soft studio lighting from top-left, " +
        "natural materials, clean silhouette, transparent background, generous transparent padding. " + hint
    },
    {
      id: "calendar",
      cue: "время",
      width: 280,
      x: 390,
      y: 1140,
      yFrom: 1160,
      startSec: t0,
      endSec: clear,
      fadeInSec: 0.3,
      fadeOutSec: 0.25,
      moveSec: 0.3,
      prompt:
        "Editorial 3D product illustration of a compact desk calendar with one day highlighted, " +
        "isolated object only, no people, abstract grid marks instead of readable text, soft light from top-left, " +
        "natural materials, clean silhouette, transparent background, generous transparent padding. " + hint
    },
    {
      id: "check",
      cue: "подтверждение",
      width: 220,
      x: 720,
      y: 1200,
      yFrom: 1220,
      startSec: d0,
      endSec: clear,
      fadeInSec: 0.25,
      fadeOutSec: 0.25,
      moveSec: 0.25,
      prompt:
        "Editorial 3D product illustration of a glossy green confirmation checkmark badge or stamp, " +
        "isolated object only, no people, no letters, soft light from top-left, clean silhouette, " +
        "transparent background, generous transparent padding. " + hint
    }
  ];
}

async function planObjectsWithAi({ words, phrases, title, editNotes, prefs }) {
  const transcript = (phrases || []).map((p) => p.text).join(" ")
    || (words || []).map((w) => w.text).join(" ");
  if (!config.ai.openaiKey || !config.liveAi) return null;
  try {
    const result = await openai.chatJson({
      apiKey: config.ai.openaiKey,
      model: config.ai.openaiTextModel,
      system:
        "Ты режиссёр предметной инфографики для вертикального рилса 1080x1920. " +
        "Верни JSON { objects:[{ id, cueWord, viewerSees, prompt }] }. " +
        "1–3 отдельных предмета. Каждый prompt — на английском для Images API: один цельный объект, " +
        "editorial 3D illustration, natural materials, top-left light, transparent background, no people, no readable text. " +
        "Без эмодзи и без line-art.",
      user: JSON.stringify({
        title,
        editNotes,
        transcript: String(transcript).slice(0, 1500),
        palette: prefs?.palette || null
      })
    });
    if (Array.isArray(result?.objects) && result.objects.length) {
      return result.objects.slice(0, 3).map((item, index) => ({
        id: String(item.id || `obj_${index + 1}`).replace(/[^\w\-]+/g, "_").slice(0, 40),
        cue: String(item.cueWord || item.cue || "").slice(0, 80),
        prompt: String(item.prompt || "").slice(0, 1200),
        viewerSees: String(item.viewerSees || "").slice(0, 200)
      }));
    }
  } catch (error) {
    console.warn("[objectPlan] AI plan failed", error.message || error);
  }
  return null;
}

async function generateTransparentObjectPng({ jobId, objectId, prompt, onProgress }) {
  if (typeof onProgress === "function") {
    onProgress({ progress: 70, stage: `Генерируем PNG «${objectId}»` });
  }
  const image = await ai.generateImage({
    prompt,
    size: "1024x1024",
    quality: "high",
    background: "transparent",
    outputFormat: "png"
  });
  let buffer = null;
  if (image.imageBase64) {
    buffer = Buffer.from(image.imageBase64, "base64");
  } else if (image.imageUrl) {
    const response = await fetch(image.imageUrl);
    if (!response.ok) throw new Error("Не удалось скачать сгенерированный PNG.");
    buffer = Buffer.from(await response.arrayBuffer());
  } else if (image.demo) {
    throw new Error("Демо-режим: нет реального PNG.");
  } else {
    throw new Error("Пустой ответ генератора изображений.");
  }
  const saved = assets.saveBuffer(jobId, buffer, `obj_${objectId}.png`);
  const check = await validatePngAsset(saved.path, { minSubjectWidth: 180 });
  if (!check.ok) {
    throw new Error(`PNG «${objectId}»: ${check.reason}`);
  }
  return { ...saved, info: check.info };
}

function specsToLayers(specs, pathById) {
  return specs
    .filter((spec) => pathById[spec.id])
    .map((spec) => ({
      id: spec.id,
      path: pathById[spec.id],
      startSec: spec.startSec,
      endSec: spec.endSec,
      fadeInSec: spec.fadeInSec,
      fadeOutSec: spec.fadeOutSec,
      x: spec.x,
      y: spec.y,
      xFrom: spec.xFrom,
      yFrom: spec.yFrom,
      moveSec: spec.moveSec,
      width: spec.width
    }));
}

async function resolveObjectPngPlan({
  jobId,
  words,
  phrases,
  title = "",
  idea = "",
  editNotes = "",
  durationMs,
  prefs,
  onProgress
}) {
  if (prefs?.graphics?.enabled === false || wantsNoGraphics(editNotes)) {
    return null;
  }
  if (!jobId) return null;

  const text = fullText(words, phrases, title, idea, editNotes);

  // Первая приёмка фермы: готовые PNG из задания, не для чужих тем.
  if (isFarmTopic(text) && hasFarmFixtures()) {
    return farmFixturePlan({ jobId, words, durationMs });
  }

  let specs = null;
  if (isBookingTopic(text)) {
    specs = bookingObjectSpecs(words, durationMs, prefs);
  } else {
    const planned = await planObjectsWithAi({ words, phrases, title, editNotes, prefs });
    if (!planned?.length) return null;
    const baseY = 1180;
    specs = planned.map((item, index) => {
      const cue = item.cue
        ? findWord(words, new RegExp(item.cue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"))
        : null;
      const startSec = (cue?.startMs ?? (1200 + index * 1800)) / 1000;
      const endSec = Math.min((durationMs || 15000) / 1000 - 0.2, startSec + 3.5);
      return {
        id: item.id,
        cue: item.cue,
        prompt: item.prompt,
        width: 280,
        x: 60 + index * 300,
        y: baseY + (index % 2) * 40,
        yFrom: baseY + 20 + (index % 2) * 40,
        startSec,
        endSec,
        fadeInSec: 0.35,
        fadeOutSec: 0.25,
        moveSec: 0.35
      };
    });
  }

  if (!specs?.length) return null;

  const pathById = {};
  const assetList = [];
  const pending = [];

  for (const spec of specs) {
    try {
      const saved = await generateTransparentObjectPng({
        jobId,
        objectId: spec.id,
        prompt: spec.prompt,
        onProgress
      });
      pathById[spec.id] = saved.path;
      assetList.push({
        id: spec.id,
        path: saved.path,
        url: saved.url,
        cue: spec.cue || ""
      });
    } catch (error) {
      console.warn("[objectPlan] generate failed", spec.id, error.message || error);
      pending.push({ id: spec.id, error: String(error.message || error).slice(0, 200) });
    }
  }

  const layers = specsToLayers(specs, pathById);
  if (!layers.length) {
    return {
      source: "generated",
      kind: isBookingTopic(text) ? "booking_flow" : "objects",
      assets: assetList,
      layers: [],
      pending,
      notes: "Не удалось получить пригодные PNG — оставлены субтитры."
    };
  }

  return {
    source: "generated",
    kind: isBookingTopic(text) ? "booking_flow" : "objects",
    assets: assetList,
    layers,
    pending,
    notes: pending.length
      ? `Часть слоёв ждёт изображения: ${pending.map((p) => p.id).join(", ")}`
      : "Предметные PNG сгенерированы и сохранены в задаче."
  };
}

module.exports = {
  resolveObjectPngPlan,
  wantsNoGraphics,
  isFarmTopic,
  isBookingTopic
};
