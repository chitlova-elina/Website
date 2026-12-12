const fs = require("fs");
const path = require("path");
const { config } = require("./config");
const { withDb, id, publicMaterial } = require("./store");
const ai = require("../ai");
let processing = false;

function normalizeReelType(value) {
  const map = {
    talking: "talking_head",
    talking_head: "talking_head",
    demo: "infographic",
    photos: "infographic",
    infographic: "infographic",
    // realistic/cartoon пока отключены до запуска — откатываем в инфографику
    realistic: "infographic",
    cartoon: "infographic"
  };
  return map[value] || "infographic";
}

async function waitForVideoJob(jobId) {
  const video = require("./video");
  const started = Date.now();
  for (;;) {
    if (Date.now() - started > (config.limits.renderTimeoutMs || 1800000)) {
      return { status: "failed", error: "Сборка видео превысила время ожидания." };
    }
    const db = require("./store").readDb();
    const job = (db.videoJobs || []).find((item) => item.id === jobId);
    if (!job) return { status: "failed", error: "Видеозадача потеряна." };
    if (["completed", "failed", "cancelled"].includes(job.status)) {
      return video.publicVideoJob(job);
    }
    withDb((store) => {
      const materialJob = store.jobs.find((item) => item.materialId === job.materialId && item.status === "processing");
      if (materialJob) {
        materialJob.stage = `Видео: ${job.stage || job.status}`;
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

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
  let imageError = "";
  let slidePaths = [];
  // Слайды только у карусели. Для post/reel AI иногда ошибочно присылает slides — отбрасываем.
  let slides = [];
  if (job.format === "carousel") {
    slides = (generated.slides || []).map((slide, index) => ({
      text: slide.text || `Слайд ${index + 1}`,
      imageUrl: ""
    }));
  }

  if (job.format === "post") {
    update("Обработка изображений");
    try {
      const image = await ai.generateImage({
        prompt: [
          `Квадратное изображение 1:1 для статичного поста «${job.planItem.topic}».`,
          generated.text ? `Смысл публикации: ${String(generated.text).slice(0, 280)}` : "",
          "Показывать сцену целиком: люди, животные и фон без сильного кропа лиц.",
          "Без текста на картинке, без логотипов, чистый коммерческий стиль."
        ].filter(Boolean).join(" ")
      });
      const saved = saveGeneratedImage(job.materialId, image, "_post");
      imagePath = saved.imagePath;
      imageUrl = saved.imageUrl;
      if (!imageUrl) imageError = "AI не вернула файл изображения для поста.";
    } catch (error) {
      imageError = String(error.message || error).slice(0, 400);
    }
  } else if (job.format === "carousel") {
    if (!slides.length) {
      slides = Array.from({ length: 5 }, (_, index) => ({
        text: `Слайд ${index + 1}`,
        imageUrl: ""
      }));
    }
    const errors = [];
    for (let index = 0; index < slides.length; index += 1) {
      update(`Изображение слайда ${index + 1} из ${slides.length}`);
      try {
        const image = await ai.generateImage({
          prompt: [
            `Квадратное изображение 1:1 для слайда ${index + 1} карусели «${job.planItem.topic}».`,
            `Смысл слайда: ${slides[index].text}.`,
            "Показывать сцену целиком, без сильного кропа лиц и без текста на картинке.",
            "Чистый коммерческий стиль, без логотипов."
          ].join(" ")
        });
        const saved = saveGeneratedImage(job.materialId, image, `_slide${index + 1}`);
        slides[index] = { ...slides[index], imageUrl: saved.imageUrl };
        if (saved.imagePath) slidePaths.push(saved.imagePath);
        if (index === 0) {
          imageUrl = saved.imageUrl;
          imagePath = saved.imagePath;
        }
      } catch (error) {
        errors.push(`Слайд ${index + 1}: ${String(error.message || error).slice(0, 160)}`);
      }
    }
    if (errors.length) imageError = errors.join(" · ").slice(0, 400);
  }

  let videoUrl = "";
  let videoPath = "";
  if (job.format === "reel") {
    update("Очередь видео");
    const video = require("./video");
    const reelType = normalizeReelType(job.planItem?.reelType);
    const clips = Array.isArray(job.planItem?.reelClips) ? job.planItem.reelClips : [];
    const created = video.enqueueVideoJob({
      userId: job.userId || null,
      guestId: job.guestId || null,
      materialId: job.materialId,
      format: reelType,
      topic: job.planItem?.topic || job.title || "",
      idea: job.planItem?.reelIdea || job.planItem?.thesis || "",
      editNotes: job.planItem?.editNotes || "",
      palette: job.planItem?.palette || { mode: "auto" },
      thesis: job.planItem?.thesis || "",
      cta: job.planItem?.cta || "",
      brief: job.brief || null,
      durationSec: job.planItem?.reelDuration || 15,
      clips,
      images: (job.files || [])
        .filter((file) => file.kind === "photo" && file.dataUrl)
        .map((file) => ({ dataUrl: file.dataUrl, name: file.name }))
    });
    update(`Видео: ${created.stage || "в очереди"}`);
    const finished = await waitForVideoJob(created.id);
    if (finished.status === "failed" || finished.status === "cancelled") {
      throw new Error(finished.error || "Видео не собралось.");
    }
    videoUrl = finished.resultUrl || "";
    if (videoUrl) {
      videoPath = path.join(config.storagePath, videoUrl.replace(/^\/media\//, "").replace(/\//g, path.sep));
    }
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
      material.format = job.format || material.format || job.planItem?.format || "post";
      material.text = generated.text || "";
      material.caption = generated.caption || "";
      material.slides = material.format === "carousel" ? slides : [];
      material.slidePaths = material.format === "carousel" ? slidePaths : [];
      material.imageUrl = imageUrl;
      material.imagePath = imagePath;
      material.imageError = imageError;
      material.imageNote = material.imageNote || "";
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

function saveGeneratedImage(materialId, image, suffix = "") {
  fs.mkdirSync(config.storagePath, { recursive: true });
  if (image.imageBase64) {
    const imagePath = path.join(config.storagePath, `${materialId}${suffix}_${Date.now()}.png`);
    fs.writeFileSync(imagePath, Buffer.from(image.imageBase64, "base64"));
    return { imagePath, imageUrl: `/media/${path.basename(imagePath)}` };
  }
  if (image.imageUrl) return { imagePath: "", imageUrl: image.imageUrl };
  throw new Error("OpenAI вернула пустое изображение.");
}

function findOwnedMaterial(materialId, owner) {
  const db = require("./store").readDb();
  const material = db.materials.find((item) => item.id === materialId);
  if (!material) return null;
  if (owner?.user?.id && material.userId === owner.user.id) return material;
  if (owner?.guestId && material.guestId === owner.guestId) return material;
  // материал создан гостем, потом пользователь вошёл — разрешаем правку и привязываем
  if (owner?.user?.id && !material.userId) return material;
  return null;
}

async function applyMaterialImage({ materialId, owner, imageBase64, mimeType, note, mode }) {
  const dbMaterial = findOwnedMaterial(materialId, owner);
  if (!dbMaterial) {
    throw new Error("Материал не найден. Обновите страницу результатов или войдите в тот же аккаунт.");
  }
  const materialPublic = publicMaterial(dbMaterial);
  const cleanNote = String(note || "").trim();
  let imageUrl = "";
  let imagePath = "";
  let imageError = "";
  let action = mode;

  // Если просят пересборку, но есть новое фото или уже сохранённое — правим через edit.
  if (action === "regenerate" && imageBase64) action = "edit";
  if (action === "regenerate" && !imageBase64 && dbMaterial?.imagePath && fs.existsSync(dbMaterial.imagePath) && cleanNote) {
    action = "edit-existing";
  }

  if (action === "upload" && imageBase64) {
    const ext = (mimeType || "").includes("jpeg") || (mimeType || "").includes("jpg") ? "jpg" : "png";
    fs.mkdirSync(config.storagePath, { recursive: true });
    imagePath = path.join(config.storagePath, `${materialId}_user_${Date.now()}.${ext}`);
    fs.writeFileSync(imagePath, Buffer.from(imageBase64, "base64"));
    imageUrl = `/media/${path.basename(imagePath)}`;
  } else if (action === "regenerate") {
    const existingSlides = Array.isArray(dbMaterial.slides) ? dbMaterial.slides : [];
    if (dbMaterial.format === "carousel" && existingSlides.length > 1) {
      const nextSlides = [];
      const nextPaths = [];
      const errors = [];
      for (let index = 0; index < existingSlides.length; index += 1) {
        try {
          const image = await ai.generateImage({
            prompt: [
              `Квадратное изображение 1:1 для слайда ${index + 1} карусели «${materialPublic.topic || "материал"}».`,
              `Смысл слайда: ${existingSlides[index].text || ""}.`,
              "Показывать сцену целиком, без сильного кропа лиц и без текста на картинке.",
              cleanNote ? `Правки пользователя: ${cleanNote}` : "",
              "Чистый коммерческий стиль, без логотипов."
            ].filter(Boolean).join(" ")
          });
          const saved = saveGeneratedImage(materialId, image, `_slide${index + 1}`);
          nextSlides.push({ ...existingSlides[index], imageUrl: saved.imageUrl });
          if (saved.imagePath) nextPaths.push(saved.imagePath);
          if (index === 0) {
            imageUrl = saved.imageUrl;
            imagePath = saved.imagePath;
          }
        } catch (error) {
          nextSlides.push({ ...existingSlides[index], imageUrl: existingSlides[index].imageUrl || "" });
          errors.push(`Слайд ${index + 1}: ${String(error.message || error).slice(0, 120)}`);
        }
      }
      if (!imageUrl && nextSlides[0]?.imageUrl) imageUrl = nextSlides[0].imageUrl;
      if (errors.length && !imageUrl) {
        throw new Error(errors.join(" · ").slice(0, 400) || "Не удалось пересобрать карусель.");
      }
      imageError = errors.join(" · ").slice(0, 400);
      return withDb((db) => {
        const material = db.materials.find((item) => item.id === materialId);
        if (!material) throw new Error("Материал не найден.");
        if (owner?.user?.id && !material.userId) material.userId = owner.user.id;
        material.slides = nextSlides;
        material.slidePaths = nextPaths;
        material.imageUrl = imageUrl || material.imageUrl;
        material.imagePath = imagePath || material.imagePath || "";
        material.downloadUrl = material.videoUrl || imageUrl || material.downloadUrl;
        material.imageError = imageError;
        material.readyAt = new Date().toISOString();
        if (cleanNote) material.imageNote = cleanNote;
        return publicMaterial(material);
      });
    }
    const prompt = [
      `Квадратное изображение 1:1 для публикации «${materialPublic.topic || "материал"}».`,
      "Показывать сцену целиком, без сильного кропа лиц.",
      "Без текста на картинке, чистый коммерческий стиль.",
      cleanNote ? `Правки пользователя: ${cleanNote}` : ""
    ].filter(Boolean).join(" ");
    try {
      const image = await ai.generateImage({ prompt });
      const saved = saveGeneratedImage(materialId, image);
      imagePath = saved.imagePath;
      imageUrl = saved.imageUrl;
    } catch (error) {
      imageError = String(error.message || error).slice(0, 400);
      throw new Error(imageError || "Не удалось пересобрать изображение.");
    }
  } else if ((action === "edit" && imageBase64) || action === "edit-existing") {
    const ext = (mimeType || "").includes("jpeg") || (mimeType || "").includes("jpg") ? "jpg" : "png";
    const tmp = path.join(config.dataPath, "tmp", `${materialId}_edit_${Date.now()}.${ext}`);
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    let sourceMime = mimeType || "image/png";
    try {
      if (action === "edit-existing") {
        fs.copyFileSync(dbMaterial.imagePath, tmp);
        sourceMime = dbMaterial.imagePath.toLowerCase().endsWith(".jpg") || dbMaterial.imagePath.toLowerCase().endsWith(".jpeg")
          ? "image/jpeg"
          : "image/png";
      } else {
        fs.writeFileSync(tmp, Buffer.from(imageBase64, "base64"));
      }

      const existingSlides = Array.isArray(dbMaterial.slides) ? dbMaterial.slides : [];
      if (dbMaterial.format === "carousel" && existingSlides.length) {
        const nextSlides = [];
        const nextPaths = [];
        const errors = [];
        for (let index = 0; index < existingSlides.length; index += 1) {
          try {
            const image = await ai.editImage({
              prompt: [
                `Сделай квадратное изображение 1:1 для слайда ${index + 1} карусели «${materialPublic.topic || "материал"}».`,
                `Смысл этого слайда: ${existingSlides[index].text || ""}.`,
                "Сохрани внешность человека с исходного фото: это одна и та же конкретная личность на всех слайдах карусели.",
                cleanNote || "Человек с фото должен быть главным героем сцены.",
                "Показывать сцену целиком, без сильного кропа лиц, без текста и логотипов на картинке."
              ].filter(Boolean).join(" "),
              filePath: tmp,
              mimeType: sourceMime
            });
            const saved = saveGeneratedImage(materialId, image, `_slide${index + 1}_edit`);
            nextSlides.push({ ...existingSlides[index], imageUrl: saved.imageUrl });
            if (saved.imagePath) nextPaths.push(saved.imagePath);
            if (index === 0) {
              imageUrl = saved.imageUrl;
              imagePath = saved.imagePath;
            }
          } catch (error) {
            nextSlides.push({ ...existingSlides[index], imageUrl: existingSlides[index].imageUrl || "" });
            errors.push(`Слайд ${index + 1}: ${String(error.message || error).slice(0, 120)}`);
          }
        }
        if (!imageUrl && nextSlides[0]?.imageUrl) imageUrl = nextSlides[0].imageUrl;
        if (!imageUrl && errors.length) {
          throw new Error(errors.join(" · ").slice(0, 400) || "Не удалось применить правку ко всем слайдам.");
        }
        imageError = errors.join(" · ").slice(0, 400);
        return withDb((db) => {
          const material = db.materials.find((item) => item.id === materialId);
          if (!material) throw new Error("Материал не найден.");
          if (owner?.user?.id && !material.userId) material.userId = owner.user.id;
          material.slides = nextSlides;
          material.slidePaths = nextPaths;
          material.imageUrl = imageUrl || material.imageUrl;
          material.imagePath = imagePath || material.imagePath || "";
          material.downloadUrl = material.videoUrl || imageUrl || material.downloadUrl;
          material.imageError = imageError;
          material.readyAt = new Date().toISOString();
          if (cleanNote) material.imageNote = cleanNote;
          return publicMaterial(material);
        });
      }

      const image = await ai.editImage({
        prompt: cleanNote || "Улучши изображение для коммерческой публикации, без текста на картинке.",
        filePath: tmp,
        mimeType: sourceMime
      });
      const saved = saveGeneratedImage(materialId, image, "_edit");
      imagePath = saved.imagePath;
      imageUrl = saved.imageUrl;
    } catch (error) {
      imageError = String(error.message || error).slice(0, 400);
      throw new Error(imageError || "Не удалось поправить изображение через AI.");
    } finally {
      try { fs.unlinkSync(tmp); } catch (error) { /* ignore */ }
    }
  } else {
    throw new Error("Нужно фото или запрос на пересборку.");
  }

  return withDb((db) => {
    const material = db.materials.find((item) => item.id === materialId);
    if (!material) throw new Error("Материал не найден.");
    if (owner?.user?.id && !material.userId) material.userId = owner.user.id;
    if (imageUrl) {
      material.imageUrl = imageUrl;
      material.imagePath = imagePath || material.imagePath || "";
      material.downloadUrl = material.videoUrl || imageUrl;
      material.imageError = imageError;
      material.readyAt = new Date().toISOString();
      if (material.format === "carousel" && Array.isArray(material.slides) && material.slides.length) {
        material.slides = material.slides.map((slide, index) => (
          index === 0 ? { ...slide, imageUrl } : slide
        ));
      } else if (material.format !== "carousel") {
        material.slides = [];
        material.slidePaths = [];
      }
    } else if (imageError) {
      material.imageError = imageError;
    }
    if (cleanNote) material.imageNote = cleanNote;
    return publicMaterial(material);
  });
}

setInterval(() => {
  processQueue().catch(() => {});
}, 1500).unref?.();

async function applySlideImage({ materialId, owner, slideIndex, slideText, note, imageBase64, mimeType }) {
  const dbMaterial = findOwnedMaterial(materialId, owner);
  if (!dbMaterial) throw new Error("Материал не найден.");
  if (dbMaterial.format !== "carousel") throw new Error("Это не карусель.");
  const slides = Array.isArray(dbMaterial.slides) ? dbMaterial.slides : [];
  if (slideIndex < 0 || slideIndex >= slides.length) throw new Error(`Слайд ${slideIndex + 1} не существует.`);
  const cleanNote = String(note || "").trim();
  const topic = dbMaterial.topic || "материал";
  const text = slideText || slides[slideIndex]?.text || `Слайд ${slideIndex + 1}`;
  let saved;
  if (imageBase64) {
    const ext = (mimeType || "").includes("jpeg") || (mimeType || "").includes("jpg") ? "jpg" : "png";
    const tmp = path.join(config.dataPath, "tmp", `${materialId}_slide_${slideIndex}_${Date.now()}.${ext}`);
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, Buffer.from(imageBase64, "base64"));
    try {
      const image = await ai.editImage({
        prompt: [
          `Сделай квадратное изображение 1:1 для слайда ${slideIndex + 1} карусели «${topic}».`,
          `Смысл слайда: ${text}.`,
          "Сохрани внешность человека с исходного фото: это одна и та же конкретная личность на всех слайдах.",
          cleanNote || "Человек с фото должен быть главным героем сцены.",
          "Показывать сцену целиком, без сильного кропа лиц, без текста и логотипов."
        ].filter(Boolean).join(" "),
        filePath: tmp,
        mimeType: mimeType || "image/png"
      });
      saved = saveGeneratedImage(materialId, image, `_slide${slideIndex + 1}_edit`);
    } finally {
      try { fs.unlinkSync(tmp); } catch (error) { /* ignore */ }
    }
  } else {
    const image = await ai.generateImage({
      prompt: [
        `Квадратное изображение 1:1 для слайда ${slideIndex + 1} карусели «${topic}».`,
        `Смысл слайда: ${text}.`,
        "Показывать сцену целиком, без сильного кропа лиц и без текста на картинке.",
        cleanNote ? `Правки: ${cleanNote}` : "",
        "Чистый коммерческий стиль, без логотипов."
      ].filter(Boolean).join(" ")
    });
    saved = saveGeneratedImage(materialId, image, `_slide${slideIndex + 1}`);
  }
  return withDb((db) => {
    const material = db.materials.find((item) => item.id === materialId);
    if (!material) throw new Error("Материал не найден.");
    if (owner?.user?.id && !material.userId) material.userId = owner.user.id;
    const updated = Array.isArray(material.slides) ? material.slides.slice() : [];
    updated[slideIndex] = { ...updated[slideIndex], imageUrl: saved.imageUrl };
    material.slides = updated;
    if (!material.slidePaths) material.slidePaths = [];
    if (saved.imagePath) material.slidePaths.push(saved.imagePath);
    if (slideIndex === 0 || !material.imageUrl) {
      material.imageUrl = saved.imageUrl;
      material.imagePath = saved.imagePath;
      material.downloadUrl = material.videoUrl || saved.imageUrl;
    }
    if (cleanNote) material.imageNote = cleanNote;
    material.readyAt = new Date().toISOString();
    return publicMaterial(material);
  });
}

module.exports = {
  enqueueMaterials,
  listJobs,
  processQueue,
  applyMaterialImage,
  applySlideImage
};
