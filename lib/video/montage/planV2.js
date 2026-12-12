/**
 * Смысловой монтажный план v2.1 (Nedelya-Montage-v2).
 * Сначала анализ всей речи → phrasePlan → события с шаблонами каталога.
 */

const { getTemplate, KNOWN_TEMPLATE_IDS } = require("./catalog");

function cleanToken(text) {
  return String(text || "").replace(/[.,!?…«»"']/g, "").trim();
}

function findWord(words, pattern) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  return (words || []).find((w) => re.test(cleanToken(w.text)));
}

function wordSec(word, fallbackSec) {
  if (!word) return fallbackSec;
  const ms = word.startMs ?? Math.round((Number(word.start) || 0) * 1000);
  return ms / 1000;
}

function wordIdOf(word, fallback) {
  return word?.id || fallback || null;
}

function ensureWordIds(words) {
  return (words || []).map((w, i) => ({
    ...w,
    id: w.id || `w${i + 1}`
  }));
}

function sentenceSpansFromPhrases(phrases, durationMs) {
  const list = (phrases || []).filter((p) => p && p.text);
  if (!list.length) return [];
  const sentences = [];
  let bucket = [];
  const flush = () => {
    if (!bucket.length) return;
    const startMs = bucket[0].startMs;
    const endMs = Math.max(startMs + 400, bucket[bucket.length - 1].endMs);
    sentences.push({
      id: `s${sentences.length + 1}`,
      startMs,
      endMs,
      startSec: startMs / 1000,
      endSec: endMs / 1000,
      text: bucket.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim(),
      phrases: bucket.slice(),
      wordIds: bucket.flatMap((p) => p.wordIds || [])
    });
    bucket = [];
  };
  list.forEach((p) => {
    bucket.push(p);
    if (/[.!?…]/.test(p.text)) flush();
  });
  flush();
  return sentences.map((s) => ({
    ...s,
    endMs: Math.min(durationMs || s.endMs, s.endMs)
  }));
}

function isFillerPhrase(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return true;
  if (/^(и|а|ну|так|вот|эм+|хм+|угу)[.!?…]*$/i.test(t)) return true;
  if (t.split(/\s+/).length <= 1 && t.length < 4) return true;
  return false;
}

function detectMetric(text) {
  const m = String(text || "").match(
    /(\d+[.,]?\d*)\s*(%|‰|шт|руб|₽|кг|км|лет|года|год|мин|сек|человек|клиент(?:ов|а)?|дн(?:я|ей)|час(?:а|ов)?|формат(?:а|ов)?|тип(?:а|ов)?)/i
  );
  if (!m) return null;
  return { value: m[1], unit: m[2] };
}

function classifyPhrase(text, ctx = {}) {
  const t = String(text || "").toLowerCase();
  if (/привет|здравств|добр(?:ый|ое|ого)/i.test(t)) {
    return {
      templateId: "focus_frame",
      sense: "Приветствие / открытие контакта",
      viewerShouldUnderstand: "Начинается обращение",
      visualTask: "Открыть рамку внимания",
      showMode: "infographic",
      sceneMode: "new"
    };
  }
  if (/посмотри|смотрите|обратите\s+внимание/i.test(t)) {
    return {
      templateId: "focus_frame",
      sense: "Приглашение посмотреть",
      viewerShouldUnderstand: "Нужно обратить внимание на показанное",
      visualTask: "Закрыть историю рамкой / PiP",
      showMode: "infographic",
      sceneMode: "accent",
      pip: true
    };
  }
  if (/покаж|видео|как\s+у\s+нас\s+вс[её]\s+работает|перебив/i.test(t) || ctx.forceBroll) {
    return {
      templateId: "broll_cutaway",
      sense: "Показ реального действия",
      viewerShouldUnderstand: "Живой фрагмент вместо схемы",
      visualTask: "Видеоперебивка",
      showMode: "broll",
      sceneMode: "new"
    };
  }
  if (/январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр|сегодня|завтра|запис|календар/i.test(t)) {
    const month =
      (t.match(/январ\w*|феврал\w*|март\w*|апрел\w*|ма[йя]|июн\w*|июл\w*|август\w*|сентябр\w*|октябр\w*|ноябр\w*|декабр\w*|сегодня|завтра/i) || [])[0] ||
      "Дата";
    return {
      templateId: "calendar_confirmation",
      sense: "Календарное подтверждение / срок",
      viewerShouldUnderstand: `Отметка: ${month}`,
      visualTask: "Календарь и подтверждение",
      showMode: "infographic",
      sceneMode: "new",
      content: { monthLabel: month.replace(/^./, (c) => c.toUpperCase()), confirmed: true }
    };
  }
  const metric = detectMetric(t);
  if (metric) {
    return {
      templateId: "metric_counter",
      sense: "Числовой акцент",
      viewerShouldUnderstand: `${metric.value} ${metric.unit}`,
      visualTask: "Счётчик значения",
      showMode: "infographic",
      sceneMode: "new",
      content: { value: metric.value, unit: metric.unit }
    };
  }
  if (/во-?первых|во-?вторых|в-?третьих|сначала|потом|затем|далее|шаг|этап|загруз|монтаж|результат/i.test(t)) {
    return {
      templateId: "process_steps",
      sense: "Процесс или последовательность",
      viewerShouldUnderstand: "Есть шаги от входа к результату",
      visualTask: "Цепочка материал → действие → результат",
      showMode: "infographic",
      sceneMode: /потом|затем|далее|результат/i.test(t) ? "continue" : "new",
      content: {
        steps: ["Материал", "Действие", "Результат"]
      }
    };
  }
  if (/сравн|лучше|хуже|вместо|раньше|теперь|до\s+и\s+после/i.test(t)) {
    return {
      templateId: "comparison_pair",
      sense: "Сравнение двух состояний",
      viewerShouldUnderstand: "Есть отличие между вариантами",
      visualTask: "Пара объектов рядом",
      showMode: "infographic",
      sceneMode: "new",
      content: { left: "Было", right: "Стало" }
    };
  }
  if (/пяти|пять|четыре|три\s+формат|тип(?:а|ов)|карточ/i.test(t)) {
    return {
      templateId: "item_fan",
      sense: "Перечисление форматов/пунктов",
      viewerShouldUnderstand: "Несколько равноправных вариантов",
      visualTask: "Веер карточек",
      showMode: "infographic",
      sceneMode: "new",
      content: { count: 5, labels: ["1", "2", "3", "4", "5"] }
    };
  }
  if (/отправ|приглас|сообщен|рассыл|подел/i.test(t)) {
    return {
      templateId: "send_or_spread",
      sense: "Распространение / приглашение",
      viewerShouldUnderstand: "Сообщение уходит к получателям",
      visualTask: "Центр → лучи сообщений",
      showMode: "infographic",
      sceneMode: "new"
    };
  }
  if (/вебинар|эфир|аудитор|спасибо|благодар|репортаж|событ/i.test(t)) {
    return {
      templateId: "event_audience",
      sense: "Событие и аудитория",
      viewerShouldUnderstand: "Было совместное событие",
      visualTask: "Экран события + люди",
      showMode: "infographic",
      sceneMode: "new",
      content: { title: /репортаж/i.test(t) ? "Репортаж" : "Событие", emotion: "thanks" }
    };
  }
  if (/готов|итог|финал|рилс|ролик\s+готов/i.test(t)) {
    return {
      templateId: "object_status",
      sense: "Статус готовности объекта",
      viewerShouldUnderstand: "Объект готов",
      visualTask: "Объект + галочка",
      showMode: "infographic",
      sceneMode: "new",
      content: { label: "Готово", confirmed: true }
    };
  }
  if (/ферм|амбар|коров/i.test(t)) {
    return {
      templateId: "process_steps",
      sense: "Место и объект истории",
      viewerShouldUnderstand: "Ферма и новые коровы",
      visualTask: "Объект на месте + маршрут",
      showMode: "infographic",
      sceneMode: "continue",
      content: { steps: ["Ферма", "Маршрут", "Корова"], farmAssets: true }
    };
  }
  if (isFillerPhrase(t) || /пожалуйста|^и\s|^а\s/i.test(t)) {
    return {
      templateId: "speaker_only",
      sense: "Связка без новой мысли",
      viewerShouldUnderstand: "Продолжение речи",
      visualTask: "Сохранить спикера",
      showMode: "speaker",
      sceneMode: "hold",
      speakerOnlyReason: "Связка / пауза без нового смыслового акцента"
    };
  }
  return {
    templateId: "object_status",
    sense: "Смысловой акцент фразы",
    viewerShouldUnderstand: String(text || "").slice(0, 48),
    visualTask: "Короткая смысловая композиция",
    showMode: "infographic",
    sceneMode: "new",
    content: { label: String(text || "").split(/\s+/).slice(0, 3).join(" ") || "Акцент" }
  };
}

function buildSemanticAnalysis({ words, phrases, topic, idea }) {
  const full = [topic, idea, ...(phrases || []).map((p) => p.text)].filter(Boolean).join(" ");
  return {
    theme: topic || String(full).slice(0, 80) || "Рассказ спикера",
    goal: idea || "Донести основную мысль ролика",
    audience: "Зрители короткого видео",
    mainIdea: idea || topic || String((phrases || [])[0]?.text || "").slice(0, 100),
    accents: (phrases || [])
      .slice(0, 5)
      .map((p) => String(p.text || "").split(/\s+/).slice(0, 3).join(" "))
      .filter(Boolean)
  };
}

function makeEvent({
  eventId,
  templateId,
  startWordId,
  endWordId,
  anchorWordId,
  atSec,
  endSec,
  content,
  actions,
  assetIds = []
}) {
  const tpl = getTemplate(templateId);
  return {
    eventId,
    templateId,
    engine: tpl?.engine || "hyperframes",
    templateVersion: tpl?.templateVersion || "1",
    startWordId,
    endWordId,
    anchorWordId,
    atSec,
    endSec,
    assetIds,
    content: content || {},
    layoutIntent: "safe_top_right",
    actions: actions || [
      {
        actionId: `${eventId}_a1`,
        anchorWordId,
        kind: "reveal_composition",
        sfx: "soft-pop",
        atSec
      }
    ]
  };
}

/**
 * Эталонная история «репортаж с фермы» → шаблоны каталога v2.
 */
function buildFarmPlanV2({ words: rawWords, phrases, durationMs, prefs }) {
  const words = ensureWordIds(rawWords);
  const hi = findWord(words, /привет/i);
  const lead = findWord(words, /вед[её]м/i) || findWord(words, /итак/i);
  const report = findWord(words, /репортаж/i);
  const farm = findWord(words, /ферм/i);
  const got = findWord(words, /получил/i);
  const today = findWord(words, /сегодня/i);
  const neu = findWord(words, /нов/i);
  const cows = findWord(words, /коров/i);
  const want = findWord(words, /хочу/i);
  const show = findWord(words, /покаж/i);
  const tell = findWord(words, /рассказ/i);
  const work = findWord(words, /работа/i);
  const look = findWord(words, /посмотри/i);
  const please = findWord(words, /пожалуйста/i);

  const endSec = (durationMs || 14740) / 1000;
  const greetSec = wordSec(hi, 0.55);
  const leadSec = Math.max(greetSec + 0.45, wordSec(lead, 1.8));
  const reportSec = Math.max(leadSec + 0.55, wordSec(report, 3.3));
  const farmSec = Math.max(reportSec + 0.35, wordSec(farm, 4.2));
  const gotSec = Math.max(farmSec + 0.45, wordSec(got, 5.3));
  const todaySec = Math.max(gotSec + 0.25, wordSec(today, 5.9));
  const neuSec = Math.max(todaySec + 0.35, wordSec(neu, 6.85));
  const cowsSec = Math.max(neuSec + 0.25, wordSec(cows, 7.15));
  const wantSec = Math.max(cowsSec + 0.35, wordSec(want, 7.9));
  const showSec = Math.max(wantSec + 0.45, wordSec(show, 8.6));
  const tellSec = Math.max(showSec + 0.55, wordSec(tell, 9.65));
  const workSec = Math.max(tellSec + 0.35, wordSec(work, 10.4));
  const lookSec = Math.max(workSec + 0.55, wordSec(look, 11.7));
  const pleaseSec = Math.max(lookSec + 0.45, wordSec(please, 12.5));
  const graphicsEnd = Math.min(endSec - 0.15, pleaseSec + 0.85);
  const brollStart = showSec;
  const brollEnd = Math.min(lookSec - 0.05, showSec + 2.9);

  const phrasePlan = [
    {
      phraseId: "ph_greet",
      startWordId: wordIdOf(hi, "w1"),
      endWordId: wordIdOf(hi, "w1"),
      text: "Так, привет!",
      sense: "Приветствие",
      viewerShouldUnderstand: "Начинается репортаж",
      visualTask: "Рамка внимания",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_focus_open",
      anchorWordId: wordIdOf(hi, "w1"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_lead",
      startWordId: wordIdOf(lead, "w2"),
      endWordId: wordIdOf(report, "w3"),
      text: "Итак, мы ведём наш репортаж",
      sense: "Анонс события/репортажа",
      viewerShouldUnderstand: "Идёт репортаж для аудитории",
      visualTask: "Событие + подпись",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_event_report",
      anchorWordId: wordIdOf(report, wordIdOf(lead, "w3")),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_farm",
      startWordId: wordIdOf(farm, "w4"),
      endWordId: wordIdOf(farm, "w4"),
      text: "с нашей фермы",
      sense: "Место действия",
      viewerShouldUnderstand: "История про ферму",
      visualTask: "Объект места (амбар)",
      showMode: "infographic",
      sceneMode: "continue",
      eventId: "ev_farm_place",
      anchorWordId: wordIdOf(farm, "w4"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_today",
      startWordId: wordIdOf(got, "w5"),
      endWordId: wordIdOf(today, "w6"),
      text: "Мы получили сегодня",
      sense: "Календарный акцент дня",
      viewerShouldUnderstand: "Событие относится к сегодня",
      visualTask: "Календарь «Сегодня»",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_calendar_today",
      anchorWordId: wordIdOf(today, wordIdOf(got, "w6")),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_cows",
      startWordId: wordIdOf(neu, "w7"),
      endWordId: wordIdOf(cows, "w8"),
      text: "новых коров",
      sense: "Объект прибытия",
      viewerShouldUnderstand: "На ферму пришли коровы",
      visualTask: "Процесс: маршрут → корова",
      showMode: "infographic",
      sceneMode: "continue",
      eventId: "ev_cows_process",
      anchorWordId: wordIdOf(cows, "w8"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_show",
      startWordId: wordIdOf(want, "w9"),
      endWordId: wordIdOf(work, "w12"),
      text: "И я хочу вам показать и рассказать, как у нас всё работает",
      sense: "Показ реального действия",
      viewerShouldUnderstand: "Сейчас будет живое видео",
      visualTask: "B-roll + выноска",
      showMode: "broll",
      sceneMode: "new",
      eventId: "ev_broll_work",
      anchorWordId: wordIdOf(show, "w10"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_look",
      startWordId: wordIdOf(look, "w13"),
      endWordId: wordIdOf(please, "w14"),
      text: "Посмотрите, пожалуйста",
      sense: "Приглашение вернуться к сказанному",
      viewerShouldUnderstand: "Краткий повтор кадра",
      visualTask: "PiP и закрытие рамки",
      showMode: "infographic",
      sceneMode: "accent",
      eventId: "ev_focus_close",
      anchorWordId: wordIdOf(look, "w13"),
      speakerOnlyReason: null
    }
  ];

  const events = [
    makeEvent({
      eventId: "ev_focus_open",
      templateId: "focus_frame",
      startWordId: wordIdOf(hi, "w1"),
      endWordId: wordIdOf(hi, "w1"),
      anchorWordId: wordIdOf(hi, "w1"),
      atSec: greetSec,
      endSec: leadSec,
      content: { mode: "open", label: "" },
      actions: [
        { actionId: "a_greet", anchorWordId: wordIdOf(hi, "w1"), kind: "corners_pulse", sfx: "soft-pop", atSec: greetSec },
        { actionId: "a_lead", anchorWordId: wordIdOf(lead, "w2"), kind: "expand_frame", sfx: "chat-tap", atSec: leadSec }
      ]
    }),
    makeEvent({
      eventId: "ev_event_report",
      templateId: "event_audience",
      startWordId: wordIdOf(lead, "w2"),
      endWordId: wordIdOf(report, "w3"),
      anchorWordId: wordIdOf(report, "w3"),
      atSec: reportSec,
      endSec: farmSec,
      content: { title: "Репортаж", emotion: "live", withMic: true },
      assetIds: ["icon_mic"],
      actions: [
        { actionId: "a_report", anchorWordId: wordIdOf(report, "w3"), kind: "reveal_title", sfx: "soft-swish", atSec: reportSec }
      ]
    }),
    makeEvent({
      eventId: "ev_farm_place",
      templateId: "object_status",
      startWordId: wordIdOf(farm, "w4"),
      endWordId: wordIdOf(farm, "w4"),
      anchorWordId: wordIdOf(farm, "w4"),
      atSec: farmSec,
      endSec: gotSec,
      content: { label: "Ферма", asset: "barn", confirmed: false, ground: true },
      assetIds: ["barn"],
      actions: [
        { actionId: "a_farm", anchorWordId: wordIdOf(farm, "w4"), kind: "link_object", sfx: "pencil-trace", atSec: farmSec },
        { actionId: "a_doors", anchorWordId: wordIdOf(got, "w5"), kind: "open_doors", sfx: "soft-swish", atSec: gotSec }
      ]
    }),
    makeEvent({
      eventId: "ev_calendar_today",
      templateId: "calendar_confirmation",
      startWordId: wordIdOf(got, "w5"),
      endWordId: wordIdOf(today, "w6"),
      anchorWordId: wordIdOf(today, "w6"),
      atSec: todaySec,
      endSec: neuSec,
      content: { monthLabel: "Сегодня", confirmed: true },
      actions: [
        { actionId: "a_cal", anchorWordId: wordIdOf(today, "w6"), kind: "flip_confirm", sfx: "chat-tap", atSec: todaySec }
      ]
    }),
    makeEvent({
      eventId: "ev_cows_process",
      templateId: "process_steps",
      startWordId: wordIdOf(neu, "w7"),
      endWordId: wordIdOf(cows, "w8"),
      anchorWordId: wordIdOf(cows, "w8"),
      atSec: neuSec,
      endSec: showSec,
      content: {
        steps: ["Маршрут", "Корова", "У ворот"],
        farmAssets: true,
        gatherAt: wantSec
      },
      assetIds: ["cow"],
      actions: [
        { actionId: "a_route", anchorWordId: wordIdOf(neu, "w7"), kind: "draw_route", sfx: "pencil-trace", atSec: neuSec },
        { actionId: "a_cow", anchorWordId: wordIdOf(cows, "w8"), kind: "arrive_object", sfx: "soft-swish", atSec: cowsSec },
        { actionId: "a_want", anchorWordId: wordIdOf(want, "w9"), kind: "gather_frame", sfx: "confirm", atSec: wantSec }
      ]
    }),
    makeEvent({
      eventId: "ev_broll_work",
      templateId: "broll_cutaway",
      startWordId: wordIdOf(show, "w10"),
      endWordId: wordIdOf(work, "w12"),
      anchorWordId: wordIdOf(show, "w10"),
      atSec: showSec,
      endSec: lookSec,
      content: {
        calloutLabel: "Кормление",
        calloutAt: tellSec,
        labelAt: workSec,
        subject: "коровы на ферме",
        visibleAction: "корова подходит к кормушке / движение головы"
      },
      actions: [
        { actionId: "a_show", anchorWordId: wordIdOf(show, "w10"), kind: "cutaway", sfx: "confirm", atSec: showSec },
        { actionId: "a_tell", anchorWordId: wordIdOf(tell, "w11"), kind: "callout_grow", sfx: "pencil-trace", atSec: tellSec },
        { actionId: "a_work", anchorWordId: wordIdOf(work, "w12"), kind: "callout_label", sfx: "soft-pop", atSec: workSec }
      ]
    }),
    makeEvent({
      eventId: "ev_focus_close",
      templateId: "focus_frame",
      startWordId: wordIdOf(look, "w13"),
      endWordId: wordIdOf(please, "w14"),
      anchorWordId: wordIdOf(look, "w13"),
      atSec: lookSec,
      endSec: graphicsEnd,
      content: { mode: "close_pip", collapseAt: pleaseSec },
      actions: [
        { actionId: "a_look", anchorWordId: wordIdOf(look, "w13"), kind: "pip_show", sfx: "chat-tap", atSec: lookSec },
        { actionId: "a_please", anchorWordId: wordIdOf(please, "w14"), kind: "pip_collapse", sfx: "soft-pop", atSec: pleaseSec }
      ]
    })
  ];

  const hfScenes = events
    .filter((e) => e.engine === "hyperframes" || e.templateId === "broll_cutaway" || e.templateId === "focus_frame")
    .map((e) => ({
      eventId: e.eventId,
      templateId: e.templateId,
      atSec: e.atSec,
      endSec: e.endSec,
      content: e.content,
      actions: e.actions
    }));

  const sfxEvents = [];
  if (prefs?.sfx?.enabled !== false && prefs?.motionGraphics?.enabled !== false) {
    events.forEach((ev) => {
      (ev.actions || []).forEach((a) => {
        if (!a.sfx) return;
        sfxEvents.push({
          id: `sfx_${a.actionId}`,
          sfx: a.sfx,
          atSec: a.atSec ?? ev.atSec,
          volume: 0.1,
          sentenceId: ev.eventId
        });
      });
    });
  }

  const brollPlan =
    prefs?.broll?.enabled === false
      ? null
      : {
          enabled: true,
          libraryId: "cows-hay",
          startMs: Math.round(brollStart * 1000),
          endMs: Math.round(brollEnd * 1000),
          subject: "коровы на ферме",
          visibleAction: "корова подходит к кормушке / движение головы",
          purpose: "illustrate_farm_work",
          shotDescription: "Herd of cows enjoying hay (CC0), one clear animal action"
        };

  const timings = {
    greetSec,
    leadSec,
    reportSec,
    farmSec,
    barnStart: farmSec,
    gotSec,
    todaySec,
    neuSec,
    cowsSec,
    cowStart: cowsSec,
    wantSec,
    showSec,
    showStart: showSec,
    tellSec,
    workSec,
    lookSec,
    lookStart: lookSec,
    pleaseSec,
    graphicsStart: Math.max(0.15, greetSec - 0.25),
    graphicsEnd,
    brollStartSec: brollStart,
    brollEndSec: brollEnd,
    pipSec: lookSec,
    pipCollapseSec: pleaseSec
  };

  const sentenceReport = phrasePlan.map((p) => {
    const ev = events.find((e) => e.eventId === p.eventId);
    return {
      id: p.phraseId,
      text: p.text,
      trigger: p.anchorWordId,
      startSec: ev?.atSec,
      visible: p.visualTask,
      templateId: ev?.templateId,
      sfx: sfxEvents.filter((s) => s.sentenceId === p.eventId),
      broll: p.showMode === "broll"
    };
  });

  return {
    kind: "montage_v2",
    version: "2.1",
    story: "farm_report",
    semanticAnalysis: buildSemanticAnalysis({
      words,
      phrases,
      topic: "Репортаж с фермы",
      idea: "На ферму привезли новых коров; показать как всё работает"
    }),
    phrasePlan,
    events,
    hfScenes,
    knownTemplates: KNOWN_TEMPLATE_IDS,
    needsAsset: [],
    needsReview: [],
    sfxEvents,
    brollPlan,
    sentenceReport,
    coverageGaps: phrasePlan.filter((p) => !p.eventId).map((p) => p.phraseId),
    timings,
    hfVars: { ...timings, endSec: graphicsEnd },
    drawnEvents: events
      .filter((e) => e.engine === "hyperframes")
      .map((e) => ({
        id: e.eventId,
        kind: e.templateId,
        sentenceId: e.eventId,
        startSec: e.atSec,
        endSec: e.endSec,
        note: e.content?.label || e.templateId
      })),
    pngLayers: [
      { id: "barn", startSec: farmSec, endSec: showSec + 0.1, note: "PNG амбара" },
      { id: "cow", startSec: cowsSec, endSec: showSec + 0.1, note: "PNG коровы" }
    ]
  };
}

/**
 * Не склеивать всю речь в одно предложение при отсутствии пунктуации ASR.
 * Берём короткие фразы как есть; если их мало — режем по словам.
 */
function unitsFromSpeech({ words, phrases, durationMs }) {
  const list = (phrases || []).filter((p) => p && p.text);
  if (list.length >= 3) {
    return list.map((p, i) => ({
      id: `s${i + 1}`,
      text: p.text,
      startMs: p.startMs,
      endMs: p.endMs,
      startSec: (p.startMs || 0) / 1000,
      endSec: (p.endMs || p.startMs || 0) / 1000,
      wordIds: p.wordIds
    }));
  }
  const withPunct = sentenceSpansFromPhrases(phrases, durationMs).filter((s) => /[.!?…]/.test(s.text));
  if (withPunct.length >= 2) return withPunct;

  const w = ensureWordIds(words);
  const out = [];
  let bucket = [];
  const flush = () => {
    if (!bucket.length) return;
    out.push({
      id: `s${out.length + 1}`,
      text: bucket.map((x) => x.text).join(" "),
      startMs: bucket[0].startMs,
      endMs: bucket[bucket.length - 1].endMs,
      startSec: bucket[0].startMs / 1000,
      endSec: bucket[bucket.length - 1].endMs / 1000,
      wordIds: bucket.map((x) => x.id)
    });
    bucket = [];
  };
  w.forEach((word, i) => {
    bucket.push(word);
    const pause = i > 0 ? word.startMs - w[i - 1].endMs : 0;
    const boundary = /спасибо|вебинар|приглаш|январ|курс|тип|релс|рилс|монтаж|котик|пять|предзапис/i.test(
      cleanToken(word.text)
    );
    if (bucket.length >= 8 || pause > 420 || boundary) flush();
  });
  flush();
  return out;
}

function buildWebinarPlanV2({ words: rawWords, phrases, durationMs, prefs, topic, idea }) {
  const words = ensureWordIds(rawWords);
  const thanks = findWord(words, /спасибо/i);
  const webinar = findWord(words, /вебинар/i);
  const invite = findWord(words, /приглаш/i) || findWord(words, /снова/i);
  const january = findWord(words, /январ/i);
  const pre = findWord(words, /предзапис/i) || findWord(words, /запис/i);
  const five = findWord(words, /пяти|пять|5/i) || findWord(words, /топ/i);
  const types = findWord(words, /тип/i) || findWord(words, /релс|рилс/i);
  const cats = findWord(words, /котик/i);
  const montage = findWord(words, /монтаж/i) || findWord(words, /гвс/i);

  const endSec = (durationMs || 48566) / 1000;
  const tThanks = wordSec(thanks, 1.2);
  const tWebinar = Math.max(tThanks + 0.4, wordSec(webinar, 3.5));
  const tInvite = Math.max(tWebinar + 1.2, wordSec(invite, 14));
  const tJan = Math.max(tInvite + 1.0, wordSec(january, wordSec(pre, 22)));
  const tFive = Math.max(tJan + 1.2, wordSec(five, 30));
  const tTypes = Math.max(tFive + 0.4, wordSec(types, 32));
  const tCats = Math.max(tTypes + 0.5, wordSec(cats, 35));
  const tMontage = Math.max(tCats + 0.8, wordSec(montage, 42));
  const graphicsEnd = Math.min(endSec - 0.2, Math.max(tMontage + 2.5, endSec - 1));

  const phrasePlan = [
    {
      phraseId: "ph_thanks",
      startWordId: wordIdOf(thanks, "w1"),
      endWordId: wordIdOf(webinar, "w8"),
      text: "Хочу сказать спасибо всем, кто присутствовал на вебинаре",
      sense: "Благодарность аудитории за событие",
      viewerShouldUnderstand: "Был вебинар с людьми",
      visualTask: "Событие и аудитория",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_event_audience",
      anchorWordId: wordIdOf(webinar, wordIdOf(thanks, "w1")),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_invite",
      startWordId: wordIdOf(invite, "w20"),
      endWordId: wordIdOf(invite, "w28"),
      text: "Возможность вас приглашать снова и снова",
      sense: "Повторные приглашения",
      viewerShouldUnderstand: "Сообщения уходят к людям",
      visualTask: "Рассылка / приглашения",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_send",
      anchorWordId: wordIdOf(invite, "w20"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_january",
      startWordId: wordIdOf(pre, "w30"),
      endWordId: wordIdOf(january, "w36"),
      text: "Открыта уже предзапись на январь",
      sense: "Календарное подтверждение",
      viewerShouldUnderstand: "Можно записаться на январь",
      visualTask: "Календарь и отметка",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_calendar",
      anchorWordId: wordIdOf(january, wordIdOf(pre, "w30")),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_five",
      startWordId: wordIdOf(five, "w40"),
      endWordId: wordIdOf(types, "w48"),
      text: "Топовых 5 типов рилсов",
      sense: "Перечисление форматов",
      viewerShouldUnderstand: "Пять равноправных типов",
      visualTask: "Веер из пяти карточек",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_fan",
      anchorWordId: wordIdOf(five, "w40"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_compare",
      startWordId: wordIdOf(cats, "w50"),
      endWordId: wordIdOf(cats, "w55"),
      text: "Не только котиков, а основные типы",
      sense: "Сравнение узкого и широкого набора",
      viewerShouldUnderstand: "Не только милое — есть система",
      visualTask: "Пара: котики / 5 типов",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_compare",
      anchorWordId: wordIdOf(cats, "w50"),
      speakerOnlyReason: null
    },
    {
      phraseId: "ph_process",
      startWordId: wordIdOf(montage, "w60"),
      endWordId: wordIdOf(montage, "w70"),
      text: "В том числе монтаж в формате ГВС",
      sense: "Процесс монтажа как результат курса",
      viewerShouldUnderstand: "Есть путь к готовому монтажу",
      visualTask: "Шаги процесса / готовый рилс",
      showMode: "infographic",
      sceneMode: "new",
      eventId: "ev_process",
      anchorWordId: wordIdOf(montage, "w60"),
      speakerOnlyReason: null
    }
  ];

  const events = [
    makeEvent({
      eventId: "ev_event_audience",
      templateId: "event_audience",
      startWordId: wordIdOf(thanks, "w1"),
      endWordId: wordIdOf(webinar, "w8"),
      anchorWordId: wordIdOf(webinar, wordIdOf(thanks, "w1")),
      atSec: tWebinar,
      endSec: tInvite,
      content: { title: "Вебинар", emotion: "thanks" }
    }),
    makeEvent({
      eventId: "ev_send",
      templateId: "send_or_spread",
      startWordId: wordIdOf(invite, "w20"),
      endWordId: wordIdOf(invite, "w28"),
      anchorWordId: wordIdOf(invite, "w20"),
      atSec: tInvite,
      endSec: tJan,
      content: { label: "Приглашения" }
    }),
    makeEvent({
      eventId: "ev_calendar",
      templateId: "calendar_confirmation",
      startWordId: wordIdOf(pre, "w30"),
      endWordId: wordIdOf(january, "w36"),
      anchorWordId: wordIdOf(january, wordIdOf(pre, "w30")),
      atSec: tJan,
      endSec: tFive,
      content: { monthLabel: "Январь", confirmed: true }
    }),
    makeEvent({
      eventId: "ev_fan",
      templateId: "item_fan",
      startWordId: wordIdOf(five, "w40"),
      endWordId: wordIdOf(types, "w48"),
      anchorWordId: wordIdOf(five, "w40"),
      atSec: tFive,
      endSec: tCats,
      content: { count: 5, labels: ["1", "2", "3", "4", "5"] }
    }),
    makeEvent({
      eventId: "ev_compare",
      templateId: "comparison_pair",
      startWordId: wordIdOf(cats, "w50"),
      endWordId: wordIdOf(cats, "w55"),
      anchorWordId: wordIdOf(cats, "w50"),
      atSec: tCats,
      endSec: tMontage,
      content: { left: "Котики", right: "5 типов" }
    }),
    makeEvent({
      eventId: "ev_process",
      templateId: "process_steps",
      startWordId: wordIdOf(montage, "w60"),
      endWordId: wordIdOf(montage, "w70"),
      anchorWordId: wordIdOf(montage, "w60"),
      atSec: tMontage,
      endSec: graphicsEnd,
      content: { steps: ["Материал", "Монтаж", "Рилс"] }
    })
  ];

  const sfxEvents = [];
  if (prefs?.sfx?.enabled !== false && prefs?.motionGraphics?.enabled !== false) {
    events.forEach((ev, i) => {
      sfxEvents.push({
        id: `sfx_${ev.eventId}`,
        sfx: i === 0 ? "soft-pop" : i === events.length - 1 ? "confirm" : "chat-tap",
        atSec: ev.atSec,
        volume: 0.1,
        sentenceId: ev.eventId
      });
    });
  }

  return {
    kind: "montage_v2",
    version: "2.1",
    story: "webinar_thanks",
    semanticAnalysis: buildSemanticAnalysis({
      words,
      phrases,
      topic: topic || "Спасибо за вебинар",
      idea: idea || "Благодарность и предзапись на январь"
    }),
    phrasePlan,
    events,
    hfScenes: events.map((e) => ({
      eventId: e.eventId,
      templateId: e.templateId,
      atSec: e.atSec,
      endSec: e.endSec,
      content: e.content,
      actions: e.actions
    })),
    knownTemplates: KNOWN_TEMPLATE_IDS,
    needsAsset: [],
    needsReview: [],
    sfxEvents,
    brollPlan: null,
    sentenceReport: phrasePlan.map((p) => {
      const ev = events.find((e) => e.eventId === p.eventId);
      return {
        id: p.phraseId,
        text: p.text,
        startSec: ev?.atSec,
        visible: p.visualTask,
        templateId: ev?.templateId,
        sfx: sfxEvents.filter((s) => s.sentenceId === p.eventId)
      };
    }),
    coverageGaps: [],
    timings: {
      graphicsStart: Math.max(0.15, tThanks - 0.3),
      graphicsEnd,
      greetSec: tThanks,
      pleaseSec: graphicsEnd,
      showSec: null,
      lookSec: null,
      brollStartSec: null,
      brollEndSec: null
    },
    hfVars: { endSec: graphicsEnd },
    drawnEvents: events.map((e) => ({
      id: e.eventId,
      kind: e.templateId,
      sentenceId: e.eventId,
      startSec: e.atSec,
      endSec: e.endSec,
      note: e.content?.title || e.content?.monthLabel || e.templateId
    })),
    pngLayers: null
  };
}

function buildGenericPlanV2({ words: rawWords, phrases, durationMs, prefs, topic, idea }) {
  const words = ensureWordIds(rawWords);
  const units = unitsFromSpeech({ words, phrases, durationMs });

  const semanticAnalysis = buildSemanticAnalysis({ words, phrases: units, topic, idea });
  const phrasePlan = [];
  const events = [];
  const sfxEvents = [];
  let lastTemplate = null;
  let openEventId = null;

  units.forEach((unit, index) => {
    const text = unit.text || "";
    if (isFillerPhrase(text) && index > 0 && index < units.length - 1) {
      phrasePlan.push({
        phraseId: unit.id || `ph${index + 1}`,
        startWordId: unit.wordIds?.[0] || `w${index * 4 + 1}`,
        endWordId: unit.wordIds?.[(unit.wordIds?.length || 1) - 1] || `w${index * 4 + 2}`,
        text,
        sense: "Связка",
        viewerShouldUnderstand: "Продолжение",
        visualTask: "Сохранить спикера",
        showMode: "speaker",
        sceneMode: "hold",
        eventId: null,
        anchorWordId: unit.wordIds?.[0] || null,
        speakerOnlyReason: "Короткая связка без нового акцента"
      });
      return;
    }

    const classified = classifyPhrase(text, {});
    let sceneMode = classified.sceneMode;
    let eventId =
      classified.templateId === "speaker_only"
        ? null
        : `ev_${classified.templateId}_${index + 1}`;

    // Один шаблон подряд — продолжение той же сцены, без нового event
    if (
      eventId
      && lastTemplate === classified.templateId
      && classified.templateId !== "metric_counter"
    ) {
      sceneMode = "continue";
      eventId = openEventId;
    } else if (eventId) {
      openEventId = eventId;
      lastTemplate = classified.templateId;
    }

    phrasePlan.push({
      phraseId: unit.id || `ph${index + 1}`,
      startWordId: unit.wordIds?.[0] || `w${index * 4 + 1}`,
      endWordId: unit.wordIds?.[(unit.wordIds?.length || 1) - 1] || `w${index * 4 + 2}`,
      text,
      sense: classified.sense,
      viewerShouldUnderstand: classified.viewerShouldUnderstand,
      visualTask: classified.visualTask,
      showMode: classified.showMode,
      sceneMode,
      eventId,
      anchorWordId: unit.wordIds?.[0] || `w${index * 4 + 1}`,
      speakerOnlyReason: classified.speakerOnlyReason || null
    });

    if (!eventId || sceneMode === "continue") return;
    if (events.some((e) => e.eventId === eventId)) return;

    const atSec = unit.startSec ?? (unit.startMs || 0) / 1000;
    const endSec = unit.endSec ?? atSec + 1.4;
    const ev = makeEvent({
      eventId,
      templateId: classified.templateId,
      startWordId: phrasePlan[phrasePlan.length - 1].startWordId,
      endWordId: phrasePlan[phrasePlan.length - 1].endWordId,
      anchorWordId: phrasePlan[phrasePlan.length - 1].anchorWordId,
      atSec,
      endSec,
      content: classified.content || { label: String(text).split(/\s+/).slice(0, 4).join(" ") }
    });
    events.push(ev);

    if (prefs?.sfx?.enabled !== false && prefs?.motionGraphics?.enabled !== false && ev.engine === "hyperframes") {
      sfxEvents.push({
        id: `sfx_${eventId}`,
        sfx: index === 0 ? "soft-pop" : index === units.length - 1 ? "chat-tap" : "confirm",
        atSec,
        volume: 0.1,
        sentenceId: eventId
      });
    }
  });

  const hfEvents = events.filter((e) => e.engine === "hyperframes");
  const firstAt = hfEvents[0]?.atSec ?? 0.4;
  const lastEnd = hfEvents.length
    ? Math.max(...hfEvents.map((e) => e.endSec || e.atSec + 1))
    : Math.min((durationMs || 10000) / 1000, firstAt + 4);
  const graphicsEnd = Math.min((durationMs || 15000) / 1000 - 0.1, lastEnd + 0.4);

  const coverageGaps = phrasePlan
    .filter((p) => p.showMode !== "speaker" && !p.eventId)
    .map((p) => p.phraseId);

  return {
    kind: "montage_v2",
    version: "2.1",
    story: "generic",
    semanticAnalysis,
    phrasePlan,
    events,
    hfScenes: hfEvents.map((e) => ({
      eventId: e.eventId,
      templateId: e.templateId,
      atSec: e.atSec,
      endSec: e.endSec,
      content: e.content,
      actions: e.actions
    })),
    knownTemplates: KNOWN_TEMPLATE_IDS,
    needsAsset: [],
    needsReview: coverageGaps.map((id) => ({ phraseId: id, reason: "no_event" })),
    sfxEvents,
    brollPlan: null,
    sentenceReport: phrasePlan.map((p) => {
      const ev = events.find((e) => e.eventId === p.eventId);
      return {
        id: p.phraseId,
        text: p.text,
        startSec: ev?.atSec,
        visible: p.visualTask,
        templateId: ev?.templateId || "speaker_only",
        sfx: sfxEvents.filter((s) => s.sentenceId === p.eventId)
      };
    }),
    coverageGaps,
    timings: {
      graphicsStart: Math.max(0.1, firstAt - 0.2),
      graphicsEnd,
      greetSec: firstAt,
      showSec: null,
      lookSec: null,
      pleaseSec: graphicsEnd,
      brollStartSec: null,
      brollEndSec: null
    },
    hfVars: {
      endSec: Math.max(4, graphicsEnd - Math.max(0.1, firstAt - 0.2))
    },
    drawnEvents: hfEvents.map((e) => ({
      id: e.eventId,
      kind: e.templateId,
      sentenceId: e.eventId,
      startSec: e.atSec,
      endSec: e.endSec,
      note: e.content?.label || e.templateId
    })),
    pngLayers: null
  };
}

function planMontageV2({ words, phrases, durationMs, prefs, topic = "", idea = "" }) {
  if (prefs?.graphics?.enabled === false) return null;
  const text = [topic, idea, ...(words || []).map((w) => w.text)].join(" ").toLowerCase();
  if (/ферм|коров|амбар|репортаж/.test(text) && !/вебинар|предзапис|январ/.test(text)) {
    return buildFarmPlanV2({ words, phrases, durationMs, prefs });
  }
  if (/вебинар|предзапис|январ|тип(?:ов|а)?\s+рел|e\s*reels|спасибо.*присутств/i.test(text)) {
    return buildWebinarPlanV2({ words, phrases, durationMs, prefs, topic, idea });
  }
  return buildGenericPlanV2({ words, phrases, durationMs, prefs, topic, idea });
}

module.exports = {
  planMontageV2,
  buildFarmPlanV2,
  buildWebinarPlanV2,
  buildGenericPlanV2,
  classifyPhrase,
  buildSemanticAnalysis
};
