/**
 * Каталог шаблонов смысловой инфографики (Nedelya-Montage-v2).
 */

const TEMPLATE_CATALOG = {
  event_audience: {
    id: "event_audience",
    structure: "Экран/событие, аудитория, небольшой эмоциональный акцент",
    engine: "hyperframes",
    templateVersion: "1"
  },
  send_or_spread: {
    id: "send_or_spread",
    structure: "Центральный объект → сообщения/получатели",
    engine: "hyperframes",
    templateVersion: "1"
  },
  calendar_confirmation: {
    id: "calendar_confirmation",
    structure: "Календарь, произнесённый месяц/дата, отметка",
    engine: "hyperframes",
    templateVersion: "1"
  },
  item_fan: {
    id: "item_fan",
    structure: "2–5 карточек, последовательный акцент, число",
    engine: "hyperframes",
    templateVersion: "1"
  },
  process_steps: {
    id: "process_steps",
    structure: "Входной материал → инструмент/действие → результат",
    engine: "hyperframes",
    templateVersion: "1"
  },
  object_status: {
    id: "object_status",
    structure: "Главный объект + подтверждение готовности",
    engine: "hyperframes",
    templateVersion: "1"
  },
  comparison_pair: {
    id: "comparison_pair",
    structure: "Два сопоставимых объекта, различия",
    engine: "hyperframes",
    templateVersion: "1"
  },
  metric_counter: {
    id: "metric_counter",
    structure: "Значение, единица, оговорка «до/около», счётчик",
    engine: "hyperframes",
    templateVersion: "1"
  },
  focus_frame: {
    id: "focus_frame",
    structure: "Рамка внимания / открытие или закрытие истории",
    engine: "hyperframes",
    templateVersion: "1"
  },
  speaker_only: {
    id: "speaker_only",
    structure: "Сознательно без новой графики — акцент на спикере",
    engine: "none",
    templateVersion: "1"
  },
  broll_cutaway: {
    id: "broll_cutaway",
    structure: "Реальная видеоперебивка с продолжением речи",
    engine: "remotion",
    templateVersion: "1"
  }
};

const KNOWN_TEMPLATE_IDS = Object.keys(TEMPLATE_CATALOG);

function getTemplate(templateId) {
  return TEMPLATE_CATALOG[templateId] || null;
}

function assertKnownTemplate(templateId) {
  if (!TEMPLATE_CATALOG[templateId]) {
    throw new Error(`Неизвестный templateId: ${templateId}`);
  }
  return TEMPLATE_CATALOG[templateId];
}

module.exports = {
  TEMPLATE_CATALOG,
  KNOWN_TEMPLATE_IDS,
  getTemplate,
  assertKnownTemplate
};
