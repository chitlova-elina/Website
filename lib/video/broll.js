const fs = require("fs");
const path = require("path");
const { config, root } = require("../config");
const assets = require("./assets");
const { getProvider } = require("./provider");
const ai = require("../../ai");
const { probeDurationSec, run, ffmpegPath, asciiWorkDir } = require("../render");

const LIBRARY = {
  "cows-hay": {
    id: "cows-hay",
    title: "Herd of cows enjoying hay",
    creator: "JaredMcKenzie",
    license: "CC0-1.0",
    path: path.join(root, "assets", "broll-library", "cows-hay.mp4"),
    sourcePage: "https://commons.wikimedia.org/wiki/File:Herd_of_cows_enjoying_hay.webm",
    illustrative: true
  }
};

function resolveLibraryClip(libraryId, topic, words) {
  if (libraryId && LIBRARY[libraryId] && fs.existsSync(LIBRARY[libraryId].path)) {
    return LIBRARY[libraryId];
  }
  const text = [topic, ...(words || []).map((w) => w.text)].join(" ").toLowerCase();
  if (/ферм|коров|сено|амбар/.test(text) && fs.existsSync(LIBRARY["cows-hay"].path)) {
    return LIBRARY["cows-hay"];
  }
  return null;
}

function pickBrollPhrase(phrases) {
  const list = (phrases || []).filter((p) => p.text && p.text.length > 8);
  if (!list.length) return null;
  return list[Math.min(list.length - 1, Math.max(1, Math.floor(list.length * 0.45)))];
}

function buildMotionPrompt(phrase, topic) {
  const subject = String(phrase?.text || topic || "деловая сцена").slice(0, 120);
  return `Vertical 9:16 close-up of a real action that illustrates: ${subject}. Natural motion inside the scene, no text overlays, no slideshow, no still photo zoom.`;
}

async function generateStarterFrame(jobId, prompt) {
  const image = await ai.generateImage({
    prompt: `${prompt}. Photorealistic still frame, vertical 9:16, no text.`
  });
  if (!image?.imageBase64) throw new Error("Не удалось создать стартовый кадр для B-roll.");
  const saved = assets.saveBase64(jobId, image.imageBase64, `broll_start_${Date.now()}.png`);
  return {
    path: saved.path,
    dataUri: `data:image/png;base64,${image.imageBase64}`
  };
}

async function waitForTask(provider, taskId, onProgress) {
  const started = Date.now();
  for (;;) {
    if (Date.now() - started > 6 * 60 * 1000) {
      throw new Error("Генерация B-roll превысила время ожидания.");
    }
    const task = await provider.getTask(taskId);
    if (task.failed) throw new Error("Runway отклонил задачу B-roll.");
    if (task.done) return task;
    if (typeof onProgress === "function") {
      onProgress({ progress: 72, stage: "Ждём видеоперебивку Runway…" });
    }
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
}

function phraseFromPlan(phrases, planBroll) {
  if (!planBroll) return null;
  if (Number.isFinite(planBroll.startMs)) {
    return {
      text: planBroll.subject || planBroll.visibleAction || "",
      startMs: planBroll.startMs,
      endMs: planBroll.endMs || planBroll.startMs + 2500,
      wordIds: [planBroll.startWordId, planBroll.endWordId].filter(Boolean)
    };
  }
  return null;
}

async function resolveBrollShot({
  jobId,
  phrases,
  topic,
  prefs,
  onProgress,
  planBroll = null,
  words = null
}) {
  if (!prefs?.broll?.enabled) return null;
  if (planBroll && planBroll.enabled === false) return null;

  const phrase = phraseFromPlan(phrases, planBroll) || pickBrollPhrase(phrases);
  if (!phrase && !planBroll?.libraryId) return null;

  // 1) Локальная видеотека проекта (CC0 и т.п.) — без Runway
  const library = resolveLibraryClip(planBroll?.libraryId, topic, words);
  if (library) {
    if (typeof onProgress === "function") {
      onProgress({ progress: 66, stage: `B-roll из библиотеки «${library.id}»` });
    }
    const dest = path.join(assets.videoRoot(jobId), `broll_lib_${library.id}_${Date.now()}.mp4`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(library.path, dest);
    const durationSec = await probeDurationSec(dest);
    const startMs = Number.isFinite(planBroll?.startMs) ? planBroll.startMs : (phrase?.startMs || 0);
    const desired = Number.isFinite(planBroll?.endMs)
      ? planBroll.endMs - startMs
      : Math.round(Math.min(3.2, durationSec || 3) * 1000);
    const endMs = startMs + Math.max(1500, Math.min(3500, desired));
    return {
      status: "ready",
      taskId: `library_${library.id}`,
      path: dest,
      durationSec: durationSec || 3,
      sourceKind: "library_video",
      libraryId: library.id,
      license: library.license,
      sourcePage: library.sourcePage,
      creator: library.creator,
      illustrative: library.illustrative === true,
      startWordId: planBroll?.startWordId || (phrase?.wordIds || [])[0] || null,
      endWordId: planBroll?.endWordId || (phrase?.wordIds || []).slice(-1)[0] || null,
      startMs,
      endMs,
      returnToSpeakerMs: endMs,
      purpose: planBroll?.purpose || "illustrate_speech",
      subject: planBroll?.subject || phrase?.text || library.title,
      shotDescription: planBroll?.shotDescription || library.title,
      visibleAction: planBroll?.visibleAction || "движение животных в кадре"
    };
  }

  // 2) Локальная приёмка: готовый MP4 как «скачанный» результат Runway.
  const fixtureRaw = process.env.BROLL_FIXTURE || config.video.brollFixture || "";
  const fixture = fixtureRaw
    ? (path.isAbsolute(fixtureRaw) ? fixtureRaw : path.join(root, fixtureRaw))
    : "";
  if (fixture && fs.existsSync(fixture)) {
    if (typeof onProgress === "function") {
      onProgress({ progress: 66, stage: "Подставляем готовый B-roll (fixture)" });
    }
    const dest = path.join(assets.videoRoot(jobId), `broll_fixture_${Date.now()}.mp4`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(fixture, dest);
    const durationSec = await probeDurationSec(dest);
    const startMs = phrase.startMs;
    const endMs = Math.min(
      phrase.endMs || startMs + 2800,
      startMs + Math.round(Math.min(3.5, durationSec || 3) * 1000)
    );
    return {
      status: "ready",
      taskId: "fixture_local",
      path: dest,
      durationSec: durationSec || 3,
      sourceKind: "generated_video",
      startWordId: planBroll?.startWordId || (phrase.wordIds || [])[0] || null,
      endWordId: planBroll?.endWordId || (phrase.wordIds || []).slice(-1)[0] || null,
      startMs,
      endMs,
      returnToSpeakerMs: endMs,
      purpose: planBroll?.purpose || "illustrate_speech",
      subject: planBroll?.subject || phrase.text,
      shotDescription: planBroll?.shotDescription || "local runway fixture",
      visibleAction: planBroll?.visibleAction || phrase.text
    };
  }

  if (!config.video.runwayApiKey) {
    return {
      status: "preview_without_broll",
      error: "Нет клипа в библиотеке и Runway недоступен. Предпросмотр без видеоперебивки."
    };
  }
  const provider = getProvider();
  if (!provider) return null;

  if (typeof onProgress === "function") {
    onProgress({ progress: 66, stage: "Готовим видеоперебивку (B-roll)" });
  }

  const motionPrompt = buildMotionPrompt(phrase, topic);
  const frame = await generateStarterFrame(jobId, motionPrompt);
  let created;
  try {
    created = await provider.createGeneration({
      model: config.video.runwayModel || "gen4_turbo",
      prompt: motionPrompt,
      imageDataUri: frame.dataUri,
      duration: 5,
      ratio: "720:1280"
    });
  } catch (error) {
    console.error("[broll-create]", error.message || error);
    return {
      status: "failed",
      error: String(error.message || error).slice(0, 300),
      phrase
    };
  }

  if (!created?.taskId) {
    return {
      status: "unknown",
      error: "Создание B-roll: ответ Runway без taskId. Автоповтор платной отправки не запускался.",
      phrase
    };
  }

  const outPath = path.join(assets.videoRoot(jobId), `broll_${created.taskId}.mp4`);
  await waitForTask(provider, created.taskId, onProgress);
  await provider.downloadResult(created.taskId, outPath);
  const durationSec = await probeDurationSec(outPath);
  if (!durationSec || durationSec < 1) {
    return { status: "failed", error: "B-roll файл без длительности.", phrase, taskId: created.taskId };
  }

  return {
    status: "ready",
    taskId: created.taskId,
    path: outPath,
    durationSec,
    sourceKind: "generated_video",
    startWordId: (phrase.wordIds || [])[0] || null,
    endWordId: (phrase.wordIds || []).slice(-1)[0] || null,
    startMs: phrase.startMs,
    endMs: Math.min(phrase.endMs, phrase.startMs + Math.round(Math.min(3.5, durationSec) * 1000)),
    purpose: "illustrate_speech",
    subject: phrase.text,
    shotDescription: motionPrompt,
    visibleAction: phrase.text
  };
}

async function overlayBrollOnTimeline(joinedPath, broll, outputPath) {
  if (!broll?.path || !fs.existsSync(broll.path)) {
    fs.copyFileSync(joinedPath, outputPath);
    return outputPath;
  }
  const bin = ffmpegPath();
  const work = asciiWorkDir("broll_ov");
  try {
    const start = Math.max(0, (broll.startMs || 0) / 1000);
    const dur = Math.max(2.0, Math.min(3.5, ((broll.endMs - broll.startMs) / 1000) || 2.8));
    const localBroll = path.join(work, `broll_in${path.extname(broll.path) || ".mp4"}`);
    fs.copyFileSync(broll.path, localBroll);
    // Нормализуем перебивку отдельно — надёжнее, чем trim внутри filter_complex на Windows.
    const clipPath = path.join(work, "broll_clip.mp4");
    await run(bin, [
      "-y",
      "-i", localBroll,
      "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30",
      "-an",
      "-t", String(dur),
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      clipPath
    ], config.limits.renderTimeoutMs);
    await run(bin, [
      "-y",
      "-i", joinedPath,
      "-i", clipPath,
      "-filter_complex",
      `[0:v][1:v]overlay=0:0:enable='between(t,${start.toFixed(3)},${(start + dur).toFixed(3)})'[v]`,
      "-map", "[v]",
      "-map", "0:a?",
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-movflags", "+faststart",
      outputPath
    ], config.limits.renderTimeoutMs);
    return outputPath;
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

module.exports = {
  resolveBrollShot,
  overlayBrollOnTimeline,
  resolveLibraryClip,
  LIBRARY
};
