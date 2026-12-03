async function chatJson({ apiKey, model, system, user }) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user }
      ]
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "OpenAI не приняла текстовый запрос.");
  }
  return JSON.parse(data.choices[0].message.content);
}

async function generateImage({ apiKey, model, prompt }) {
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      prompt,
      n: 1,
      size: "1024x1024"
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "OpenAI не создала изображение.");
  }
  const picture = data.data && data.data[0];
  if (picture?.b64_json) return { imageBase64: picture.b64_json };
  if (picture?.url) return { imageUrl: picture.url };
  throw new Error("OpenAI вернула пустое изображение.");
}

async function transcribeAudio({ apiKey, filePath, mimeType }) {
  const fs = require("fs");
  const buffer = fs.readFileSync(filePath);
  const ext = mimeType && mimeType.includes("mp4") ? "mp4" : mimeType && mimeType.includes("mpeg") ? "mp3" : "webm";
  const form = new FormData();
  form.append("model", "whisper-1");
  form.append("language", "ru");
  form.append("file", new Blob([buffer], { type: mimeType || "audio/webm" }), "voice." + ext);
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey },
    body: form
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "OpenAI не расшифровала аудио.");
  }
  return { text: data.text || "", timestamps: [] };
}

module.exports = {
  name: "openai",
  async generateStrategy(ctx) {
    return chatJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Ты маркетолог. Верни JSON со строками business, audience, advantages, problems, formats, sources на русском. Не выдумывай цены, отзывы и гарантии.",
      user: JSON.stringify({ brief: ctx.brief, dispute: ctx.dispute || "", previous: ctx.previous || null })
    });
  },
  async generateContentPlan(ctx) {
    return chatJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Верни JSON {\"plan\":[...]} из 3 или 7 материалов. Каждый элемент: topic, goal, format (post|carousel|reel), awareness, thesis, cta, reelType. Не обещай факты вне брифа.",
      user: JSON.stringify({ brief: ctx.brief, strategy: ctx.strategy, limit: ctx.limit })
    });
  },
  async generateMaterial(ctx) {
    return chatJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Верни JSON {text, caption, slides:[{text}]}. Для post slides пустой или из 1. Для carousel 5 слайдов. Без выдуманных фактов.",
      user: JSON.stringify({ brief: ctx.brief, item: ctx.planItem, strategy: ctx.strategy })
    });
  },
  generateImage,
  async editImage() {
    throw new Error("Правка изображения OpenAI пока не подключена в пилоте.");
  },
  transcribeAudio,
  async researchSources() {
    return { sources: [] };
  }
};
