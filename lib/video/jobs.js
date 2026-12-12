const fs = require("fs");
const path = require("path");
const { config } = require("../config");
const { withDb, id, readDb } = require("../store");
const { getFormat, estimateCostUsd, resolveEngine, isVideoProviderReady } = require("./models");
const { planVideo } = require("./planner");
const assets = require("./assets");
const { getProvider, unavailableMessage } = require("./provider");
const ai = require("../../ai");
const {
  renderInfographicReel,
  concatVideoFiles
} = require("../render");
const { produceTalkingHead } = require("./talkingHead");
const { assertTalkingHeadSkillPresent } = require("./skill");
const { normalizePalette } = require("./preferences");

try {
  assertTalkingHeadSkillPresent();
} catch (error) {
  console.error("[skill]", error.message);
}

let processing = false;

function publicVideoJob(job) {
  if (!job) return null;
  return {
    id: job.id,
    format: job.format,
    topic: job.topic,
    status: job.status,
    stage: job.stage,
    progress: job.progress || 0,
    estimatedCostUsd: job.estimatedCostUsd || 0,
    actualCostUsd: job.actualCostUsd || 0,
    error: job.error || "",
    resultUrl: job.resultUrl || "",
    previewUrl: job.previewUrl || job.resultUrl || "",
    subtitleSegments: job.subtitleSegments || [],
    editNotes: job.editNotes || "",
    palette: job.palette || { mode: "auto" },
    preferences: job.preferences || null,
    skillVersion: job.skillVersion || "",
    broll: job.broll || null,
    montageVersion: job.montageVersion || "",
    graphicEvents: job.graphicEvents || [],
    animatedScene: job.animatedScene || null,
    pngLayers: job.pngLayers || [],
    pngAssets: job.pngAssets || [],
    objectPlan: job.objectPlan || null,
    drawnEvents: job.drawnEvents || [],
    sentenceActions: job.sentenceActions || [],
    timings: job.timings || null,
    sfxEvents: job.sfxEvents || [],
    engine: job.engine || null,
    hyperframes: job.hyperframes || null,
    remotion: job.remotion || null,
    plan: job.plan || null,
    materialId: job.materialId || null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
  };
}

function findOwnedVideoJob(jobId, owner) {
  const db = readDb();
  const job = (db.videoJobs || []).find((item) => item.id === jobId);
  if (!job) return null;
  if (owner?.user?.id && job.userId === owner.user.id) return job;
  if (owner?.guestId && job.guestId === owner.guestId) return job;
  if (owner?.user?.id && !job.userId) return job;
  return null;
}

function updateJob(jobId, patch) {
  return withDb((db) => {
    const job = (db.videoJobs || []).find((item) => item.id === jobId);
    if (!job) return null;
    Object.assign(job, patch, { updatedAt: new Date().toISOString() });
    return publicVideoJob(job);
  });
}

function enqueueVideoJob(input) {
  const format = getFormat(input.format);
  if (!format) throw new Error("Неизвестный формат ролика.");
  if (!config.video.enabled) throw new Error("Модуль видео выключен.");
  if (format.enabledInUi === false) {
    throw new Error("Этот тип ролика пока недоступен. Сейчас работают инфографика и говорящая голова.");
  }
  if (format.needsVideoProvider && !isVideoProviderReady()) {
    throw new Error(unavailableMessage());
  }
  if (format.needsClips && !(input.clips || []).length) {
    throw new Error("Для говорящей головы загрузите хотя бы один видеокусок.");
  }

  const durationSec = Math.min(
    Math.max(Number(input.durationSec) || 15, 5),
    config.video.maxSeconds
  );
  const cost = estimateCostUsd(format.id, durationSec);
  if (cost.capped) {
    throw new Error(`Оценка $${cost.estimatedCostUsd} выше лимита $${cost.costCapUsd}. Уменьшите длительность.`);
  }

  const jobId = id("vjob");
  const clipFiles = [];
  (input.clips || []).forEach((clip, index) => {
    if (clip?.clipId) {
      const saved = assets.consumeUploadIntoJob(jobId, clip.clipId, `clip_${index}${path.extname(clip.name || "") || ".mp4"}`);
      clipFiles.push({ path: saved.path, url: saved.url, name: clip.name || `clip_${index}` });
    } else if (clip?.dataUrl) {
      const saved = assets.saveDataUrl(jobId, clip.dataUrl, `clip_${index}.mp4`);
      clipFiles.push({ path: saved.path, url: saved.url, name: clip.name || `clip_${index}` });
    } else if (clip?.path && fs.existsSync(clip.path)) {
      const saved = assets.copyIntoJob(jobId, clip.path, `clip_${index}${path.extname(clip.path) || ".mp4"}`);
      clipFiles.push({ path: saved.path, url: saved.url, name: clip.name || path.basename(clip.path) });
    }
  });
  if (format.needsClips && !clipFiles.length) {
    throw new Error("Не удалось сохранить видеокуски. Загрузите файлы ещё раз.");
  }

  const imageFiles = [];
  (input.images || []).forEach((image, index) => {
    if (image?.dataUrl) {
      const saved = assets.saveDataUrl(jobId, image.dataUrl, `img_${index}.png`);
      imageFiles.push({ path: saved.path, url: saved.url });
    }
  });

  const job = {
    id: jobId,
    userId: input.userId || null,
    guestId: input.guestId || null,
    materialId: input.materialId || null,
    format: format.id,
    stylePreset: format.stylePreset,
    topic: String(input.topic || "").slice(0, 160),
    idea: String(input.idea || "").slice(0, 2000),
    editNotes: String(input.editNotes || "").slice(0, 1500),
    palette: normalizePalette(input.palette || { mode: "auto" }),
    thesis: String(input.thesis || "").slice(0, 500),
    cta: String(input.cta || "").slice(0, 200),
    brief: input.brief || null,
    durationSec,
    status: "queued",
    stage: "В очереди",
    progress: 0,
    estimatedCostUsd: cost.estimatedCostUsd,
    actualCostUsd: 0,
    error: "",
    resultUrl: "",
    previewUrl: "",
    plan: null,
    subtitleSegments: [],
    clips: clipFiles,
    images: imageFiles,
    providerTaskIds: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  withDb((db) => {
    if (!db.videoJobs) db.videoJobs = [];
    db.videoJobs.push(job);
  });

  processVideoQueue().catch(() => {});
  return publicVideoJob(job);
}

function getVideoJob(jobId, owner) {
  return publicVideoJob(findOwnedVideoJob(jobId, owner));
}

function listVideoJobs(owner) {
  const db = readDb();
  return (db.videoJobs || [])
    .filter((job) => {
      if (owner?.user?.id) return job.userId === owner.user.id;
      if (owner?.guestId) return job.guestId === owner.guestId;
      return false;
    })
    .slice(-20)
    .map(publicVideoJob);
}

function cancelVideoJob(jobId, owner) {
  const job = findOwnedVideoJob(jobId, owner);
  if (!job) throw new Error("Задача не найдена.");
  if (["completed", "failed", "cancelled"].includes(job.status)) {
    return publicVideoJob(job);
  }
  return updateJob(jobId, {
    status: "cancelled",
    stage: "Отменено",
    progress: 100,
    error: "Отменено пользователем"
  });
}

function updateSubtitles(jobId, owner, segments) {
  const job = findOwnedVideoJob(jobId, owner);
  if (!job) throw new Error("Задача не найдена.");
  if (job.format !== "talking_head") throw new Error("Субтитры доступны только для говорящей головы.");
  const clean = (segments || []).map((item) => ({
    start: Number(item.start) || 0,
    end: Number(item.end) || 0,
    text: String(item.text || "").slice(0, 180)
  }));
  return updateJob(jobId, { subtitleSegments: clean });
}

async function rebuildTalkingHead(jobId, owner, options = {}) {
  const job = findOwnedVideoJob(jobId, owner);
  if (!job) throw new Error("Задача не найдена.");
  if (job.format !== "talking_head") throw new Error("Пересборка только для говорящей головы.");
  const editNotes = options.editNotes != null ? String(options.editNotes).slice(0, 1500) : (job.editNotes || "");
  const palette = normalizePalette(options.palette || job.palette || { mode: "auto" });
  const retranscribe = options.retranscribe === true || !(job.subtitleSegments || []).length;
  updateJob(jobId, {
    status: "rendering",
    stage: retranscribe ? "Новая монтажная шкала" : "Пересборка оформления",
    progress: 15,
    error: "",
    editNotes,
    palette
  });
  try {
    const version = Date.now();
    const output = path.join(assets.videoRoot(jobId), `final_${version}.mp4`);
    const produced = await produceTalkingHead({
      clips: (job.clips || []).map((item) => item.path),
      outputPath: output,
      editNotes,
      title: job.topic || job.idea || "",
      idea: job.idea || job.topic || "",
      phrases: retranscribe ? null : (job.subtitleSegments || []),
      words: retranscribe ? null : (job.words || null),
      mode: retranscribe ? "full" : "overlays",
      remake: true,
      previousPreferences: job.preferences || null,
      palette,
      jobId,
      onProgress: ({ progress, stage }) => updateJob(jobId, { progress, stage, status: "rendering" })
    });
    const resultUrl = `${assets.publicUrl(produced.outputPath)}?v=${version}`;
    const canonical = path.join(assets.videoRoot(jobId), "final.mp4");
    try { fs.copyFileSync(produced.outputPath, canonical); } catch (error) { /* ignore */ }
    const published = updateJob(jobId, {
      status: "completed",
      stage: "Готово",
      progress: 100,
      resultUrl,
      previewUrl: resultUrl,
      subtitleSegments: produced.subtitleSegments,
      graphicEvents: produced.graphicEvents,
      animatedScene: produced.animatedScene || null,
      pngLayers: produced.pngLayers || [],
      pngAssets: produced.pngAssets || [],
      objectPlan: produced.objectPlan || null,
      drawnEvents: produced.drawnEvents || [],
      sentenceActions: produced.sentenceActions || [],
      timings: produced.timings || null,
      sfxEvents: produced.sfxEvents || [],
      engine: produced.engine || null,
      hyperframes: produced.hyperframes || null,
      remotion: produced.remotion || null,
      broll: produced.broll || null,
      preferences: produced.preferences || null,
      skillVersion: produced.skillVersion || "",
      montageVersion: produced.montageVersion,
      words: (produced.words || []).slice(0, 400),
      editNotes,
      palette
    });
    attachToMaterial(job, resultUrl);
    return published;
  } catch (error) {
    return updateJob(jobId, {
      status: "failed",
      stage: "Ошибка",
      error: String(error.message || error).slice(0, 400)
    });
  }
}

function attachToMaterial(job, resultUrl) {
  if (!job.materialId) return;
  withDb((db) => {
    const material = db.materials.find((item) => item.id === job.materialId);
    if (!material) return;
    material.videoUrl = resultUrl;
    material.downloadUrl = resultUrl;
    material.videoPath = path.join(config.storagePath, resultUrl.replace(/^\/media\//, "").replace(/\//g, path.sep));
    material.status = "completed";
    material.readyAt = new Date().toISOString();
  });
}

async function processVideoQueue() {
  if (processing) return;
  processing = true;
  try {
    for (;;) {
      const job = withDb((db) => {
        if (!db.videoJobs) db.videoJobs = [];
        const next = db.videoJobs.find((item) => item.status === "queued");
        if (!next) return null;
        next.status = "planning";
        next.stage = "Сценарий";
        next.progress = 5;
        next.updatedAt = new Date().toISOString();
        return { ...next };
      });
      if (!job) break;
      try {
        await runVideoJob(job);
      } catch (error) {
        updateJob(job.id, {
          status: "failed",
          stage: "Ошибка",
          progress: 100,
          error: String(error.message || error).slice(0, 400)
        });
      }
    }
  } finally {
    processing = false;
  }
}

async function runVideoJob(jobSnapshot) {
  const fresh = readDb().videoJobs.find((item) => item.id === jobSnapshot.id);
  if (!fresh || fresh.status === "cancelled") return;

  updateJob(fresh.id, { status: "planning", stage: "Сценарий", progress: 10 });
  const plan = await planVideo({
    format: fresh.format,
    topic: fresh.topic,
    idea: fresh.idea,
    durationSec: fresh.durationSec,
    stylePreset: fresh.stylePreset,
    brief: fresh.brief,
    thesis: fresh.thesis,
    cta: fresh.cta
  });
  updateJob(fresh.id, { plan, progress: 25, stage: "Подготовка ассетов", status: "generating_assets" });

  if (fresh.format === "infographic") {
    await runInfographic(fresh, plan);
  } else if (fresh.format === "talking_head") {
    await runTalkingHead(fresh, plan);
  } else if (fresh.format === "realistic" || fresh.format === "cartoon") {
    await runGeneratedVideo(fresh, plan);
  } else {
    throw new Error("Неподдерживаемый формат.");
  }
}

async function runInfographic(job, plan) {
  const scenes = [];
  for (let index = 0; index < plan.scenes.length; index += 1) {
    const scene = plan.scenes[index];
    updateJob(job.id, {
      progress: 25 + Math.round((index / Math.max(plan.scenes.length, 1)) * 45),
      stage: `Кадр ${index + 1} из ${plan.scenes.length}`
    });
    let imagePath = job.images?.[index]?.path || "";
    if (!imagePath) {
      try {
        const image = await ai.generateImage({ prompt: scene.imagePrompt });
        if (image.imageBase64) {
          const saved = assets.saveBase64(job.id, image.imageBase64, `scene_${index + 1}.png`);
          imagePath = saved.path;
        }
      } catch (error) {
        imagePath = "";
      }
    }
    scenes.push({
      ...scene,
      imagePath,
      title: scene.onScreenText
    });
  }
  updateJob(job.id, { status: "rendering", stage: "Монтаж инфографики", progress: 80 });
  const output = path.join(assets.videoRoot(job.id), "final.mp4");
  await renderInfographicReel({ scenes, outputPath: output });
  finishJob(job, output);
}

async function runTalkingHead(job, plan) {
  const clips = (job.clips || []).map((item) => item.path).filter((file) => fs.existsSync(file));
  if (!clips.length) throw new Error("Видеокуски не найдены.");

  updateJob(job.id, { stage: "Монтажная шкала", progress: 8, status: "generating_assets" });
  const version = Date.now();
  const output = path.join(assets.videoRoot(job.id), `final_${version}.mp4`);
  const produced = await produceTalkingHead({
    clips,
    outputPath: output,
    editNotes: job.editNotes || "",
    title: job.topic || "",
    idea: job.idea || "",
    phrases: null,
    mode: "full",
    remake: false,
    previousPreferences: null,
    palette: job.palette || { mode: "auto" },
    jobId: job.id,
    onProgress: ({ progress, stage }) => updateJob(job.id, { progress, stage, status: "rendering" })
  });
  const canonical = path.join(assets.videoRoot(job.id), "final.mp4");
  try { fs.copyFileSync(produced.outputPath, canonical); } catch (error) { /* ignore */ }
  updateJob(job.id, {
    subtitleSegments: produced.subtitleSegments,
    graphicEvents: produced.graphicEvents,
    animatedScene: produced.animatedScene || null,
    pngLayers: produced.pngLayers || [],
    pngAssets: produced.pngAssets || [],
    objectPlan: produced.objectPlan || null,
    drawnEvents: produced.drawnEvents || [],
    sentenceActions: produced.sentenceActions || [],
    timings: produced.timings || null,
    sfxEvents: produced.sfxEvents || [],
    engine: produced.engine || null,
    hyperframes: produced.hyperframes || null,
    remotion: produced.remotion || null,
    broll: produced.broll || null,
    preferences: produced.preferences || null,
    skillVersion: produced.skillVersion || "",
    montageVersion: produced.montageVersion,
    words: (produced.words || []).slice(0, 400)
  });
  finishJob(job, produced.outputPath, { version });
}

function recoverStuckVideoJobs() {
  const staleMs = 8 * 60 * 1000;
  const now = Date.now();
  let restarted = 0;
  withDb((db) => {
    (db.videoJobs || []).forEach((job) => {
      if (!["planning", "generating_assets", "rendering"].includes(job.status)) return;
      const updated = new Date(job.updatedAt || job.createdAt || 0).getTime();
      if (!updated || now - updated < staleMs) return;
      job.status = "queued";
      job.stage = "Повтор после зависания";
      job.progress = 0;
      job.error = "";
      job.updatedAt = new Date().toISOString();
      restarted += 1;
    });
  });
  if (restarted) processVideoQueue().catch(() => {});
  return restarted;
}

async function runGeneratedVideo(job, plan) {
  const provider = getProvider();
  if (!provider) throw new Error(unavailableMessage());
  const engine = resolveEngine(job.format);
  const sceneVideos = [];
  let actualCost = 0;

  for (let index = 0; index < plan.scenes.length; index += 1) {
    const current = readDb().videoJobs.find((item) => item.id === job.id);
    if (!current || current.status === "cancelled") return;

    const scene = plan.scenes[index];
    updateJob(job.id, {
      progress: 25 + Math.round((index / Math.max(plan.scenes.length, 1)) * 50),
      stage: `Сцена ${index + 1}: кадр`
    });

    const image = await ai.generateImage({ prompt: scene.imagePrompt });
    if (!image.imageBase64) throw new Error(`Не удалось создать кадр для сцены ${index + 1}.`);
    const frame = assets.saveBase64(job.id, image.imageBase64, `frame_${index + 1}.png`);
    const dataUri = `data:image/png;base64,${image.imageBase64}`;

    updateJob(job.id, { stage: `Сцена ${index + 1}: движение` });
    const created = await provider.createGeneration({
      model: engine.model,
      prompt: `${scene.motionPrompt || ""}. ${scene.narration || ""}`.trim(),
      imageDataUri: dataUri,
      duration: Math.min(5, Math.max(3, scene.durationSec || 4)),
      ratio: "768:1280"
    });

    const taskIds = [...(current.providerTaskIds || []), created.taskId];
    updateJob(job.id, { providerTaskIds: taskIds });

    const scenePath = path.join(assets.videoRoot(job.id), `scene_${index + 1}.mp4`);
    await waitAndDownload(provider, created.taskId, scenePath);
    sceneVideos.push(scenePath);
    actualCost += Number(((engine.usdPerSecond || 0.05) * 4).toFixed(2));
    updateJob(job.id, { actualCostUsd: Number(actualCost.toFixed(2)) });
  }

  updateJob(job.id, { status: "rendering", stage: "Финальный монтаж", progress: 85 });
  const output = path.join(assets.videoRoot(job.id), "final.mp4");
  await concatVideoFiles(sceneVideos, output);
  finishJob(job, output);
}

async function waitAndDownload(provider, taskId, outputPath) {
  const started = Date.now();
  for (;;) {
    if (Date.now() - started > 8 * 60 * 1000) {
      throw new Error("Генерация сцены превысила время ожидания.");
    }
    const task = await provider.getTask(taskId);
    if (task.failed) throw new Error("Провайдер видео отклонил сцену.");
    if (task.done) {
      await provider.downloadResult(taskId, outputPath);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
}

function finishJob(job, outputPath, { version } = {}) {
  const base = assets.publicUrl(outputPath);
  const resultUrl = version ? `${base}?v=${version}` : base;
  updateJob(job.id, {
    status: "completed",
    stage: "Готово",
    progress: 100,
    resultUrl,
    previewUrl: resultUrl,
    error: ""
  });
  attachToMaterial(job, resultUrl);
}

setInterval(() => {
  recoverStuckVideoJobs();
  processVideoQueue().catch(() => {});
}, 2000).unref?.();

// Поднятый после рестарта «зависший» статус вернём в очередь
recoverStuckVideoJobs();

module.exports = {
  enqueueVideoJob,
  getVideoJob,
  listVideoJobs,
  cancelVideoJob,
  updateSubtitles,
  rebuildTalkingHead,
  processVideoQueue,
  publicVideoJob,
  estimateCostUsd,
  recoverStuckVideoJobs
};
