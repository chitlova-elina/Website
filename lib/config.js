const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

function loadEnvFile() {
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return;
  fs.readFileSync(envPath, "utf8").split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const index = trimmed.indexOf("=");
    if (index < 0) return;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  });
}

loadEnvFile();

function readJson(name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
  } catch (error) {
    return {};
  }
}

const aiLocal = readJson("ai.local.json");
const yooLocal = readJson("yookassa.local.json");

const config = {
  root,
  port: Number(process.env.PORT || 8756),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || "http://127.0.0.1:8756",
  sessionSecret: process.env.SESSION_SECRET || "nedelya-dev-secret",
  demoMode: String(process.env.DEMO_MODE || "true") === "true",
  liveAi: String(process.env.LIVE_AI_ENABLED || "false") === "true",
  pilotMode: String(process.env.PILOT_MODE || "true") === "true",
  devAuthCodes: String(process.env.DEV_AUTH_CODES || "true") === "true",
  paymentsEnabled: String(process.env.PAYMENTS_ENABLED || "false") === "true",
  renewalsEnabled: String(process.env.ENABLE_RENEWALS || "false") === "true",
  contentTtlHours: Number(process.env.CONTENT_TTL_HOURS || 72),
  storagePath: path.resolve(root, process.env.STORAGE_PATH || "./data/media"),
  dataPath: path.join(root, "data"),
  ai: {
    provider: process.env.AI_PROVIDER || "auto",
    openaiKey: process.env.OPENAI_API_KEY || aiLocal.apiKey || "",
    openaiTextModel: process.env.OPENAI_TEXT_MODEL || aiLocal.textModel || "gpt-4.1-mini",
    openaiChatModel: process.env.OPENAI_CHAT_MODEL || aiLocal.chatModel || "gpt-6.2-astra",
    openaiImageModel: process.env.OPENAI_IMAGE_MODEL || aiLocal.imageModel || "gpt-image-2.6-flare",
    xaiKey: process.env.XAI_API_KEY || aiLocal.xaiApiKey || "",
    xaiTextModel: process.env.XAI_TEXT_MODEL || "grok-4.7",
    xaiImageModel: process.env.XAI_IMAGE_MODEL || "grok-imagine-image-2.0",
    xaiSttModel: process.env.XAI_STT_MODEL || "grok-voice-transcribe-2.0"
  },
  yookassa: {
    shopId: process.env.YOOKASSA_SHOP_ID || yooLocal.shopId || "",
    secretKey: process.env.YOOKASSA_SECRET_KEY || yooLocal.secretKey || "",
    sum: process.env.YOOKASSA_WEEK_SUM || yooLocal.sum || "500.00",
    title: yooLocal.title || "Неделя — пакет 7 материалов"
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || "",
    password: process.env.SMTP_PASSWORD || "",
    from: process.env.SMTP_FROM || ""
  },
  limits: {
    freeMaterials: 3,
    weekMaterials: 7,
    maxAiRequestsPerDay: Number(process.env.MAX_AI_REQUESTS_PER_DAY || 20),
    renderTimeoutMs: Number(process.env.RENDER_TIMEOUT_MS || 1800000),
    maxGlobalQueuedJobs: Number(process.env.MAX_GLOBAL_QUEUED_JOBS || 20),
    renderRebuilds: Number(process.env.RENDER_REBUILDS_PER_MATERIAL || 2)
  },
  video: {
    enabled: String(process.env.VIDEO_ENABLED || "true") === "true",
    maxSeconds: Number(process.env.VIDEO_MAX_SECONDS || 30),
    maxScenes: Number(process.env.VIDEO_MAX_SCENES || 6),
    costCapUsd: Number(process.env.VIDEO_COST_CAP_USD || 4),
    // Официальное имя SDK: RUNWAYML_API_SECRET. RUNWAY_API_KEY оставлен для совместимости.
    runwayApiKey:
      process.env.RUNWAYML_API_SECRET ||
      process.env.RUNWAY_API_KEY ||
      aiLocal.runwayApiKey ||
      aiLocal.runwaymlApiSecret ||
      "",
    runwayModel: process.env.RUNWAY_IMAGE_TO_VIDEO_MODEL || "gen4_turbo",
    runwayBaseUrl: process.env.RUNWAY_API_BASE || "https://api.dev.runwayml.com/v1",
    // Готовый MP4 вместо платной генерации B-roll (локальная приёмка).
    brollFixture: process.env.BROLL_FIXTURE || aiLocal.brollFixture || ""
  }
};

module.exports = { config, root, readJson };
