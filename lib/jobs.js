const fs = require("fs");
const path = require("path");
const { config } = require("./config");
const { withDb, id, publicMaterial } = require("./store");
const ai = require("../ai");
const { renderPhotoReel, renderColorTitleReel } = require("./render");

let processing = false;

function enqueueMaterials({ userId, guestId, brief, strategy, plan, files }) {
  return withDb((db) => {
    const queued = db.jobs.filter((job) => job.status === "queued" || job.status === "processing").length;
    if (queued >= config.limits.maxGlobalQueuedJobs) {
      throw new Error("Очередь переполнена. Попробуйте позже.");
    }
    const ownerKey = userId || guestId || "guest";
    const jobs = [];
    const materials = [];
    (plan || []).slice(0, 7).forEach((item, index) => {
      const materialId = id("mat");
      const jobId = id("job");
      const material = {
        id: materialId,
        userId: userId || null,
        guestId: guestId || null,
        topic: item.topic,
        format: item.format,
        text: "",
        caption: "",
        slides: [],
        imageUrl: "",
        videoUrl: "",
        downloadUrl: "",
        status: "queued",
        demo: false,
        readyAt: null,
        expiresAt: null
      };
      const job = {
        id: jobId,
        userId: userId || null,
        guestId: guestId || null,
        ownerKey,
        materialId,
        format: item.format,
        title: item.topic,
        status: "queued",
        stage: "В очереди",
        planItem: item,
        brief,
        strategy,
        files: files || [],
        error: "",
        createdAt: new Date().toISOString()
      };
      db.materials.push(material);
      db.jobs.push(job);
      jobs.push(job);
      materials.push(publicMaterial(material));
    });
    if (userId) {
      const user = db.users.find((item) => item.id === userId);
      if (user) {
        const count = jobs.length;
        if (user.weekRemaining > 0) user.weekRemaining = Math.max(0, user.weekRemaining - count);
        else user.freeUsed = Math.min((user.freeUsed || 0) + count, config.limits.freeMaterials);
      }
    }
    return { jobs, materials };
  });
}

function listJobs(owner) {
  const db = require("./store").readDb();
  const jobs = db.jobs.filter((job) => {
    if (owner.user?.id) return job.userId === owner.user.id;
    if (owner.guestId) return job.guestId === owner.guestId;
    return false;
  }).slice(-30);
  const materials = db.materials.filter((material) => {
    if (owner.user?.id) return material.userId === owner.user.id;
    if (owner.guestId) return material.guestId === owner.guestId;
    return false;
  }).map(publicMaterial);
  return { jobs, materials };
}

async function processQueue() {
  if (processing) return;
  processing = true;
  try {
    for (;;) {
      const job = withDb((db) => {
        const next = db.jobs.find((item) => item.status === "queued");
        if (!next) return null;
        next.status = "processing";
        next.stage = "Подготовка текста";
        return { ...next };
      });
      if (!job) break;
      try {
        await runJob(job);
      } catch (error) {
        withDb((db) => {
          const current = db.jobs.find((item) => item.id === job.id);
          const material = db.materials.find((item) => item.id === job.materialId);
          if (current) {
            current.status = "failed";
            current.stage = "Ошибка";
            current.error = String(error.message || error).slice(0, 400);
          }
          if (material) material.status = "failed";
        });
      }
    }
  } finally {
    processing = false;
  }
}

async function runJob(job) {
  const update = (stage) => withDb((db) => {
    const current = db.jobs.find((item) => item.id === job.id);
    if (current) current.stage = stage;
  });

  update("Подготовка текста");
  const generated = await ai.generateMaterial({
    brief: job.brief,
    strategy: job.strategy,
    planItem: job.planItem
  });

  let imageUrl = "";
  let imagePath = "";
  if (job.format === "post" || job.format === "carousel") {
    update("Обработка изображений");
    try {
      const image = await ai.generateImage({
        prompt: `Спокойное изображение для публикации «${job.planItem.topic}». Без текста на картинке.`
      });
      if (image.imageBase64) {
        imagePath = path.join(config.storagePath, `${job.materialId}.png`);
        fs.writeFileSync(imagePath, Buffer.from(image.imageBase64, "base64"));
        imageUrl = `/media/${path.basename(imagePath)}`;
      } else if (image.imageUrl) {
        imageUrl = image.imageUrl;
      }
    } catch (error) {
      // keep text even if image failed
    }
  }

  const slides = (generated.slides || []).map((slide, index) => ({
    text: slide.text || `Слайд ${index + 1}`,
    imageUrl: index === 0 ? imageUrl : ""
  }));

  let videoUrl = "";
  let videoPath = "";
  if (job.format === "reel") {
    update("Монтаж видео");
    videoPath = path.join(config.storagePath, `${job.materialId}.mp4`);
    const photos = (job.files || [])
      .filter((file) => file.kind === "photo" && file.dataUrl)
      .map((file, index) => {
        const out = path.join(config.dataPath, "tmp", `${job.id}_${index}.jpg`);
        const base64 = file.dataUrl.split(",")[1];
        fs.writeFileSync(out, Buffer.from(base64, "base64"));
        return out;
      });
    const videos = (job.files || []).filter((file) => file.kind === "video");
    const reelType = job.planItem.reelType || "photos";
    if (photos.length) {
      await renderPhotoReel({
        photos,
        title: job.planItem.topic,
        outputPath: videoPath
      });
    } else {
      await renderColorTitleReel({
        title: job.planItem.topic || "Рилс",
        outputPath: videoPath
      });
    }
    if (videos.length && reelType !== "photos") {
      // Исходные видеофайлы в браузерном dataUrl пилота не сохраняем целиком; фото-ролик и title-ролик закрывают обязательный MP4.
    }
    if (fs.existsSync(videoPath)) videoUrl = `/media/${path.basename(videoPath)}`;
    photos.forEach((file) => { try { fs.unlinkSync(file); } catch (error) { /* ignore */ } });
  }

  update("Сохранение");
  const readyAt = new Date();
  const expiresAt = new Date(readyAt.getTime() + config.contentTtlHours * 60 * 60 * 1000);
  withDb((db) => {
    const current = db.jobs.find((item) => item.id === job.id);
    const material = db.materials.find((item) => item.id === job.materialId);
    if (current) {
      current.status = "completed";
      current.stage = "Готово";
    }
    if (material) {
      material.text = generated.text || "";
      material.caption = generated.caption || "";
      material.slides = slides;
      material.imageUrl = imageUrl;
      material.imagePath = imagePath;
      material.videoUrl = videoUrl;
      material.videoPath = videoPath;
      material.downloadUrl = videoUrl || imageUrl || "";
      material.status = "completed";
      material.demo = !!generated.demo;
      material.readyAt = readyAt.toISOString();
      material.expiresAt = expiresAt.toISOString();
    }
  });
}

setInterval(() => {
  processQueue().catch(() => {});
}, 1500).unref?.();

module.exports = {
  enqueueMaterials,
  listJobs,
  processQueue
};
