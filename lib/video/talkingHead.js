const fs = require("fs");
const path = require("path");
const { config } = require("../config");
const ai = require("../../ai");
const {
  asciiWorkDir,
  ffmpegPath,
  probeDurationSec,
  extractAudioForStt,
  writeAssSubtitles,
  run: runFfmpeg,
  normalizeTalkingClip,
  concatSegmentsReencode,
  resolveAssFont,
  assFilter
} = require("../render");
const { assertTalkingHeadSkillPresent } = require("./skill");
const { resolveTalkingHeadPreferences } = require("./preferences");
const { resolveBrollShot, overlayBrollOnTimeline } = require("./broll");
const { planWithSkill } = require("./skillPlan");
const { detectAnimatedScene, writeAnimatedSceneAss } = require("./scenes");
const { resolveObjectPngPlan } = require("./objectPlan");
const { overlayPngLayers, hasFarmFixtures, copyFarmFixturesToJob } = require("./pngLayers");
const { planSentenceActions } = require("./sentenceActions");
const { writeDrawnOverlayAss } = require("./drawnOverlays");
const { mixSfxOntoVideo } = require("./sfx");
const { renderWithHyperFramesAndRemotion } = require("./engines/pipeline");

// v2.1: эталон ~48.6 с не должен незаметно обрезаться лимитом «до 30 с»
const CLIP_CAP_SEC = 90;

function msToSec(ms) {
  return Math.max(0, Number(ms) || 0) / 1000;
}

function wantsNoGraphics(editNotes) {
  const text = String(editNotes || "").toLowerCase();
  return /без\s*график|no\s*graphics|без\s*инфографик|только\s*субтитры|без\s*карточек/.test(text);
}

function buildPhrasesFromWords(words) {
  const list = (words || []).filter((w) => w && w.text);
  if (!list.length) return [];
  const phrases = [];
  let bucket = [];
  const flush = () => {
    if (!bucket.length) return;
    const startMs = bucket[0].startMs;
    const endMs = Math.max(startMs + 350, bucket[bucket.length - 1].endMs + 180);
    phrases.push({
      startMs,
      endMs,
      start: msToSec(startMs),
      end: msToSec(endMs),
      text: bucket.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim().slice(0, 180),
      wordIds: bucket.map((w) => w.id)
    });
    bucket = [];
  };
  const storyBreak = (word) =>
    /^(фермы|ферме|коров|коровы|вебинаре|вебинар|январь|предзапись|рилсов|релсов|котиков)[.,!?…]*$/i.test(
      String(word.text || "").trim()
    );
  for (const word of list) {
    bucket.push(word);
    const joined = bucket.map((w) => w.text).join(" ");
    const pause = bucket.length > 1
      ? word.startMs - bucket[bucket.length - 2].endMs
      : 0;
    const punct = /[.!?…,;:]$/.test(word.text);
    const forceBreak = storyBreak(word);
    if (
      forceBreak
      || bucket.length >= 6
      || (bucket.length >= 2 && (punct || pause > 350 || joined.length > 42))
    ) {
      flush();
    }
  }
  flush();
  return phrases;
}

function wordsFromSegments(segments, durationMs) {
  const out = [];
  let index = 0;
  (segments || []).forEach((seg) => {
    const parts = String(seg.text || "").split(/\s+/).filter(Boolean);
    if (!parts.length) return;
    const startMs = Math.round((Number(seg.start) || 0) * 1000);
    const endMs = Math.round((Number(seg.end) || msToSec(startMs) + 1) * 1000);
    const span = Math.max(parts.length, 1);
    parts.forEach((text, i) => {
      const a = startMs + Math.round(((endMs - startMs) * i) / span);
      const b = startMs + Math.round(((endMs - startMs) * (i + 1)) / span);
      out.push({
        id: `w${++index}`,
        text,
        startMs: a,
        endMs: Math.min(durationMs || b, Math.max(a + 120, b))
      });
    });
  });
  return out;
}

function planGraphicEvents(words, phrases, editNotes) {
  if (wantsNoGraphics(editNotes)) return [];
  const events = [];
  const full = (words || []).map((w) => w.text).join(" ");
  const numberMatch = full.match(/(\d+[.,]?\d*)\s*(%|‰|шт|руб|₽|кг|км|лет|года|год|мин|сек|человек|клиент(?:ов|а)?|дн(?:я|ей)|час(?:а|ов)?)/i);
  if (numberMatch) {
    const token = numberMatch[1];
    const unit = numberMatch[2];
    const hit = (words || []).find((w) => w.text.includes(token.replace(",", ".")) || w.text.includes(token));
    const startMs = hit?.startMs ?? phrases[0]?.startMs ?? 800;
    const endMs = Math.min((hit?.endMs || startMs) + 2800, (phrases[phrases.length - 1]?.endMs || startMs + 2800));
    events.push({
      id: "g_number",
      template: "number_card",
      label: `${token} ${unit}`,
      startMs,
      endMs,
      area: "top"
    });
  }

  const stepWords = (words || []).filter((w) => /^(во-?первых|во-?вторых|в-?третьих|сначала|потом|затем|далее)$/i.test(w.text.replace(/[.,!?…]/g, "")));
  if (stepWords.length >= 2) {
    stepWords.slice(0, 4).forEach((w, index) => {
      events.push({
        id: `g_step_${index + 1}`,
        template: "step",
        label: `${index + 1}. ${w.text}`,
        startMs: w.startMs,
        endMs: Math.min(w.endMs + 1600, w.startMs + 2400),
        area: "side"
      });
    });
  }

  if (!events.length) {
    const phrase = (phrases || []).find((p) => p.text && p.text.length > 12) || (phrases || [])[0];
    if (phrase) {
      const short = phrase.text.split(/\s+/).slice(0, 5).join(" ");
      events.push({
        id: "g_callout",
        template: "callout",
        label: short,
        startMs: phrase.startMs,
        endMs: Math.min(phrase.endMs + 400, phrase.startMs + 2600),
        area: "top"
      });
    }
  }
  return events.slice(0, 4);
}

function hexToAss(hex, alpha = "00") {
  const raw = String(hex || "#FFFFFF").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return `&H${alpha}FFFFFF`;
  return `&H${alpha}${raw.slice(4, 6)}${raw.slice(2, 4)}${raw.slice(0, 2)}`.toUpperCase();
}

function overlapsRange(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

/** Сдвигает overlay-графику с окна полного B-roll на участок со спикером. */
function placeGraphicsAwayFromBroll(events, broll, durationMs) {
  if (!broll || broll.status !== "ready") return events || [];
  const bStart = Number(broll.startMs) || 0;
  const bEnd = Math.max(bStart + 500, Number(broll.endMs) || bStart + 2500);
  const total = durationMs || bEnd + 8000;
  return (events || []).map((event, index) => {
    let startMs = Number(event.startMs) || 0;
    let endMs = Math.max(startMs + 2200, Number(event.endMs) || startMs + 2400);
    if (!overlapsRange(startMs, endMs, bStart, bEnd)) {
      return { ...event, startMs, endMs, area: event.area || (index % 2 ? "side" : "lower") };
    }
    const afterStart = Math.min(total - 2400, bEnd + 200);
    if (afterStart + 2200 <= total) {
      return {
        ...event,
        startMs: afterStart,
        endMs: Math.min(total, afterStart + Math.max(2200, endMs - startMs)),
        area: event.area === "top" ? "side" : (event.area || "side")
      };
    }
    const beforeEnd = Math.max(2200, bStart - 200);
    const beforeStart = Math.max(0, beforeEnd - Math.max(2200, endMs - startMs));
    return {
      ...event,
      startMs: beforeStart,
      endMs: beforeEnd,
      area: event.area === "top" ? "lower" : (event.area || "lower")
    };
  });
}

function writeGraphicsAss(events, assPath, { style = "punch", palette = null } = {}) {
  const font = resolveAssFont();
  const textCol = hexToAss(palette?.text || "#FFFFFF");
  const backCol = hexToAss(palette?.bg || "#171A20", "A0");
  const accentCol = hexToAss(palette?.accent || "#80B7FF");
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: ChipRight,${font},42,${textCol},&H000000FF,&H0012201A,${backCol},-1,0,0,0,100,100,0,0,3,6,0,6,40,48,520,1`,
    `Style: ChipLeft,${font},42,${textCol},&H000000FF,&H0012201A,${backCol},-1,0,0,0,100,100,0,0,3,6,0,4,48,40,520,1`,
    `Style: ChipLower,${font},40,${textCol},&H000000FF,&H0012201A,${backCol},-1,0,0,0,100,100,0,0,3,6,0,1,56,56,360,1`,
    `Style: NumberRight,${font},56,${textCol},&H000000FF,&H0012201A,${backCol},-1,0,0,0,100,100,0,0,3,7,0,6,40,48,480,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ];
  const toAssTime = (seconds) => {
    const total = Math.max(0, Number(seconds) || 0);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = Math.floor(total % 60);
    const cs = Math.floor((total - Math.floor(total)) * 100);
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  };
  const esc = (text) => String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\n/g, "\\N");

  (events || []).forEach((event, index) => {
    const start = msToSec(event.startMs);
    const endSafe = Math.max(start + 2.2, msToSec(event.endMs));
    const area = event.area || (index % 2 ? "side" : "lower");
    let styleName = "ChipRight";
    if (area === "lower") styleName = "ChipLower";
    else if (area === "side" && index % 2 === 1) styleName = "ChipLeft";
    else if (event.template === "number_card") styleName = "NumberRight";
    else if (area === "top") styleName = "ChipRight";

    const fade = prefsMotion(style) ? "{\\fad(140,180)}" : "";
    const accent = `{\\c${accentCol}}`;
    const label = esc(event.label);
    let body;
    if (event.template === "number_card") {
      const parts = String(event.label || "").split(/\s+/);
      const head = parts[0] || label;
      const rest = parts.slice(1).join(" ");
      body = rest
        ? `${fade}${accent}{\\b1\\fs72}${esc(head)}{\\r}\\N{\\fs34\\c${textCol}}${esc(rest)}`
        : `${fade}${accent}{\\b1\\fs72}${label}`;
    } else if (event.template === "step") {
      body = `${fade}{\\b1}${accent}{\\fs38}${label}`;
    } else {
      body = `${fade}{\\b1}${accent}{\\fs40}${label}`;
    }
    lines.push(`Dialogue: 2,${toAssTime(start)},${toAssTime(endSafe)},${styleName},,0,0,0,,${body}`);
  });
  fs.writeFileSync(assPath, lines.join("\n"), "utf8");
  return assPath;
}

function prefsMotion(style) {
  return style !== "calm";
}

async function assembleTimeline(clips, work, onProgress) {
  const bin = ffmpegPath();
  const localInputs = [];
  const ranges = [];
  let cursorMs = 0;

  for (let index = 0; index < clips.length; index += 1) {
    if (typeof onProgress === "function") {
      onProgress({
        progress: 8 + Math.round((index / Math.max(clips.length, 1)) * 22),
        stage: `Монтаж куска ${index + 1} из ${clips.length}`
      });
    }
    const src = clips[index];
    const localIn = path.join(work, `src_${index}${path.extname(src) || ".mp4"}`);
    fs.copyFileSync(src, localIn);
    localInputs.push(localIn);
    const probed = await probeDurationSec(localIn);
    const usedSec = Math.max(1.2, Math.min(CLIP_CAP_SEC, probed || CLIP_CAP_SEC));
    const out = path.join(work, `norm_${index}.mp4`);
    await normalizeTalkingClip(bin, localIn, out, { maxSeconds: usedSec });
    const actual = await probeDurationSec(out);
    const durationMs = Math.round((actual || usedSec) * 1000);
    ranges.push({
      index,
      source: src,
      normalized: out,
      startMs: cursorMs,
      endMs: cursorMs + durationMs,
      durationMs
    });
    cursorMs += durationMs;
  }

  const joined = path.join(work, "joined.mp4");
  if (typeof onProgress === "function") onProgress({ progress: 32, stage: "Склеиваем монтажную шкалу" });
  await concatSegmentsReencode(
    ranges.map((item) => item.normalized),
    joined,
    work
  );
  const joinedDuration = await probeDurationSec(joined);
  return {
    joinedPath: joined,
    ranges,
    durationMs: Math.round((joinedDuration || cursorMs / 1000) * 1000),
    durationSec: joinedDuration || cursorMs / 1000
  };
}

async function transcribeJoinedAudio(joinedPath, durationSec, onProgress) {
  if (typeof onProgress === "function") onProgress({ progress: 40, stage: "Снимаем голосовую дорожку" });
  const audioPath = path.join(path.dirname(joinedPath), "voice_timeline.mp3");
  await extractAudioForStt(joinedPath, audioPath, {
    maxSeconds: Math.ceil(Math.max(5, Math.min(180, durationSec + 1)))
  });
  if (typeof onProgress === "function") onProgress({ progress: 48, stage: "Распознаём речь по шкале монтажа" });
  const result = await ai.transcribeAudio({ filePath: audioPath, mimeType: "audio/mpeg" });
  let words = Array.isArray(result.words) ? result.words : [];
  if (!words.length && Array.isArray(result.segments) && result.segments.length) {
    words = wordsFromSegments(result.segments, Math.round(durationSec * 1000));
  }
  try { fs.unlinkSync(audioPath); } catch (error) { /* ignore */ }
  return {
    text: result.text || "",
    words,
    segments: result.segments || []
  };
}

function validateTimelineCoverage(words, durationMs) {
  if (!words.length) {
    return { ok: false, reason: "Не удалось распознать речь. Проверьте звук в клипах." };
  }
  const last = words[words.length - 1];
  if (durationMs > 8000 && last.endMs < durationMs * 0.45) {
    return {
      ok: false,
      reason: "Субтитры покрывают только начало ролика. Пересоберите ещё раз или проверьте аудио во всех кусках."
    };
  }
  return { ok: true };
}

async function burnOverlays({
  joinedPath,
  outputPath,
  phrases,
  graphicEvents,
  animatedScene = null,
  drawnEvents = null,
  prefs,
  title,
  work,
  onProgress
}) {
  const bin = ffmpegPath();
  const style = prefs?.captions?.style || "punch";
  const filters = [];
  if (prefs?.captions?.enabled !== false && phrases?.length) {
    if (typeof onProgress === "function") onProgress({ progress: 78, stage: "Накладываем субтитры" });
    const subsPath = path.join(work, "subs.ass");
    writeAssSubtitles(
      phrases.map((p) => ({ start: p.start, end: p.end, text: p.text })),
      subsPath,
      {
        style,
        title: title || "",
        position: prefs?.captions?.position || "below_face",
        palette: prefs?.palette || null
      }
    );
    filters.push(assFilter(subsPath));
  }
  if (prefs?.graphics?.enabled !== false && drawnEvents?.length) {
    if (typeof onProgress === "function") onProgress({ progress: 84, stage: "Рисуем векторную графику" });
    const drawnPath = path.join(work, "drawn.ass");
    writeDrawnOverlayAss(drawnEvents, drawnPath);
    filters.push(assFilter(drawnPath));
  }
  if (prefs?.graphics?.enabled !== false && animatedScene && !drawnEvents?.length) {
    if (typeof onProgress === "function") onProgress({ progress: 86, stage: "Рисуем анимированную сцену" });
    const scenePath = path.join(work, "scene.ass");
    writeAnimatedSceneAss(animatedScene, scenePath, {
      font: resolveAssFont(),
      palette: prefs?.palette || null
    });
    filters.push(assFilter(scenePath));
  } else if (prefs?.graphics?.enabled !== false && graphicEvents?.length && !drawnEvents?.length) {
    if (typeof onProgress === "function") onProgress({ progress: 86, stage: "Накладываем инфографику поверх спикера" });
    const gfxPath = path.join(work, "graphics.ass");
    writeGraphicsAss(graphicEvents, gfxPath, { style, palette: prefs?.palette || null });
    filters.push(assFilter(gfxPath));
  }
  const localOut = path.join(work, "final.mp4");
  if (!filters.length) {
    fs.copyFileSync(joinedPath, localOut);
  } else {
    try {
      await runFfmpeg(bin, [
        "-y", "-i", joinedPath,
        "-vf", filters.join(","),
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "44100", "-ac", "2",
        "-movflags", "+faststart",
        localOut
      ], config.limits.renderTimeoutMs);
    } catch (error) {
      console.warn("[burnOverlays] combined ASS failed, merging into one file", error.message || error);
      const mergedPath = path.join(work, "merged.ass");
      const chunks = [];
      for (const filter of filters) {
        const match = /ass='([^']+)'/.exec(filter);
        if (!match) continue;
        const filePath = match[1].replace(/\\:/g, ":").replace(/\//g, path.sep);
        if (fs.existsSync(filePath)) chunks.push(fs.readFileSync(filePath, "utf8"));
      }
      if (chunks.length) {
        const events = chunks.map((text) => {
          const idx = text.indexOf("[Events]");
          return idx >= 0 ? text.slice(idx) : text;
        });
        const head = chunks[0].split("[Events]")[0] || chunks[0];
        const dialogues = events
          .map((block) => block.split(/\r?\n/).filter((line) => line.startsWith("Dialogue:")))
          .flat();
        fs.writeFileSync(mergedPath, `${head}[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${dialogues.join("\n")}\n`, "utf8");
        await runFfmpeg(bin, [
          "-y", "-i", joinedPath,
          "-vf", assFilter(mergedPath),
          "-c:v", "libx264", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-ar", "44100", "-ac", "2",
          "-movflags", "+faststart",
          localOut
        ], config.limits.renderTimeoutMs);
      } else if (phrases?.length) {
        const subsPath = path.join(work, "subs.ass");
        await runFfmpeg(bin, [
          "-y", "-i", joinedPath,
          "-vf", assFilter(subsPath),
          "-c:v", "libx264", "-pix_fmt", "yuv420p",
          "-c:a", "copy",
          "-movflags", "+faststart",
          localOut
        ], config.limits.renderTimeoutMs);
      } else {
        fs.copyFileSync(joinedPath, localOut);
      }
    }
  }
  const outDuration = await probeDurationSec(localOut);
  if (!outDuration) throw new Error("Экспорт MP4 пустой или без длительности.");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.copyFileSync(localOut, outputPath);
  return { outputPath, durationSec: outDuration };
}

/**
 * Полный пайплайн «Говорящая голова» по одной монтажной шкале.
 * mode:
 *  - full: монтаж → STT → фразы → графика → экспорт
 *  - overlays: переиспользовать/пересобрать монтаж, взять готовые фразы, заново графику/оверлеи
 */
async function produceTalkingHead({
  clips,
  outputPath,
  editNotes = "",
  title = "",
  idea = "",
  phrases = null,
  words: seedWords = null,
  mode = "full",
  remake = false,
  previousPreferences = null,
  palette = null,
  jobId = null,
  onProgress
}) {
  const skill = assertTalkingHeadSkillPresent();
  const prefs = resolveTalkingHeadPreferences({
    remake,
    previous: previousPreferences,
    editNotes,
    palette
  });
  const list = (clips || []).filter((file) => fs.existsSync(file));
  if (!list.length) throw new Error("Нет видеокусков для говорящей головы.");
  const work = asciiWorkDir("talk_v2");
  try {
    const timeline = await assembleTimeline(list, work, onProgress);
    let words = Array.isArray(seedWords) && seedWords.length ? seedWords.slice() : [];
    let builtPhrases = Array.isArray(phrases) && phrases.length ? phrases.map((p) => ({
      ...p,
      start: Number(p.start) || msToSec(p.startMs),
      end: Number(p.end) || msToSec(p.endMs),
      startMs: p.startMs ?? Math.round((Number(p.start) || 0) * 1000),
      endMs: p.endMs ?? Math.round((Number(p.end) || 0) * 1000)
    })) : null;

    if (mode === "full" || !builtPhrases) {
      const speech = await transcribeJoinedAudio(timeline.joinedPath, timeline.durationSec, onProgress);
      words = speech.words;
      const coverage = validateTimelineCoverage(words, timeline.durationMs);
      if (!coverage.ok && !speech.text) {
        throw new Error(coverage.reason);
      }
      builtPhrases = buildPhrasesFromWords(words);
      if (!builtPhrases.length && speech.text) {
        builtPhrases = buildPhrasesFromWords(wordsFromSegments(speech.segments, timeline.durationMs));
      }
      if (!builtPhrases.length) {
        throw new Error("Речь не распознана. Проверьте микрофон/звук в кусках или продолжите с ручными субтитрами.");
      }
      const late = builtPhrases[builtPhrases.length - 1];
      if (timeline.durationMs > 10000 && late.endMs < timeline.durationMs * 0.5) {
        console.warn("[talking-head] weak coverage", { lastEndMs: late.endMs, durationMs: timeline.durationMs });
      }
    }

    if (typeof onProgress === "function") {
      onProgress({ progress: 64, stage: `План по скиллу ${skill.version}` });
    }

    const skillPlan = await planWithSkill({
      skillText: skill.text,
      prefs,
      words,
      phrases: builtPhrases,
      title,
      editNotes,
      durationMs: timeline.durationMs
    });
    if (skillPlan.captions) {
      prefs.captions = {
        ...prefs.captions,
        enabled: skillPlan.captions.enabled !== false,
        style: skillPlan.captions.style || prefs.captions.style,
        position: skillPlan.captions.position || prefs.captions.position
      };
    }

    let animatedScene = prefs.graphics.enabled === false
      ? null
      : detectAnimatedScene(words, builtPhrases, editNotes, timeline.durationMs);

    // План «предложение → видимое действие» (PNG + вектор + SFX + точка B-roll)
    const sentencePlan = prefs.graphics.enabled === false
      ? null
      : planSentenceActions({
        words,
        phrases: builtPhrases,
        durationMs: timeline.durationMs,
        prefs,
        topic: title,
        idea: idea || title
      });

    // B-roll выключаем только явным пожеланием пользователя
    if (/без\s*b-?roll|без\s*перебив|без\s*видеоперебив/i.test(String(editNotes || ""))) {
      prefs.broll.enabled = false;
    }

    const planBroll = sentencePlan?.brollPlan || skillPlan.broll || null;
    let broll = null;
    if (prefs.broll.enabled && jobId && planBroll?.enabled !== false) {
      try {
        broll = await resolveBrollShot({
          jobId,
          phrases: builtPhrases,
          topic: title,
          prefs,
          planBroll,
          words,
          onProgress
        });
        if (broll && broll.status !== "ready") {
          console.warn("[broll]", broll.error || broll.status);
        }
      } catch (error) {
        console.error("[broll]", error.message || error);
        broll = { status: "failed", error: String(error.message || error).slice(0, 300) };
      }
    }

    // По умолчанию: HyperFrames (графика) → Remotion (итоговый MP4)
    let engineReport = null;
    if (prefs.graphics.enabled !== false && jobId) {
      try {
        if (typeof onProgress === "function") {
          onProgress({ progress: 68, stage: "HyperFrames + Remotion" });
        }
        engineReport = await renderWithHyperFramesAndRemotion({
          jobId,
          joinedPath: timeline.joinedPath,
          outputPath,
          words,
          phrases: builtPhrases,
          durationMs: timeline.durationMs,
          prefs,
          title,
          idea: idea || title,
          broll: broll?.status === "ready" ? broll : null,
          onProgress
        });
        if (engineReport && !engineReport.skipped) {
          const durationSec = await probeDurationSec(outputPath);
          if (typeof onProgress === "function") onProgress({ progress: 96, stage: "Проверяем экспорт" });
          return {
            outputPath,
            durationSec: durationSec || timeline.durationSec,
            timeline,
            words,
            subtitleSegments: builtPhrases.map((p) => ({
              start: p.start,
              end: p.end,
              text: p.text,
              wordIds: p.wordIds || []
            })),
            graphicEvents: [],
            animatedScene: null,
            drawnEvents: sentencePlan?.drawnEvents || [],
            pngLayers: [],
            pngAssets: hasFarmFixtures() && jobId
              ? (() => {
                try {
                  const paths = copyFarmFixturesToJob(jobId);
                  return [
                    { id: "barn", path: paths.barn, url: paths.barnUrl },
                    { id: "cow", path: paths.cow, url: paths.cowUrl }
                  ];
                } catch (e) { return []; }
              })()
              : [],
            objectPlan: {
              source: "hyperframes",
              kind: sentencePlan?.kind || "farm_mixed",
              notes: "Графика через HyperFrames, сборка через Remotion.",
              pending: []
            },
            sentenceActions: sentencePlan?.sentenceReport || [],
            timings: engineReport.timings || sentencePlan?.timings || null,
            sfxEvents: sentencePlan?.sfxEvents || [],
            broll,
            engine: engineReport,
            hyperframes: engineReport.hyperframes || null,
            remotion: engineReport.remotion || null,
            skillPlan: {
              source: skillPlan.source,
              notes: skillPlan.notes || "",
              graphics: [],
              animatedScene: null,
              engine: "hyperframes+remotion",
              broll: planBroll || skillPlan.broll || null
            },
            preferences: prefs,
            skillVersion: skill.version,
            montageVersion: `m_${timeline.durationMs}_${list.length}_${skill.version}_hfrm`
          };
        }
      } catch (error) {
        console.error("[engines]", error.message || error);
        engineReport = {
          skipped: false,
          failed: true,
          error: String(error.message || error).slice(0, 400)
        };
        if (typeof onProgress === "function") {
          onProgress({
            progress: 72,
            stage: "Запасной монтаж после ошибки движков"
          });
        }
      }
    }

    // Запасной путь (FFmpeg), если движки отключены/упали
    let objectPlan = null;
    let pngLayers = null;
    if (prefs.graphics.enabled !== false && jobId) {
      try {
        if (sentencePlan?.kind === "farm_mixed" && hasFarmFixtures() && sentencePlan.pngLayers?.length) {
          const paths = copyFarmFixturesToJob(jobId);
          pngLayers = sentencePlan.pngLayers.map((layer) => ({
            ...layer,
            path: paths[layer.id] || layer.path
          })).filter((layer) => layer.path && fs.existsSync(layer.path));
          objectPlan = {
            source: "fixtures",
            kind: "farm_cows",
            assets: [
              { id: "barn", path: paths.barn, url: paths.barnUrl, cue: "с нашей фермы" },
              { id: "cow", path: paths.cow, url: paths.cowUrl, cue: "получили сегодня новых коров" }
            ],
            layers: pngLayers,
            notes: engineReport?.failed
              ? `Запасной FFmpeg после ошибки движков: ${engineReport.error}`
              : "PNG фермы + рисованная графика по плану предложений."
          };
        } else {
          objectPlan = await resolveObjectPngPlan({
            jobId,
            words,
            phrases: builtPhrases,
            title,
            idea: idea || title,
            editNotes,
            durationMs: timeline.durationMs,
            prefs,
            onProgress
          });
          pngLayers = objectPlan?.layers?.length ? objectPlan.layers : null;
        }
      } catch (error) {
        console.warn("[objectPlan]", error.message || error);
        objectPlan = {
          source: "error",
          layers: [],
          assets: [],
          pending: [{ id: "all", error: String(error.message || error).slice(0, 200) }],
          notes: "Слои PNG не собрались — остаются субтитры."
        };
      }
    }

    if (pngLayers?.length) animatedScene = null;

    let baseVideo = timeline.joinedPath;
    if (broll?.status === "ready" && broll.path) {
      const withBroll = path.join(work, "joined_broll.mp4");
      await overlayBrollOnTimeline(timeline.joinedPath, broll, withBroll);
      baseVideo = withBroll;
    }

    if (pngLayers?.length) {
      if (typeof onProgress === "function") {
        onProgress({ progress: 74, stage: `PNG-слои (${pngLayers.length})` });
      }
      const withPng = path.join(work, "joined_png.mp4");
      await overlayPngLayers({
        baseVideo,
        outputPath: withPng,
        layers: pngLayers,
        onProgress
      });
      baseVideo = withPng;
    }

    const drawnEvents = sentencePlan?.drawnEvents?.length ? sentencePlan.drawnEvents : null;

    if (typeof onProgress === "function") {
      onProgress({
        progress: 80,
        stage: drawnEvents
          ? "Субтитры и рисованная графика"
          : pngLayers
            ? "Субтитры поверх PNG"
            : animatedScene
              ? `Сцена «${animatedScene.kind}»`
              : (skillPlan.source === "skill_ai" ? "Графика поверх спикера" : "Запасной план графики")
      });
    }
    const graphicEvents = (prefs.graphics.enabled === false || animatedScene || pngLayers || drawnEvents)
      ? []
      : placeGraphicsAwayFromBroll(
        skillPlan.graphics || [],
        broll,
        timeline.durationMs
      );

    const burnedPath = path.join(work, "burned.mp4");
    const rendered = await burnOverlays({
      joinedPath: baseVideo,
      outputPath: burnedPath,
      phrases: builtPhrases,
      graphicEvents,
      animatedScene,
      drawnEvents,
      prefs,
      title: "",
      work,
      onProgress
    });

    let finalPath = rendered.outputPath;
    let sfxMix = { events: [], mixed: false };
    if (prefs.sfx?.enabled !== false && sentencePlan?.sfxEvents?.length) {
      const withSfx = path.join(work, "with_sfx.mp4");
      sfxMix = await mixSfxOntoVideo({
        videoPath: finalPath,
        outputPath: withSfx,
        events: sentencePlan.sfxEvents,
        onProgress
      });
      finalPath = sfxMix.outputPath;
    }

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(finalPath, outputPath);
    const durationSec = await probeDurationSec(outputPath) || rendered.durationSec;

    if (typeof onProgress === "function") onProgress({ progress: 96, stage: "Проверяем экспорт" });
    return {
      outputPath,
      durationSec,
      timeline,
      words,
      subtitleSegments: builtPhrases.map((p) => ({
        start: p.start,
        end: p.end,
        text: p.text,
        wordIds: p.wordIds || []
      })),
      graphicEvents,
      animatedScene,
      drawnEvents: drawnEvents || [],
      pngLayers: pngLayers || [],
      pngAssets: objectPlan?.assets || [],
      objectPlan: objectPlan
        ? {
          source: objectPlan.source,
          kind: objectPlan.kind || null,
          notes: objectPlan.notes || "",
          pending: objectPlan.pending || []
        }
        : null,
      sentenceActions: sentencePlan?.sentenceReport || [],
      timings: sentencePlan?.timings || null,
      sfxEvents: sfxMix.events || [],
      broll,
      engine: engineReport,
      skillPlan: {
        source: skillPlan.source,
        notes: skillPlan.notes || "",
        graphics: graphicEvents,
        animatedScene,
        pngLayers: pngLayers || [],
        drawnEvents: drawnEvents || [],
        broll: planBroll || skillPlan.broll || null
      },
      preferences: prefs,
      skillVersion: skill.version,
      montageVersion: `m_${timeline.durationMs}_${list.length}_${skill.version}`
    };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

module.exports = {
  produceTalkingHead,
  buildPhrasesFromWords,
  planGraphicEvents,
  wantsNoGraphics
};
