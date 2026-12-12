const view = document.querySelector("#cabinet");
const links = document.querySelectorAll("[data-view]");

function current() {
  return loadState();
}

function normalizeMaterial(item) {
  const format = item?.format || "post";
  return {
    ...item,
    format,
    slides: format === "carousel" && Array.isArray(item.slides) ? item.slides : []
  };
}

function withCacheBust(url) {
  if (!url) return "";
  const stamp = Date.now();
  return url.includes("?") ? `${url}&v=${stamp}` : `${url}?v=${stamp}`;
}

function show(name) {
  links.forEach((link) => link.classList.toggle("is-on", link.dataset.view === name));
  const data = current();
  const screens = { week: week, company: company, projects: projects, billing: billing };
  view.innerHTML = (screens[name] || week)(data);
  bindCabinetEvents();
}

function week(data) {
  const materials = (data.materials || []).map(normalizeMaterial);
  const videoJobs = data.videoJobs || [];
  if (!materials.length) {
    return `<div class="empty">
      <h2>Материалов пока нет</h2>
      <p>Сначала пройдите знакомство и согласуйте план — там же выбирается тип рилса.</p>
      <div class="btn-row">
        <a class="btn" href="scenario.html">Создать материалы</a>
      </div>
    </div>`;
  }

  const cards = materials.map((item, index) => materialCard(item, index, videoJobs)).join("");
  return `
    <div class="btn-row" style="margin-bottom:1rem">
      <a class="btn" href="scenario.html">Открыть мастер создания</a>
      <button class="btn-ghost" type="button" data-cab-refresh>Обновить с сервера</button>
    </div>
    <h2>Результаты проекта</h2>
    <p class="muted">Здесь можно править текст, фото и пересобрать рилс (инфографика или говорящая голова).</p>
    <div class="stack">${cards}</div>`;
}

function materialCard(item, index, videoJobs) {
  const expires = item.expiresAt ? new Date(item.expiresAt).toLocaleString("ru-RU") : "—";
  const isCarousel = item.format === "carousel";
  const isReel = item.format === "reel";
  const isPost = item.format === "post";
  const videoJob = videoJobs.find((job) => job.materialId === item.id) || null;
  const previewUrl = withCacheBust(item.imageUrl);

  let media = "";
  if (item.videoUrl || videoJob?.resultUrl) {
    media = `<video controls playsinline src="${esc(item.videoUrl || videoJob.resultUrl)}"></video>`;
  } else if (isCarousel) {
    media = "";
  } else if (item.imageUrl) {
    media = `<div class="result-media"><button class="zoom-media" type="button" data-zoom-src="${esc(previewUrl)}" aria-label="Увеличить"><img src="${esc(previewUrl)}" alt=""></button></div>`;
  } else if (isReel) {
    media = renderVideoProgress(videoJob, {
      idleText: "Видео ещё не собрано. Выберите тип ниже и запустите сборку."
    });
  } else {
    media = `<p class="muted">Изображение ещё не готово.</p>`;
  }

  const slides = isCarousel
    ? `<div class="carousel-preview">${(item.slides || []).map((slide, sIndex) => {
      const slideUrl = slide.imageUrl ? withCacheBust(slide.imageUrl) : "";
      return `<div class="slide"><p class="tag">Слайд ${sIndex + 1}</p>
        ${slideUrl
          ? `<button class="zoom-media" type="button" data-zoom-src="${esc(slideUrl)}" aria-label="Увеличить слайд ${sIndex + 1}"><img src="${esc(slideUrl)}" alt=""></button>`
          : `<div class="slide-empty muted">Нет изображения</div>`}
        <p>${esc(slide.text || "")}</p></div>`;
    }).join("")}</div>`
    : "";

  const imageTools = (isPost || isCarousel) ? `
    <div class="field image-tools" style="margin-top:0.9rem">
      <span>${isCarousel ? "Правка ко всей карусели" : "Своё фото и правки"}</span>
      <p class="muted">${isCarousel
        ? "Загрузите фото и общую правку — применится ко всем слайдам."
        : "Можно поставить своё фото или попросить AI поправить."}</p>
      <input type="file" accept="image/*" data-cab-image-file="${index}" hidden id="cab-image-file-${index}">
      <label class="btn-ghost" for="cab-image-file-${index}">Выбрать фото</label>
      <p class="muted" id="cab-image-file-name-${index}">Файл не выбран</p>
      <label class="field" style="margin-top:0.7rem;box-shadow:none;border:0;padding:0;background:transparent">
        <span>${isCarousel ? "Общая правка для всех слайдов" : "Что поправить на фото"}</span>
        <textarea data-cab-image-note="${index}" placeholder="Например: я должна быть на фото вместе с коровами">${esc(item.imageNote || "")}</textarea>
      </label>
      <div class="btn-row">
        <button class="btn-ghost" type="button" data-cab-image-action="upload" data-index="${index}">Поставить своё фото</button>
        <button class="btn" type="button" data-cab-image-action="edit" data-index="${index}">${isCarousel ? "Применить правку ко всем слайдам" : "Загрузить и поправить через AI"}</button>
        <button class="btn-ghost" type="button" data-cab-image-action="regenerate" data-index="${index}">${isCarousel ? "Пересобрать все слайды AI" : "Пересобрать картинку AI"}</button>
      </div>
      ${isCarousel ? `<div class="btn-row" style="margin-top:0"><button class="btn-ghost" type="button" data-cab-image-action="fill-missing" data-index="${index}">Добавить картинки к пустым слайдам</button></div>` : ""}
      <p class="notice" data-cab-image-status="${index}" hidden></p>
    </div>` : "";

  const reelTools = isReel ? `
    <div class="field image-tools" style="margin-top:0.9rem" data-cab-reel="${index}">
      <span>Пересобрать рилс</span>
      <p class="muted">Сейчас доступны инфографика и говорящая голова. Реалистичное видео и мультик — после запуска проекта.</p>
      <div class="reel-type-grid">
        ${(REEL_TYPES || []).map((type) => `
          <button class="reel-type" type="button" data-cab-reel-type="${type.id}" data-index="${index}">
            <strong>${esc(type.title)}</strong>
            <span>${esc(type.hint)}</span>
          </button>`).join("")}
        ${(typeof REEL_TYPES_LATER !== "undefined" ? REEL_TYPES_LATER : []).map((type) => `
          <button class="reel-type is-disabled" type="button" disabled>
            <strong>${esc(type.title)}</strong>
            <span>${esc(type.hint)}</span>
          </button>`).join("")}
      </div>
      <label class="field">
        <span>Идея ролика</span>
        <textarea data-cab-reel-idea="${index}" placeholder="Что должно быть в ролике">${esc(item.reelIdea || item.thesis || item.topic || "")}</textarea>
      </label>
      <label class="field">
        <span>Пожелания к монтажу</span>
        <textarea data-cab-reel-notes="${index}" placeholder="Например: крупные субтитры; без графики; спокойнее; акцент на цифрах">${esc(item.editNotes || videoJob?.editNotes || "")}</textarea>
      </label>
      <label class="field">
        <span>Длительность, сек</span>
        <input data-cab-reel-duration="${index}" type="number" min="5" max="30" value="15">
      </label>
      <div class="field" data-cab-reel-clips-wrap="${index}" hidden>
        <span>Видеокуски</span>
        <p class="muted">1–5 коротких вертикальных фрагментов.</p>
        <input type="file" accept="video/mp4,video/quicktime,video/webm" multiple data-cab-reel-clips="${index}" id="cab-reel-clips-${index}">
        <p class="muted" id="cab-reel-clips-name-${index}">Файлы не выбраны</p>
      </div>
      ${renderPalettePicker({ prefix: `cab-${index}`, selected: item.palette?.mode || videoJob?.palette?.mode || "auto" })}
      <div class="btn-row">
        <button class="btn" type="button" data-cab-reel-build="${index}" ${videoJobBusy(videoJob) ? "disabled" : ""}>${videoJobBusy(videoJob) ? "Идёт монтаж…" : "Собрать рилс"}</button>
      </div>
      <div data-cab-reel-live="${index}" ${videoJobBusy(videoJob) ? "" : "hidden"}>
        ${videoJobBusy(videoJob) ? renderVideoProgress(videoJob) : ""}
      </div>
      <p class="notice" data-cab-reel-status="${index}" hidden></p>
    </div>
    ${videoJob?.format === "talking_head" && (videoJob.subtitleSegments || []).length ? `
      <div class="field">
        <span>Субтитры</span>
        <div class="subtitle-editor" data-cab-subtitle-job="${esc(videoJob.id)}">
          ${(videoJob.subtitleSegments || []).map((seg, sIndex) => `
            <label class="field" style="box-shadow:none;border:1px solid var(--line)">
              <span>${esc(Number(seg.start).toFixed(1))}–${esc(Number(seg.end).toFixed(1))} с</span>
              <textarea data-cab-sub-text="${sIndex}">${esc(seg.text || "")}</textarea>
            </label>`).join("")}
        </div>
        <div class="btn-row">
          <button class="btn" type="button" data-cab-video-rebuild="${esc(videoJob.id)}">Собрать снова с этими субтитрами</button>
          <button class="btn-ghost" type="button" data-cab-video-retranscribe="${esc(videoJob.id)}">Пересобрать с новой расшифровкой</button>
        </div>
      </div>` : ""}` : "";

  return `<article class="result-card" data-material-id="${esc(item.id)}">
    <p class="tag">${esc(formatLabel(item.format))}${isReel && item.reelType ? ` · ${esc(reelTypeLabel(item.reelType))}` : ""}</p>
    <h3>${esc(item.topic || "Материал")}</h3>
    ${media}
    <p>${esc(item.caption || item.text || "")}</p>
    ${slides}
    ${item.imageError ? `<p class="notice notice-error">${esc(item.imageError)}</p>` : ""}
    <p class="muted">Хранение до ${esc(expires)}. После срока файлы удаляются.</p>
    <div class="btn-row">
      <button class="btn-ghost" type="button" data-cab-edit-text="${index}">Изменить текст</button>
      <a class="btn-ghost" href="${esc(item.downloadUrl || item.videoUrl || item.imageUrl || "#")}" ${item.downloadUrl || item.videoUrl || item.imageUrl ? "download" : ""}>Скачать</a>
    </div>
    ${imageTools}
    ${reelTools}
  </article>`;
}

function company(data) {
  const b = data.brief || {};
  return `<h2>Сведения о бизнесе</h2>
    <article class="card">
      <p><strong>${esc(b.name || "Без названия")}</strong></p>
      <p class="muted">${esc(b.niche || "")}</p>
      <p>${esc(b.offer || "")}</p>
      <p class="muted">Тон: ${esc(toneLabel(b))}</p>
    </article>
    <div class="btn-row"><a class="btn" href="scenario.html">Продолжить создание</a></div>`;
}

function projects(data) {
  return `<h2>Проекты</h2>
    <p class="muted">В пилоте один активный проект хранится в браузере и на сервере после входа.</p>
    <article class="card">
      <h3>${esc(data.brief?.name || "Текущий проект")}</h3>
      <p class="muted">Шаг: ${esc(data.step || "brief")}. Стратегия: ${data.strategy ? "есть" : "ещё нет"}.</p>
    </article>
    <div class="btn-row"><a class="btn" href="scenario.html">К созданию материалов</a></div>`;
}

function billing(data) {
  const q = data.quota || {};
  return `<h2>Оплата и лимиты</h2>
    <article class="card">
      <p>Бесплатных использовано: ${esc(q.freeUsed || 0)} из ${esc(q.freeLimit || 3)}</p>
      <p>Остаток недельного пакета: ${esc(q.weekRemaining || 0)}</p>
      <p class="muted">Пакет: ${esc(q.pack || "none")}</p>
    </article>
    <div class="btn-row"><a class="btn" href="tarif.html">Тарифы и цены</a></div>`;
}

function openZoom(src) {
  if (!src) return;
  let overlay = document.querySelector(".zoom-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "zoom-overlay";
    overlay.innerHTML = `<button class="zoom-close" type="button" aria-label="Закрыть">×</button><img class="zoom-image" alt="">`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay || event.target.closest(".zoom-close")) {
        overlay.classList.remove("is-open");
        document.body.classList.remove("zoom-open");
      }
    });
  }
  overlay.querySelector(".zoom-image").src = src;
  overlay.classList.add("is-open");
  document.body.classList.add("zoom-open");
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
    reader.readAsDataURL(file);
  });
}

function cabNote(index, text, isError) {
  const box = document.querySelector(`[data-cab-image-status="${index}"]`) ||
    document.querySelector(`[data-cab-reel-status="${index}"]`);
  if (!box) return;
  box.hidden = !text;
  box.textContent = text || "";
  box.classList.toggle("notice-error", !!isError);
  box.classList.toggle("notice-ok", !!text && !isError);
}

function selectedReelType(index) {
  const on = document.querySelector(`[data-cab-reel="${index}"] .reel-type.is-on`);
  return on?.dataset.cabReelType || "infographic";
}

function bindCabinetEvents() {
  view.querySelectorAll("[data-cab-reel-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const index = btn.dataset.index;
      view.querySelectorAll(`[data-cab-reel="${index}"] .reel-type`).forEach((node) => node.classList.remove("is-on"));
      btn.classList.add("is-on");
      const wrap = view.querySelector(`[data-cab-reel-clips-wrap="${index}"]`);
      if (wrap) wrap.hidden = btn.dataset.cabReelType !== "talking_head";
    });
  });
  // default select first type
  view.querySelectorAll("[data-cab-reel]").forEach((block) => {
    const first = block.querySelector("[data-cab-reel-type]");
    if (first && !block.querySelector(".reel-type.is-on")) {
      first.classList.add("is-on");
      const index = first.dataset.index;
      const wrap = view.querySelector(`[data-cab-reel-clips-wrap="${index}"]`);
      if (wrap) wrap.hidden = first.dataset.cabReelType !== "talking_head";
    }
  });
  bindPalettePicker(view);
}

view.addEventListener("click", async (event) => {
  const zoom = event.target.closest("[data-zoom-src]");
  if (zoom) {
    openZoom(zoom.dataset.zoomSrc);
    return;
  }

  if (event.target.closest("[data-cab-refresh]")) {
    await syncServer(true);
    return;
  }

  const edit = event.target.closest("[data-cab-edit-text]");
  if (edit) {
    const materials = (current().materials || []).slice();
    const item = materials[Number(edit.dataset.cabEditText)];
    if (!item) return;
    const next = prompt("Новый текст публикации", item.text || item.caption || "");
    if (next === null) return;
    item.text = next;
    item.caption = next;
    saveState({ materials });
    show("week");
    return;
  }

  const imageAction = event.target.closest("[data-cab-image-action]");
  if (imageAction) {
    await handleCabinetImage(imageAction.dataset.cabImageAction, Number(imageAction.dataset.index));
    return;
  }

  const build = event.target.closest("[data-cab-reel-build]");
  if (build) {
    await buildCabinetReel(Number(build.dataset.cabReelBuild));
    return;
  }

  const rebuild = event.target.closest("[data-cab-video-rebuild]");
  const retranscribe = event.target.closest("[data-cab-video-retranscribe]");
  if (rebuild || retranscribe) {
    const jobId = rebuild?.dataset.cabVideoRebuild || retranscribe?.dataset.cabVideoRetranscribe;
    const root = view.querySelector(`[data-cab-subtitle-job="${jobId}"]`);
    const currentJob = (current().videoJobs || []).find((job) => job.id === jobId);
    const materialIndex = (current().materials || []).findIndex((item) => item.id === currentJob?.materialId);
    const editNotes = materialIndex >= 0
      ? (document.querySelector(`[data-cab-reel-notes="${materialIndex}"]`)?.value.trim() || currentJob?.editNotes || "")
      : (currentJob?.editNotes || "");
    const paletteRoot = materialIndex >= 0
      ? document.querySelector(`[data-palette-root="cab-${materialIndex}"]`)
      : null;
    const palette = readPaletteFromRoot(paletteRoot) || currentJob?.palette || { mode: "auto" };
    try {
      if (rebuild && root) {
        const segments = [];
        root.querySelectorAll("[data-cab-sub-text]").forEach((node) => {
          const index = Number(node.dataset.cabSubText);
          const prev = currentJob?.subtitleSegments?.[index] || { start: index * 3, end: index * 3 + 3 };
          segments.push({ start: prev.start, end: prev.end, text: node.value });
        });
        await api(`/api/videos/${encodeURIComponent(jobId)}/subtitles`, {
          method: "POST",
          body: JSON.stringify({ segments })
        });
      }
      await api(`/api/videos/${encodeURIComponent(jobId)}/rebuild`, {
        method: "POST",
        body: JSON.stringify({
          editNotes,
          palette,
          retranscribe: !!retranscribe
        })
      });
      await syncServer(true);
      if (retranscribe && currentJob?.id) pollVideoUntilDone(currentJob.id, materialIndex >= 0 ? materialIndex : undefined);
    } catch (error) {
      alert(error.message || "Не удалось пересобрать.");
    }
  }
});

view.addEventListener("change", (event) => {
  if (event.target.matches("[data-cab-image-file]")) {
    const index = event.target.dataset.cabImageFile;
    const nameNode = document.querySelector(`#cab-image-file-name-${index}`);
    if (nameNode) nameNode.textContent = event.target.files?.[0]?.name || "Файл не выбран";
  }
  if (event.target.matches("[data-cab-reel-clips]")) {
    const index = event.target.dataset.cabReelClips;
    const nameNode = document.querySelector(`#cab-reel-clips-name-${index}`);
    const count = event.target.files?.length || 0;
    if (nameNode) nameNode.textContent = count ? `Выбрано файлов: ${count}` : "Файлы не выбраны";
  }
});

async function handleCabinetImage(mode, index) {
  const materials = (current().materials || []).map(normalizeMaterial);
  const item = materials[index];
  if (!item?.id) return cabNote(index, "Материал не найден.", true);
  const noteText = document.querySelector(`[data-cab-image-note="${index}"]`)?.value.trim() || "";
  const fileInput = document.querySelector(`#cab-image-file-${index}`);
  const file = fileInput?.files?.[0] || null;
  let action = mode;
  if (action === "fill-missing") {
    // fill missing slides one by one
    const slides = item.slides || [];
    const missing = slides.map((s, i) => (!s.imageUrl ? i : -1)).filter((i) => i >= 0);
    if (!missing.length) return cabNote(index, "У всех слайдов уже есть изображения.");
    let imageBase64 = "";
    let mimeType = "image/png";
    if (file) {
      imageBase64 = await fileToBase64(file);
      mimeType = file.type || "image/png";
    }
    for (const sIndex of missing) {
      cabNote(index, `Генерируем слайд ${sIndex + 1}…`);
      const data = await api("/api/materials/image", {
        method: "POST",
        body: JSON.stringify({
          materialId: item.id,
          mode: "regenerate-slide",
          slideIndex: sIndex,
          note: noteText,
          slideText: slides[sIndex].text || "",
          imageBase64,
          mimeType
        })
      });
      materials[index] = normalizeMaterial({ ...item, ...data.material });
      saveState({ materials });
    }
    show("week");
    return;
  }
  if (action === "regenerate" && file) action = "edit";
  if ((action === "upload" || action === "edit") && !file) return cabNote(index, "Сначала выберите фото.", true);
  if (action === "edit" && !noteText) return cabNote(index, "Напишите правку.", true);
  cabNote(index, action === "upload" ? "Сохраняем фото…" : "Обрабатываем через AI…");
  try {
    const payload = { materialId: item.id, mode: action, note: noteText };
    if (file && (action === "upload" || action === "edit")) {
      payload.imageBase64 = await fileToBase64(file);
      payload.mimeType = file.type || "image/png";
    }
    const data = await api("/api/materials/image", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    materials[index] = normalizeMaterial({ ...item, ...data.material });
    saveState({ materials });
    show("week");
  } catch (error) {
    cabNote(index, error.message || "Не удалось обновить изображение.", true);
  }
}

function setReelBuildBusy(index, busy, label) {
  const btn = document.querySelector(`[data-cab-reel-build="${index}"]`);
  if (!btn) return;
  btn.disabled = !!busy;
  btn.textContent = label || (busy ? "Идёт монтаж…" : "Собрать рилс");
}

function showReelLiveProgress(index, job) {
  const live = document.querySelector(`[data-cab-reel-live="${index}"]`);
  if (!live || !job) return;
  live.hidden = false;
  if (!live.querySelector(`[data-video-progress="${job.id}"]`)) {
    live.innerHTML = renderVideoProgress(job);
  } else {
    patchVideoProgressDom(job);
  }
  const mediaHost = live.closest(".result-card")?.querySelector(".video-progress");
  if (mediaHost && !mediaHost.getAttribute("data-video-progress")) {
    mediaHost.outerHTML = renderVideoProgress(job);
  } else {
    patchVideoProgressDom(job);
  }
}

async function buildCabinetReel(index) {
  const materials = (current().materials || []).map(normalizeMaterial);
  const item = materials[index];
  if (!item?.id) return;
  const format = selectedReelType(index);
  const idea = document.querySelector(`[data-cab-reel-idea="${index}"]`)?.value.trim() || item.topic || "";
  const editNotes = document.querySelector(`[data-cab-reel-notes="${index}"]`)?.value.trim() || "";
  const paletteRoot = document.querySelector(`[data-palette-root="cab-${index}"]`);
  const palette = readPaletteFromRoot(paletteRoot);
  const durationSec = Number(document.querySelector(`[data-cab-reel-duration="${index}"]`)?.value || 15);
  const status = document.querySelector(`[data-cab-reel-status="${index}"]`);
  const clipsInput = document.querySelector(`#cab-reel-clips-${index}`);
  const clips = [];
  setReelBuildBusy(index, true, "Подготовка…");
  if (format === "talking_head") {
    const files = [...(clipsInput?.files || [])].slice(0, 5);
    if (!files.length) {
      if (status) {
        status.hidden = false;
        status.textContent = "Для говорящей головы загрузите хотя бы один видеокусок.";
        status.classList.add("notice-error");
      }
      setReelBuildBusy(index, false);
      return;
    }
    if (status) {
      status.hidden = false;
      status.classList.remove("notice-error");
      status.textContent = `Загружаем куски на сервер (0/${files.length})…`;
    }
    try {
      for (let i = 0; i < files.length; i += 1) {
        if (status) status.textContent = `Загружаем куски на сервер (${i + 1}/${files.length})…`;
        setReelBuildBusy(index, true, `Загрузка ${i + 1}/${files.length}…`);
        clips.push(await uploadVideoClip(files[i]));
      }
    } catch (error) {
      if (status) {
        status.hidden = false;
        status.textContent = error.message || "Не удалось загрузить видеокуски.";
        status.classList.add("notice-error");
      }
      setReelBuildBusy(index, false);
      return;
    }
  }
  if (status) {
    status.hidden = false;
    status.classList.remove("notice-error");
    status.textContent = "Ставим рилс в очередь…";
  }
  setReelBuildBusy(index, true, "Идёт монтаж…");
  try {
    const data = await api("/api/videos", {
      method: "POST",
      body: JSON.stringify({
        materialId: item.id,
        format,
        topic: item.topic || "",
        idea,
        editNotes,
        palette,
        thesis: item.thesis || "",
        cta: item.caption || "",
        brief: current().brief || null,
        durationSec,
        clips
      })
    });
    const jobs = (current().videoJobs || []).filter((job) => job.id !== data.job?.id);
    if (data.job) jobs.push(data.job);
    materials[index] = { ...item, reelType: format, reelIdea: idea, editNotes, palette };
    saveState({ materials, videoJobs: jobs });
    if (status) status.hidden = true;
    if (data.job) showReelLiveProgress(index, data.job);
    pollVideoUntilDone(data.job.id, index);
  } catch (error) {
    if (status) {
      status.hidden = false;
      status.textContent = error.message || "Не удалось запустить сборку.";
      status.classList.add("notice-error");
    }
    setReelBuildBusy(index, false);
  }
}

async function pollVideoUntilDone(jobId, materialIndex) {
  for (let i = 0; i < 180; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    try {
      const data = await api(`/api/videos/${encodeURIComponent(jobId)}`);
      const job = data.job;
      if (!job) break;
      const jobs = (current().videoJobs || []).filter((item) => item.id !== job.id);
      jobs.push(job);
      const materials = (current().materials || []).map((item) => {
        if (item.id !== job.materialId) return item;
        if (!job.resultUrl) return item;
        return { ...item, videoUrl: job.resultUrl, downloadUrl: job.resultUrl };
      });
      saveState({ videoJobs: jobs, materials });
      const done = ["completed", "failed", "cancelled"].includes(job.status);
      if (done) {
        if (document.querySelector(".cab-nav a.is-on")?.dataset.view === "week") show("week");
        break;
      }
      // Не перерисовываем всю страницу — только шкалу, иначе всё дёргается
      if (Number.isInteger(materialIndex)) showReelLiveProgress(materialIndex, job);
      else patchVideoProgressDom(job);
    } catch (error) {
      break;
    }
  }
}

links.forEach((link) => {
  link.addEventListener("click", (event) => {
    if (link.getAttribute("href")?.endsWith("settings.html")) return;
    event.preventDefault();
    show(link.dataset.view);
  });
});

show("week");

async function syncServer(forceShow) {
  try {
    const [me, videos, jobsData] = await Promise.all([
      api("/api/me"),
      api("/api/videos").catch(() => ({ jobs: [] })),
      api("/api/jobs").catch(() => ({ materials: null, jobs: [] }))
    ]);
    if (me.quota) saveState({ quota: me.quota });
    const materials = (jobsData.materials || me.materials || current().materials || []).map(normalizeMaterial);
    saveState({
      materials,
      videoJobs: videos.jobs || [],
      jobs: jobsData.jobs || current().jobs || []
    });
    if (forceShow !== false) {
      show(document.querySelector(".cab-nav a.is-on")?.dataset.view || "week");
    }
  } catch (error) {
    /* guest mode */
  }
}

syncServer();
