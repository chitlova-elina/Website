const { config } = require("../config");

function styleInstruction(stylePreset) {
  if (stylePreset === "cartoon") {
    return "Мультяшный стиль: чистые контуры, яркие цвета, дружелюбная анимация, без текста на кадре.";
  }
  if (stylePreset === "realistic") {
    return "Фотореалистичный стиль: естественный свет, правдоподобные люди/животные/среда, без текста на кадре.";
  }
  return "Чистая инфографика для Reels: крупные цифры, короткие подписи, схемы, без мелкого текста.";
}

async function planVideo({ format, topic, idea, durationSec, stylePreset, brief, thesis, cta }) {
  const seconds = Math.min(Math.max(Number(durationSec) || 15, 5), config.video.maxSeconds);
  const sceneCount = Math.min(config.video.maxScenes, Math.max(3, Math.ceil(seconds / 4)));

  if (!config.liveAi || !config.ai.openaiKey) {
    return demoPlan({ format, topic, idea, seconds, sceneCount, stylePreset, thesis, cta });
  }

  const system = [
    "Ты режиссёр коротких вертикальных Reels 9:16.",
    "Верни JSON: {hook, caption, voiceover, scenes:[{id,durationSec,onScreenText,narration,imagePrompt,motionPrompt,brollHint}]}",
    `Нужно ${sceneCount} сцен, суммарно около ${seconds} секунд.`,
    "Хук в первой сцене. Без выдуманных фактов вне брифа.",
    styleInstruction(stylePreset)
  ].join(" ");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + config.ai.openaiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: config.ai.openaiTextModel || "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: JSON.stringify({
            format,
            topic,
            idea,
            thesis,
            cta,
            brief: brief ? {
              name: brief.name,
              niche: brief.niche,
              offer: brief.offer,
              audience: brief.audience,
              tone: brief.tone
            } : null,
            stylePreset,
            durationSec: seconds
          })
        }
      ]
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "Не удалось собрать сценарий ролика.");
  }
  const parsed = JSON.parse(data.choices[0].message.content);
  return normalizePlan(parsed, { format, topic, seconds, sceneCount, stylePreset });
}

function demoPlan({ format, topic, idea, seconds, sceneCount, stylePreset, thesis, cta }) {
  const scenes = Array.from({ length: sceneCount }, (_, index) => ({
    id: `scene_${index + 1}`,
    durationSec: Math.max(3, Math.round(seconds / sceneCount)),
    onScreenText: index === 0 ? (topic || "Хук") : `Шаг ${index + 1}`,
    narration: thesis || idea || topic || "",
    imagePrompt: [
      styleInstruction(stylePreset),
      `Сцена ${index + 1} ролика «${topic || "тема"}».`,
      idea || thesis || "",
      "Вертикальный кадр 9:16, без текста на изображении."
    ].filter(Boolean).join(" "),
    motionPrompt: stylePreset === "cartoon"
      ? "Мягкое мультяшное движение камеры, живая сцена"
      : stylePreset === "realistic"
        ? "Естественное движение в кадре, лёгкий параллакс"
        : "Плавное появление цифр и карточек",
    brollHint: ""
  }));
  return {
    hook: topic || "Смотрите",
    caption: cta || "",
    voiceover: idea || thesis || "",
    scenes,
    demo: true
  };
}

function normalizePlan(raw, meta) {
  const scenes = Array.isArray(raw.scenes) ? raw.scenes.slice(0, meta.sceneCount) : [];
  while (scenes.length < Math.min(3, meta.sceneCount)) {
    scenes.push({
      id: `scene_${scenes.length + 1}`,
      durationSec: 4,
      onScreenText: meta.topic || "Сцена",
      narration: "",
      imagePrompt: `${styleInstruction(meta.stylePreset)} Тема: ${meta.topic}`,
      motionPrompt: "Лёгкое движение",
      brollHint: ""
    });
  }
  return {
    hook: raw.hook || meta.topic || "",
    caption: raw.caption || "",
    voiceover: raw.voiceover || "",
    scenes: scenes.map((scene, index) => ({
      id: scene.id || `scene_${index + 1}`,
      durationSec: Math.min(8, Math.max(2, Number(scene.durationSec) || 4)),
      onScreenText: String(scene.onScreenText || "").slice(0, 80),
      narration: String(scene.narration || "").slice(0, 240),
      imagePrompt: String(scene.imagePrompt || "").slice(0, 600),
      motionPrompt: String(scene.motionPrompt || "").slice(0, 300),
      brollHint: String(scene.brollHint || "").slice(0, 200)
    })),
    demo: false
  };
}

module.exports = {
  planVideo,
  styleInstruction
};
