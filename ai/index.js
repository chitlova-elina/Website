const { config } = require("../lib/config");
const openai = require("./openai");
const grok = require("./grok");

function resolveProvider() {
  const preferred = String(config.ai.provider || "auto").toLowerCase();
  if (preferred === "openai" && config.ai.openaiKey) {
    return { adapter: openai, apiKey: config.ai.openaiKey, textModel: config.ai.openaiTextModel, imageModel: config.ai.openaiImageModel, sttModel: "" };
  }
  if (preferred === "grok" && config.ai.xaiKey) {
    return { adapter: grok, apiKey: config.ai.xaiKey, textModel: config.ai.xaiTextModel, imageModel: config.ai.xaiImageModel, sttModel: config.ai.xaiSttModel };
  }
  if (config.ai.openaiKey) {
    return { adapter: openai, apiKey: config.ai.openaiKey, textModel: config.ai.openaiTextModel, imageModel: config.ai.openaiImageModel, sttModel: "" };
  }
  if (config.ai.xaiKey) {
    return { adapter: grok, apiKey: config.ai.xaiKey, textModel: config.ai.xaiTextModel, imageModel: config.ai.xaiImageModel, sttModel: config.ai.xaiSttModel };
  }
  return null;
}

function unavailable(action) {
  const error = new Error(
    "AI не подключен. Добавьте OPENAI_API_KEY или XAI_API_KEY в .env / ai.local.json. Подписка на чат ChatGPT или Grok этот ключ не заменяет. Черновик сохранён."
  );
  error.code = "AI_UNAVAILABLE";
  error.action = action;
  throw error;
}

function ctx(extra) {
  const provider = resolveProvider();
  if (!provider) unavailable(extra?.action || "request");
  if (!config.liveAi && !config.demoMode) {
    const error = new Error("LIVE_AI_ENABLED=false. Включите живые запросы или DEMO_MODE для примеров.");
    error.code = "AI_DISABLED";
    throw error;
  }
  return { ...provider, ...extra };
}

function demoStrategy(brief) {
  const voice = String(brief.voiceText || "").trim();
  return {
    business: `По вашим данным это «${brief.name || "проект"}» в нише «${brief.niche || "не указана"}». Главное предложение: ${brief.offer || "ещё не описано"}.${voice ? " Устные пояснения учтены." : ""}`,
    audience: brief.audience || "Гипотеза для проверки: аудитория пока описана коротко — уточните, кому полезен продукт.",
    advantages: brief.offer ? `Акцент на конкретном предложении: ${brief.offer}.` : "Гипотеза для проверки: зафиксируйте одно отличие предложения.",
    problems: "Раскрываем понятные вопросы выбора и следующего шага без выдуманных страхов.",
    formats: "Рекомендуем микс: пост с фактом, карусель-объяснение, рилс из ваших фото или короткого видео.",
    sources: [
      brief.sources ? `Учитываем ссылки пользователя: ${brief.sources}` : "Опираемся на бриф.",
      voice ? `Голосовые пояснения: ${voice}` : "",
      brief.extra ? `Дополнительно: ${brief.extra}` : ""
    ].filter(Boolean).join(" "),
    demo: true
  };
}

function demoPlan(limit) {
  const base = [
    { topic: "Знакомая ситуация клиента", goal: "Показать проблему", format: "post", awareness: "Не осознаёт проблему", thesis: "Короткий узнаваемый эпизод", cta: "Сохранить пост" },
    { topic: "Как выбрать решение", goal: "Объяснить критерии", format: "carousel", awareness: "Рассматривает решения", thesis: "Пять понятных шагов", cta: "Написать нам", slidesHint: 5 },
    { topic: "Как выглядит результат", goal: "Показать продукт", format: "post", awareness: "Знает продукт", thesis: "Факт из брифа без прикрас", cta: "Записаться", reelType: "photos" }
  ];
  if (limit >= 7) {
    return base.concat([
      { topic: "Разбор ошибки", goal: "Углубить понимание", format: "post", awareness: "Осознаёт проблему", thesis: "Одна частая ошибка", cta: "Прочитать" },
      { topic: "Сравнение вариантов", goal: "Помочь выбрать", format: "carousel", awareness: "Рассматривает решения", thesis: "Критерии без чужих кейсов", cta: "Спросить" },
      { topic: "Демонстрация работы", goal: "Показать процесс", format: "reel", awareness: "Знает продукт", thesis: "Короткий процесс", cta: "Написать", reelType: "realistic", reelDuration: 15 },
      { topic: "Как обратиться", goal: "Снять трение", format: "reel", awareness: "Готов купить", thesis: "Точный следующий шаг", cta: "Связаться", reelType: "talking_head", reelDuration: 15 }
    ]).slice(0, 7);
  }
  return base.slice(0, limit).map((item) => ({ ...item, demo: true }));
}

async function generateStrategy(input) {
  if (!resolveProvider() || !config.liveAi) {
    if (config.demoMode) return demoStrategy(input.brief || {});
    unavailable("generateStrategy");
  }
  const provider = ctx({ action: "generateStrategy" });
  const result = await provider.adapter.generateStrategy({
    apiKey: provider.apiKey,
    textModel: provider.textModel,
    brief: input.brief,
    dispute: input.dispute,
    previous: input.previous
  });
  return { ...result, demo: false, provider: provider.adapter.name };
}

async function generateContentPlan(input) {
  const limit = input.limit || 3;
  if (!resolveProvider() || !config.liveAi) {
    if (config.demoMode) return { plan: demoPlan(limit) };
    unavailable("generateContentPlan");
  }
  const provider = ctx({ action: "generateContentPlan" });
  const result = await provider.adapter.generateContentPlan({
    apiKey: provider.apiKey,
    textModel: provider.textModel,
    brief: input.brief,
    strategy: input.strategy,
    limit
  });
  const plan = Array.isArray(result.plan) ? result.plan.slice(0, limit) : [];
  return { plan, provider: provider.adapter.name };
}

async function generateMaterial(input) {
  if (!resolveProvider() || !config.liveAi) {
    if (config.demoMode) {
      const item = input.planItem || {};
      return {
        text: `${item.thesis || item.topic || "Материал"}. ${input.brief?.offer || ""}`.trim(),
        caption: item.cta || input.brief?.cta || "",
        slides: item.format === "carousel"
          ? Array.from({ length: 5 }, (_, index) => ({ text: `Слайд ${index + 1}: ${item.thesis || item.topic}` }))
          : [],
        demo: true
      };
    }
    unavailable("generateMaterial");
  }
  const provider = ctx({ action: "generateMaterial" });
  const result = await provider.adapter.generateMaterial({
    apiKey: provider.apiKey,
    textModel: provider.textModel,
    brief: input.brief,
    strategy: input.strategy,
    planItem: input.planItem
  });
  const format = input.planItem?.format || "post";
  const slides = format === "carousel"
    ? (Array.isArray(result.slides) ? result.slides.slice(0, 5) : [])
    : [];
  return { ...result, slides, demo: false, provider: provider.adapter.name };
}

async function generateImage(input) {
  if (!resolveProvider() || !config.liveAi) {
    if (config.demoMode) return { demo: true, imageUrl: "" };
    unavailable("generateImage");
  }
  const provider = ctx({ action: "generateImage" });
  return provider.adapter.generateImage({
    apiKey: provider.apiKey,
    model: provider.imageModel,
    prompt: input.prompt,
    size: input.size,
    quality: input.quality,
    background: input.background,
    outputFormat: input.outputFormat
  });
}

async function editImage(input) {
  if (!resolveProvider() || !config.liveAi) {
    unavailable("editImage");
  }
  const provider = ctx({ action: "editImage" });
  if (!provider.adapter.editImage) {
    throw new Error("Правка изображения у текущего провайдера недоступна.");
  }
  return provider.adapter.editImage({
    apiKey: provider.apiKey,
    model: provider.imageModel,
    prompt: input.prompt,
    filePath: input.filePath,
    mimeType: input.mimeType
  });
}

async function transcribeAudio(input) {
  const provider = resolveProvider();
  if (!provider || !config.liveAi) {
    const error = new Error("Распознавание речи не подключено. Сохраните смысл текстом.");
    error.code = "STT_UNAVAILABLE";
    throw error;
  }
  if (!provider.adapter.transcribeAudio) throw new Error("У текущего провайдера нет распознавания речи.");
  return provider.adapter.transcribeAudio({
    apiKey: provider.apiKey,
    model: provider.sttModel || "whisper-1",
    filePath: input.filePath,
    mimeType: input.mimeType
  });
}

const SUPPORT_SYSTEM = `Ты iBot сервиса «Неделя» — помощник по контенту для соцсетей.
Говори по-русски, коротко и по делу, дружелюбно, без канцелярита.
Помогай с идеями постов, каруселей, рилсов, заголовков, хуков, структуры недели, тона и оффера.
Не выдумывай факты о бизнесе клиента, цены, отзывы и гарантии — если данных мало, задай 1–2 уточняющих вопроса.
Не обещай публикацию в соцсети от имени сервиса и не выдавай себя за живого человека Элину.
Если нужен индивидуальный разбор стратегии или сложный кейс — мягко предложи написать Элине Читловой в Telegram/MAX.
Сервис «Неделя» помогает собрать посты, карусели и рилсы на неделю.`;

async function supportChat(input) {
  if (!config.liveAi) {
    const error = new Error("Живой чат пока выключен. Включите LIVE_AI_ENABLED=true и добавьте OPENAI_API_KEY.");
    error.code = "AI_DISABLED";
    throw error;
  }
  if (!config.ai.openaiKey || !openai.chatText) {
    const error = new Error("Для iBot нужен OPENAI_API_KEY — чат идёт через актуальную модель ChatGPT.");
    error.code = "AI_UNAVAILABLE";
    throw error;
  }
  const message = String(input.message || "").trim().slice(0, 2000);
  if (!message) throw new Error("Напишите вопрос.");
  const history = Array.isArray(input.history) ? input.history : [];
  const result = await openai.chatText({
    apiKey: config.ai.openaiKey,
    model: config.ai.openaiChatModel || "gpt-6.2-astra",
    system: SUPPORT_SYSTEM,
    messages: [...history, { role: "user", content: message }]
  });
  if (!result.text) throw new Error("Пустой ответ модели. Попробуйте ещё раз.");
  return {
    reply: result.text,
    model: result.model || config.ai.openaiChatModel
  };
}

module.exports = {
  resolveProvider,
  generateStrategy,
  generateContentPlan,
  generateMaterial,
  generateImage,
  editImage,
  transcribeAudio,
  supportChat,
  demoStrategy,
  demoPlan
};
