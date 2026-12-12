/**
 * Планирование графики по смыслу фраз.
 * По умолчанию — монтаж v2.1 (Nedelya-Montage-v2).
 * buildFarmSentencePlan оставлен как совместимый эталонный разбор.
 */

const { planMontageV2 } = require("./montage/planV2");

function findWord(words, pattern) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  return (words || []).find((w) => re.test(String(w.text || "").replace(/[.,!?…«»"']/g, "")));
}

function wordSec(word, fallbackSec) {
  if (!word) return fallbackSec;
  const ms = word.startMs ?? Math.round((Number(word.start) || 0) * 1000);
  return ms / 1000;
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
      phrases: bucket.slice()
    });
    bucket = [];
  };
  list.forEach((p) => {
    bucket.push(p);
    if (/[.!?…]/.test(p.text) || /пожалуйста|работает|фермы|коров/i.test(p.text)) {
      flush();
    }
  });
  flush();
  if (sentences.length === 1 && list.length >= 3) {
    return list.map((p, i) => ({
      id: `s${i + 1}`,
      startMs: p.startMs,
      endMs: p.endMs,
      startSec: p.start / 1000 || p.startMs / 1000,
      endSec: p.end / 1000 || p.endMs / 1000,
      text: p.text,
      phrases: [p]
    }));
  }
  return sentences.map((s) => ({
    ...s,
    endMs: Math.min(durationMs || s.endMs, s.endMs)
  }));
}

/**
 * Фермерский репортаж по таблице фраз задания.
 * Свободная зона — светлая стена сверху справа.
 */
function buildFarmSentencePlan({ words, phrases, durationMs, prefs }) {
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

  // Опорные секунды (фолбэк — таблица remake_warm)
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

  const phraseActions = [
    {
      id: "p_greet",
      text: "Так, привет!",
      trigger: "привет",
      atSec: greetSec,
      visible: "Уголки видоискателя + пульс точки на стене",
      object: "viewfinder",
      from: "hidden",
      to: "corners_pulse"
    },
    {
      id: "p_lead",
      text: "Итак, мы ведём…",
      trigger: "ведём",
      atSec: leadSec,
      visible: "Уголки раздвигаются, силуэт микрофона и голосовые дуги",
      object: "mic",
      from: "corners",
      to: "mic_arcs"
    },
    {
      id: "p_report",
      text: "…наш репортаж…",
      trigger: "репортаж",
      atSec: reportSec,
      visible: "Полоска «Репортаж» под микрофоном",
      object: "title_strip",
      from: "mic",
      to: "titled"
    },
    {
      id: "p_farm",
      text: "…с нашей фермы",
      trigger: "фермы",
      atSec: farmSec,
      visible: "Линия к PNG амбара на линии земли",
      object: "barn",
      from: "strip",
      to: "barn_linked"
    },
    {
      id: "p_got",
      text: "Мы получили сегодня…",
      trigger: "получили",
      atSec: gotSec,
      visible: "Створки амбара приоткрываются; календарь «Сегодня»",
      object: "barn_doors+calendar",
      from: "barn_closed",
      to: "barn_open_today",
      todaySec
    },
    {
      id: "p_cows",
      text: "…новых коров",
      trigger: "коров",
      atSec: cowsSec,
      visible: "Маршрут к воротам и PNG коровы в профиль",
      object: "cow",
      from: "offscreen",
      to: "at_gate",
      routeSec: neuSec
    },
    {
      id: "p_show",
      text: "И я хочу вам показать…",
      trigger: "показать",
      atSec: showSec,
      visible: "Видоискатель вокруг коровы → полный кадр B-roll",
      object: "broll",
      from: "mini",
      to: "fullscreen",
      gatherSec: wantSec
    },
    {
      id: "p_tell",
      text: "…и рассказать…",
      trigger: "рассказать",
      atSec: tellSec,
      visible: "Выносная линия растёт от точки у животного",
      object: "callout_seed",
      from: "point",
      to: "line_growing"
    },
    {
      id: "p_work",
      text: "…как у нас всё работает",
      trigger: "работает",
      atSec: workSec,
      visible: "Выноска «Кормление» у детали действия",
      object: "callout_label",
      from: "line",
      to: "labeled"
    },
    {
      id: "p_look",
      text: "Посмотрите, пожалуйста",
      trigger: "посмотрите",
      atSec: lookSec,
      visible: "Мини-окно прошлого плана в уголках, затем свернуть",
      object: "pip",
      from: "fullscreen_off",
      to: "pip_then_dot",
      collapseSec: pleaseSec
    }
  ];

  const drawnEvents = phraseActions.map((a) => ({
    id: a.id,
    kind: a.object,
    sentenceId: a.id,
    startSec: a.atSec,
    endSec: a.atSec + 1.2,
    trigger: a.trigger,
    note: a.visible,
    from: a.from,
    to: a.to
  }));

  const sfxEvents = [];
  if (prefs?.sfx?.enabled !== false && prefs?.motionGraphics?.enabled !== false) {
    sfxEvents.push(
      { id: "sfx_greet", sfx: "soft-pop", atSec: greetSec, volume: 0.1, sentenceId: "p_greet" },
      { id: "sfx_mic", sfx: "chat-tap", atSec: leadSec, volume: 0.09, sentenceId: "p_lead" },
      { id: "sfx_title", sfx: "soft-swish", atSec: reportSec, volume: 0.1, sentenceId: "p_report" },
      { id: "sfx_line", sfx: "pencil-trace", atSec: farmSec, volume: 0.11, sentenceId: "p_farm" },
      { id: "sfx_barn", sfx: "soft-pop", atSec: farmSec + 0.12, volume: 0.12, sentenceId: "p_farm" },
      { id: "sfx_doors", sfx: "soft-swish", atSec: gotSec, volume: 0.1, sentenceId: "p_got" },
      { id: "sfx_cal", sfx: "chat-tap", atSec: todaySec, volume: 0.09, sentenceId: "p_got" },
      { id: "sfx_route", sfx: "pencil-trace", atSec: neuSec, volume: 0.1, sentenceId: "p_cows" },
      { id: "sfx_cow", sfx: "soft-swish", atSec: cowsSec, volume: 0.11, sentenceId: "p_cows" },
      { id: "sfx_show", sfx: "confirm", atSec: showSec, volume: 0.1, sentenceId: "p_show" },
      { id: "sfx_callout", sfx: "pencil-trace", atSec: tellSec, volume: 0.09, sentenceId: "p_tell" },
      { id: "sfx_label", sfx: "soft-pop", atSec: workSec, volume: 0.09, sentenceId: "p_work" },
      { id: "sfx_pip", sfx: "chat-tap", atSec: lookSec, volume: 0.1, sentenceId: "p_look" },
      { id: "sfx_close", sfx: "soft-pop", atSec: pleaseSec, volume: 0.08, sentenceId: "p_look" }
    );
  }

  const brollPlan = prefs?.broll?.enabled === false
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

  const sentenceReport = phraseActions.map((a) => ({
    id: a.id,
    text: a.text,
    trigger: a.trigger,
    startSec: a.atSec,
    visible: a.visible,
    sfx: sfxEvents.filter((e) => e.sentenceId === a.id),
    broll: a.id === "p_show" || a.id === "p_tell" || a.id === "p_work"
  }));

  const missing = [];
  phraseActions.forEach((a) => {
    if (!a.visible) missing.push(a.id);
  });

  return {
    kind: "farm_phrases",
    pngLayers: [
      {
        id: "barn",
        startSec: farmSec,
        endSec: showSec + 0.1,
        note: "PNG амбара в сетке сверху справа"
      },
      {
        id: "cow",
        startSec: cowsSec,
        endSec: showSec + 0.1,
        note: "PNG коровы у ворот"
      }
    ],
    drawnEvents,
    sfxEvents,
    brollPlan,
    sentenceReport,
    coverageGaps: missing,
    timings: {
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
      cowArrive: cowsSec + 0.55,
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
      mixPngDrawnSec: farmSec,
      syncSfxSec: farmSec,
      brollStartSec: brollStart,
      brollEndSec: brollEnd,
      pipSec: lookSec,
      pipCollapseSec: pleaseSec
    },
    hfVars: {
      greetSec,
      leadSec,
      reportSec,
      farmSec,
      gotSec,
      todaySec,
      neuSec,
      cowsSec,
      wantSec,
      showSec,
      tellSec,
      workSec,
      lookSec,
      pleaseSec,
      endSec: graphicsEnd
    }
  };
}

function ensureSentenceCoverage(sentences, drawnEvents, pngLayers) {
  const missing = [];
  (sentences || []).forEach((s) => {
    const hasDrawn = (drawnEvents || []).some(
      (e) => e.startSec < s.endSec && (e.endSec || e.startSec) > s.startSec
    );
    const hasPng = (pngLayers || []).some(
      (e) => e.startSec < s.endSec && e.endSec > s.startSec
    );
    if (!hasDrawn && !hasPng) missing.push(s.id || s.text);
  });
  return missing;
}

function planSentenceActions({ words, phrases, durationMs, prefs, topic = "", idea = "" }) {
  if (prefs?.graphics?.enabled === false) return null;
  // Новый путь: смысловой план v2.1 + каталог шаблонов
  if (prefs?.montageVersion !== "legacy") {
    return planMontageV2({ words, phrases, durationMs, prefs, topic, idea });
  }
  const text = [topic, idea, ...(words || []).map((w) => w.text)].join(" ").toLowerCase();
  if (/ферм|коров|амбар|репортаж/.test(text)) {
    return buildFarmSentencePlan({ words, phrases, durationMs, prefs });
  }

  const sentences = sentenceSpansFromPhrases(phrases, durationMs);
  const drawnEvents = [];
  const sfxEvents = [];
  sentences.forEach((s, index) => {
    const kind = index === 0 ? "record_dot" : index === sentences.length - 1 ? "pointer" : "check";
    drawnEvents.push({
      id: `auto_${s.id}`,
      kind,
      sentenceId: s.id,
      startSec: s.startSec,
      endSec: Math.min(s.endSec, s.startSec + 1.4),
      x: 120 + (index % 3) * 40,
      y: 1000 + (index % 2) * 40,
      note: `Акцент на «${String(s.text).slice(0, 40)}»`
    });
    if (prefs?.sfx?.enabled !== false && prefs?.motionGraphics?.enabled !== false) {
      sfxEvents.push({
        id: `sfx_${s.id}`,
        sfx: index === 0 ? "soft-pop" : index === sentences.length - 1 ? "chat-tap" : "confirm",
        atSec: s.startSec,
        volume: 0.1,
        sentenceId: s.id
      });
    }
  });
  return {
    kind: "auto_marks",
    pngLayers: null,
    drawnEvents,
    sfxEvents,
    brollPlan: null,
    sentenceReport: sentences.map((s, i) => ({
      id: s.id,
      text: s.text,
      startSec: s.startSec,
      visible: drawnEvents[i]?.note,
      sfx: sfxEvents.find((e) => e.sentenceId === s.id) || null
    })),
    timings: {},
    coverageGaps: ensureSentenceCoverage(sentences, drawnEvents, [])
  };
}

module.exports = {
  planSentenceActions,
  buildFarmSentencePlan,
  sentenceSpansFromPhrases,
  ensureSentenceCoverage,
  planMontageV2
};
