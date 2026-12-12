async function responsesJson({ apiKey, model, system, user }) {
  const response = await fetch("https://api.x.ai/v1/responses", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      input: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      text: { format: { type: "json_object" } }
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "Grok не принял текстовый запрос.");
  }
  const text = data.output_text || data.output?.[0]?.content?.[0]?.text || data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Grok вернул пустой ответ.");
  return typeof text === "string" ? JSON.parse(text) : text;
}

async function generateImage({ apiKey, model, prompt }) {
  const response = await fetch("https://api.x.ai/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      prompt,
      n: 1,
      response_format: "b64_json"
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "Grok не создал изображение.");
  }
  const picture = data.data && data.data[0];
  if (picture?.b64_json) return { imageBase64: picture.b64_json };
  if (picture?.url) return { imageUrl: picture.url };
  throw new Error("Grok вернул пустое изображение.");
}

async function transcribeAudio({ apiKey, model, filePath, mimeType }) {
  const fs = require("fs");
  const stat = fs.statSync(filePath);
  if (stat.size > 24 * 1024 * 1024) {
    throw new Error("Аудио для расшифровки слишком большое.");
  }
  const form = new FormData();
  form.append("model", model);
  form.append("language", "ru");
  form.append("file", new Blob([fs.readFileSync(filePath)], { type: mimeType || "audio/mpeg" }), "audio.mp3");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  let response;
  try {
    response = await fetch("https://api.x.ai/v1/stt", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey },
      body: form,
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Расшифровка речи превысила время ожидания.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "Grok не расшифровал аудио.");
  }
  return { text: data.text || data.transcript || "", timestamps: data.words || data.timestamps || [] };
}

module.exports = {
  name: "grok",
  async generateStrategy(ctx) {
    return responsesJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Ты маркетолог. Верни JSON со строками business, audience, advantages, problems, formats, sources на русском. Не выдумывай цены, отзывы и гарантии.",
      user: JSON.stringify({ brief: ctx.brief, dispute: ctx.dispute || "", previous: ctx.previous || null })
    });
  },
  async generateContentPlan(ctx) {
    return responsesJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Верни JSON {\"plan\":[...]} из 3 или 7 материалов. Каждый элемент: topic, goal, format (post|carousel|reel), awareness, thesis, cta, reelType (infographic|realistic|cartoon|talking_head).",
      user: JSON.stringify({ brief: ctx.brief, strategy: ctx.strategy, limit: ctx.limit })
    });
  },
  async generateMaterial(ctx) {
    return responsesJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Верни JSON {text, caption, slides:[{text}]}. Если format=post или reel — slides обязательно []. Если format=carousel — ровно 5 слайдов. Без выдуманных фактов.",
      user: JSON.stringify({ brief: ctx.brief, item: ctx.planItem, strategy: ctx.strategy })
    });
  },
  generateImage,
  async editImage() {
    throw new Error("Правка изображения Grok доступна отдельным методом /images/edits; в пилоте пока не включена.");
  },
  transcribeAudio,
  async researchSources() {
    return { sources: [] };
  }
};
