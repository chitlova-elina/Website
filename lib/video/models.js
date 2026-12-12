const { config } = require("../config");

const FORMATS = {
  infographic: {
    id: "infographic",
    title: "Инфографика",
    needsVideoProvider: false,
    needsClips: false,
    stylePreset: null
  },
  realistic: {
    id: "realistic",
    title: "Реалистичное видео",
    needsVideoProvider: true,
    needsClips: false,
    stylePreset: "realistic",
    // Включаем после публикации: нужен RUNWAY_API_KEY и тесты качества.
    enabledInUi: false
  },
  cartoon: {
    id: "cartoon",
    title: "Мультик",
    needsVideoProvider: true,
    needsClips: false,
    stylePreset: "cartoon",
    enabledInUi: false
  },
  talking_head: {
    id: "talking_head",
    title: "Говорящая голова",
    needsVideoProvider: false,
    needsClips: true,
    stylePreset: null,
    enabledInUi: true
  }
};

// defaults for formats without explicit flag
Object.values(FORMATS).forEach((item) => {
  if (typeof item.enabledInUi !== "boolean") item.enabledInUi = true;
});

function getFormat(id) {
  return FORMATS[id] || null;
}

function listPublicFormats() {
  return Object.values(FORMATS)
    .filter((item) => item.enabledInUi !== false)
    .map((item) => ({
      id: item.id,
      title: item.title,
      needsClips: item.needsClips,
      needsVideoProvider: item.needsVideoProvider,
      available: item.needsVideoProvider ? isVideoProviderReady() : true
    }));
}

function isVideoProviderReady() {
  return !!(config.video.enabled && config.video.runwayApiKey);
}

function resolveEngine(formatId) {
  const format = getFormat(formatId);
  if (!format) return null;
  if (!format.needsVideoProvider) {
    return { provider: "local", model: "ffmpeg", stylePreset: format.stylePreset };
  }
  if (!isVideoProviderReady()) return null;
  return {
    provider: "runway",
    model: config.video.runwayModel,
    stylePreset: format.stylePreset,
    usdPerSecond: 0.05
  };
}

function estimateCostUsd(formatId, durationSec) {
  const format = getFormat(formatId);
  if (!format) {
    return { estimatedCostUsd: 0, currency: "USD", note: "Неизвестный формат", unavailable: true };
  }
  if (format.needsVideoProvider && !isVideoProviderReady()) {
    return {
      estimatedCostUsd: 0,
      currency: "USD",
      unavailable: true,
      note: "Видеогенерация недоступна: задайте RUNWAY_API_KEY на сервере."
    };
  }
  const engine = resolveEngine(formatId);
  if (!engine || engine.provider === "local") {
    return { estimatedCostUsd: 0, currency: "USD", note: "Без внешнего video API" };
  }
  const seconds = Math.min(Math.max(Number(durationSec) || 15, 3), config.video.maxSeconds);
  const scenes = Math.max(1, Math.ceil(seconds / 4));
  const billable = scenes * 4;
  const estimated = Number((billable * (engine.usdPerSecond || 0.05)).toFixed(2));
  return {
    estimatedCostUsd: estimated,
    currency: "USD",
    scenes,
    billableSeconds: billable,
    capped: estimated > config.video.costCapUsd,
    costCapUsd: config.video.costCapUsd,
    note: "Оценка внешнего video API. Финальная сумма зависит от числа сцен и повторов."
  };
}

module.exports = {
  FORMATS,
  getFormat,
  listPublicFormats,
  isVideoProviderReady,
  resolveEngine,
  estimateCostUsd
};
