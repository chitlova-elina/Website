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

async function chatText({ apiKey, model, system, messages }) {
  const safeMessages = (messages || [])
    .filter((item) => item && (item.role === "user" || item.role === "assistant") && String(item.content || "").trim())
    .slice(-12)
    .map((item) => ({
      role: item.role,
      content: String(item.content).slice(0, 4000)
    }));
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        ...safeMessages
      ]
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "OpenAI не ответила в чате.");
  }
  return {
    text: String(data.choices?.[0]?.message?.content || "").trim(),
    model: data.model || model
  };
}

function pickImage(data) {
  const picture = data.data && data.data[0];
  if (picture?.b64_json) return { imageBase64: picture.b64_json };
  if (picture?.url) return { imageUrl: picture.url };
  throw new Error("OpenAI вернула пустое изображение.");
}

async function generateImage({
  apiKey,
  model,
  prompt,
  size = "1024x1024",
  quality = "medium",
  background,
  outputFormat
}) {
  const body = {
    model: model || "gpt-image-2.6-flare",
    prompt,
    n: 1,
    size: size || "1024x1024",
    quality: quality || "medium"
  };
  // GPT Image: прозрачный PNG для предметных слоёв поверх видео
  if (background) body.background = background;
  if (outputFormat) body.output_format = outputFormat;

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) {
    // Повтор без новых полей, если модель/аккаунт их не принимает
    if (background || outputFormat) {
      const fallback = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: model || "gpt-image-2.6-flare",
          prompt: `${prompt}\n\nIMPORTANT: transparent background, PNG, isolated subject only.`,
          n: 1,
          size: size || "1024x1024",
          quality: quality || "medium"
        })
      });
      const fallbackData = await fallback.json();
      if (!fallback.ok) {
        throw new Error((fallbackData.error && fallbackData.error.message) || (data.error && data.error.message) || "OpenAI не создала изображение.");
      }
      return pickImage(fallbackData);
    }
    throw new Error((data.error && data.error.message) || "OpenAI не создала изображение.");
  }
  return pickImage(data);
}

async function editImage({ apiKey, model, prompt, filePath, mimeType }) {
  const fs = require("fs");
  const path = require("path");
  const buffer = fs.readFileSync(filePath);
  const type = mimeType || "image/png";
  const ext = type.includes("jpeg") || type.includes("jpg")
    ? "jpg"
    : type.includes("webp")
      ? "webp"
      : path.extname(filePath).replace(".", "") || "png";
  const form = new FormData();
  form.append("model", model || "gpt-image-2.6-flare");
  form.append("prompt", prompt);
  form.append("n", "1");
  form.append("size", "1024x1024");
  form.append("image", new Blob([buffer], { type }), `source.${ext}`);
  const response = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey },
    body: form
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error((data.error && data.error.message) || "OpenAI не исправила изображение.");
  }
  return pickImage(data);
}

async function transcribeAudio({ apiKey, filePath, mimeType }) {
  const fs = require("fs");
  const stat = fs.statSync(filePath);
  if (stat.size > 24 * 1024 * 1024) {
    throw new Error("Аудио для расшифровки слишком большое. Сожмите ролик или сократите кусок.");
  }
  const buffer = fs.readFileSync(filePath);
  const type = String(mimeType || "");
  const ext = type.includes("mpeg") || type.includes("mp3")
    ? "mp3"
    : type.includes("mp4")
      ? "mp4"
      : type.includes("wav")
        ? "wav"
        : "webm";
  const form = new FormData();
  form.append("model", "whisper-1");
  form.append("language", "ru");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("timestamp_granularities[]", "segment");
  form.append("file", new Blob([buffer], { type: mimeType || "audio/mpeg" }), "voice." + ext);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  let response;
  try {
    response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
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
    throw new Error((data.error && data.error.message) || "OpenAI не расшифровала аудио.");
  }
  const segments = Array.isArray(data.segments)
    ? data.segments.map((item) => ({
      start: Number(item.start) || 0,
      end: Number(item.end) || 0,
      text: String(item.text || "").trim()
    })).filter((item) => item.text)
    : [];
  const words = Array.isArray(data.words)
    ? data.words.map((item, index) => ({
      id: `w${index + 1}`,
      text: String(item.word || item.text || "").trim(),
      startMs: Math.round((Number(item.start) || 0) * 1000),
      endMs: Math.round((Number(item.end) || Number(item.start) || 0) * 1000)
    })).filter((item) => item.text)
    : [];
  return { text: data.text || "", segments, words, timestamps: segments };
}

module.exports = {
  name: "openai",
  chatJson,
  chatText,
  async generateStrategy(ctx) {
    return chatJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Ты маркетолог. Верни JSON со строками business, audience, advantages, problems, formats, sources на русском. Учитывай все поля брифа, включая voiceText (расшифровка голоса клиента) и extra. Не выдумывай цены, отзывы и гарантии.",
      user: JSON.stringify({ brief: ctx.brief, dispute: ctx.dispute || "", previous: ctx.previous || null })
    });
  },
  async generateContentPlan(ctx) {
    return chatJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Верни JSON {\"plan\":[...]} из 3 или 7 материалов. Каждый элемент: topic, goal, format (post|carousel|reel), awareness, thesis, cta, reelType (infographic|realistic|cartoon|talking_head). Учитывай voiceText и extra из брифа. Не обещай факты вне брифа.",
      user: JSON.stringify({ brief: ctx.brief, strategy: ctx.strategy, limit: ctx.limit })
    });
  },
  async generateMaterial(ctx) {
    return chatJson({
      apiKey: ctx.apiKey,
      model: ctx.textModel,
      system: "Верни JSON {text, caption, slides:[{text}]}. Если format=post или reel — slides обязательно []. Если format=carousel — ровно 5 слайдов с текстом. Учитывай voiceText и extra из брифа. Без выдуманных фактов.",
      user: JSON.stringify({ brief: ctx.brief, item: ctx.planItem, strategy: ctx.strategy })
    });
  },
  generateImage,
  editImage,
  transcribeAudio,
  async researchSources() {
    return { sources: [] };
  }
};
