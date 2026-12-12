const app = document.querySelector("#app");
const STEPS = ["brief", "strategy", "plan", "run", "results"];

function state() {
  return loadState();
}

function stepIndex(step) {
  return Math.max(0, STEPS.indexOf(step));
}

function progress(step) {
  const index = stepIndex(step) + 1;
  return `<div class="progress"><p>Шаг ${index} из ${STEPS.length}</p><div class="bar"><i style="width:${(index / STEPS.length) * 100}%"></i></div></div>`;
}

function nav(back, label, action, disabled) {
  const backButton = back ? `<button class="btn-ghost" type="button" data-back>Назад</button>` : "";
  return `<div class="btn-row">${backButton}<button class="btn" type="button" data-action="${action}" ${disabled ? "disabled" : ""}>${label}</button></div><p class="notice" id="form-note" hidden></p>`;
}

function note(text) {
  const box = document.querySelector("#form-note");
  if (!box) return;
  box.hidden = false;
  box.textContent = text;
}

function cardNote(index, text, isError) {
  const box = document.querySelector(`[data-image-status="${index}"]`);
  if (!box) {
    note(text);
    return;
  }
  box.hidden = !text;
  box.textContent = text || "";
  box.classList.toggle("notice-ok", !!text && !isError);
  box.classList.toggle("notice-error", !!isError);
}

function withCacheBust(url) {
  if (!url) return "";
  const stamp = Date.now();
  return url.includes("?") ? `${url}&v=${stamp}` : `${url}?v=${stamp}`;
}

function readBriefFromForm() {
  const brief = { ...state().brief };
  document.querySelectorAll("[data-brief]").forEach((input) => {
    const key = input.dataset.brief;
    if (input.type === "checkbox") brief[key] = input.checked;
    else brief[key] = input.value;
  });
  return brief;
}

function screenBrief(current) {
  const b = current.brief;
  const tones = TONES.map((item) => `<option value="${item.id}" ${b.tone === item.id ? "selected" : ""}>${esc(item.title)}</option>`).join("");
  const files = (current.files || []).map((file, index) => `
    <li><span>${esc(file.name)} · ${esc(file.kind || "файл")}</span>
    <button class="btn-ghost" type="button" data-remove-file="${index}">Удалить</button></li>`).join("");
  return `${progress("brief")}
    <p class="kicker">Знакомство</p>
    <h2>Давайте познакомимся</h2>
    <p class="muted">Можно написать ответы или наговорить их голосом. Черновик сохраняется при возврате назад.</p>
    <div class="stack">
      <label class="field"><span>Название бизнеса или проекта</span><input data-brief="name" type="text" value="${esc(b.name)}" required></label>
      <label class="field"><span>Ниша, товарная категория</span><input data-brief="niche" type="text" value="${esc(b.niche)}"></label>
      <label class="field"><span>Город</span><input data-brief="city" type="text" value="${esc(b.city)}" ${b.online ? "disabled" : ""}></label>
      <label class="field"><span><input data-brief="online" type="checkbox" ${b.online ? "checked" : ""}> Работаю онлайн</span></label>
      <label class="field"><span><input data-brief="hasLocal" type="checkbox" ${b.hasLocal ? "checked" : ""}> Есть локальная точка</span></label>
      ${b.hasLocal ? `<label class="field"><span>Адрес</span><input data-brief="address" type="text" value="${esc(b.address)}"></label>` : ""}
      <label class="field"><span>Главный товар или услуга</span><textarea data-brief="offer">${esc(b.offer)}</textarea></label>
      <label class="field"><span>Цена или диапазон</span><input data-brief="price" type="text" value="${esc(b.price)}" ${b.hidePrice ? "disabled" : ""}></label>
      <label class="field"><span><input data-brief="hidePrice" type="checkbox" ${b.hidePrice ? "checked" : ""}> Не указывать цену в контенте</span></label>
      <label class="field"><span>Аудитория</span><textarea data-brief="audience">${esc(b.audience)}</textarea></label>
      <label class="field"><span>Тон</span><select data-brief="tone">${tones}</select></label>
      ${b.tone === "custom" ? `<label class="field"><span>Своё описание тона</span><input data-brief="toneCustom" type="text" value="${esc(b.toneCustom)}"></label>` : ""}
      <label class="field"><span>Главное действие клиента</span><input data-brief="cta" type="text" value="${esc(b.cta)}" placeholder="Написать, записаться, перейти на сайт"></label>
      <label class="field"><span>Ссылка или контакт</span><input data-brief="contact" type="text" value="${esc(b.contact)}"></label>
      <div class="field">
        <span>Голосовой ввод</span>
        <p class="muted">Наговорите ответы голосом. После остановки появится расшифровка — её можно поправить. Этот текст войдёт в общее ТЗ вместе с анкетой.</p>
        <div class="voice-row">
          <button class="btn-ghost" type="button" data-voice="record" ${voiceUi.recording ? "disabled" : ""}>Записать</button>
          <button class="btn-ghost" type="button" data-voice="stop" ${voiceUi.recording ? "" : "disabled"}>Остановить</button>
          <button class="btn-ghost" type="button" data-voice="play" ${voiceUi.hasClip && !voiceUi.recording ? "" : "disabled"}>Прослушать</button>
          <button class="btn-ghost" type="button" data-voice="clear" ${voiceUi.recording || (!voiceUi.hasClip && !b.voiceText) ? "disabled" : ""}>Удалить</button>
        </div>
        <p class="notice" id="voice-note" ${b.voiceNote || voiceUi.recording ? "" : "hidden"}>${esc(voiceUi.recording ? "Идёт запись… Нажмите «Остановить», когда закончите. До 3 минут." : (b.voiceNote || ""))}</p>
        <label class="field" style="margin-top:0.8rem;box-shadow:none;border:0;padding:0;background:transparent">
          <span>Расшифровка голоса</span>
          <textarea data-brief="voiceText" placeholder="Здесь появится текст после записи. Можно редактировать.">${esc(b.voiceText || "")}</textarea>
        </label>
      </div>
      <label class="field"><span>Дополнительная информация</span><textarea data-brief="extra">${esc(b.extra)}</textarea></label>
      <label class="field"><span>Источники и конкуренты</span><textarea data-brief="sources" placeholder="Ссылки, которые нужно учесть">${esc(b.sources)}</textarea></label>
      <div class="field">
        <span>Файлы знакомства</span>
        <p class="muted">Сейчас фотографии помогут лучше понять ваш продукт. Для отдельных публикаций можно добавить другие материалы позже. Пробный тариф — до 5 файлов.</p>
        <label class="btn-ghost">Выбрать файлы<input id="brief-files" type="file" accept="image/*,.pdf,.txt,.docx,video/*" multiple hidden></label>
        <ul class="file-list">${files || "<li class='muted'>Файлов пока нет</li>"}</ul>
      </div>
    </div>
    ${nav(false, "К стратегии", "to-strategy")}`;
}

function screenStrategy(current) {
  const strategy = current.strategy;
  if (!strategy) {
    return `${progress("strategy")}
      <h2>Экспресс-стратегия</h2>
      <p class="lead">Сервер подготовит короткий разбор по вашей анкете.</p>
      <p class="notice">Генерация запускается по кнопке ниже. Без API-ключа покажется точная причина, черновик брифа сохранится.</p>
      ${nav(true, "Собрать стратегию", "build-strategy")}`;
  }
  const blocks = [
    ["business", "Как поняли бизнес и предложение"],
    ["audience", "Для кого создаём контент"],
    ["advantages", "На каких преимуществах делаем акцент"],
    ["problems", "Какие вопросы аудитории раскрываем"],
    ["formats", "Какие рубрики и форматы рекомендуем"],
    ["sources", "На каких вводных основаны выводы"]
  ].map(([key, title]) => `
    <div class="strategy-block">
      <h3>${esc(title)}</h3>
      <p>${esc(strategy[key] || "—")}</p>
    </div>`).join("");
  const demo = strategy.demo ? `<p class="notice">Подпись «Пример»: это демонстрационный текст, а не ответ нейросети.</p>` : "";
  return `${progress("strategy")}
    <h2>Экспресс-стратегия</h2>
    ${demo}
    <article class="card">${blocks}</article>
    <label class="field" id="dispute-box" ${voiceUi.disputeOpen || voiceUi.disputeNote || (voiceUi.recording && voiceUi.mode === "dispute") ? "" : "hidden"}>
      <span>Что поправить</span>
      <textarea id="dispute-text" placeholder="Напишите замечание текстом или наговорите голосом">${esc(voiceUi.disputeText || "")}</textarea>
      <div class="voice-row" style="margin-top:0.7rem">
        <button class="btn-ghost" type="button" data-voice="dispute-record" ${voiceUi.recording && voiceUi.mode === "dispute" ? "disabled" : ""}>Записать замечание голосом</button>
        <button class="btn-ghost" type="button" data-voice="dispute-stop" ${voiceUi.recording && voiceUi.mode === "dispute" ? "" : "disabled"}>Остановить</button>
      </div>
      <p class="notice" id="dispute-voice-note" ${voiceUi.disputeNote ? "" : "hidden"}>${esc(voiceUi.disputeNote || "")}</p>
    </label>
    <div class="btn-row">
      <button class="btn-ghost" type="button" data-back>Назад</button>
      <button class="btn-ghost" type="button" data-action="dispute">Поспорить</button>
      <button class="btn" type="button" data-action="accept-strategy">Принять стратегию</button>
    </div>
    <p class="notice" id="form-note" hidden></p>`;
}

function screenPlan(current) {
  const plan = current.plan || [];
  if (!plan.length) {
    return `${progress("plan")}
      <h2>Контент-план</h2>
      <p class="lead">До дорогих изображений и видео согласуем темы и форматы.</p>
      ${nav(true, "Собрать план", "build-plan")}`;
  }
  const cards = plan.map((item, index) => `
    <article class="plan-card" data-plan-index="${index}">
      <p class="tag">${esc(formatLabel(item.format))} · ${esc(item.awareness || "")}</p>
      <label class="field"><span>Тема</span><input data-plan-field="topic" type="text" value="${esc(item.topic)}"></label>
      <label class="field"><span>Цель</span><input data-plan-field="goal" type="text" value="${esc(item.goal)}"></label>
      <label class="field"><span>Формат</span>
        <select data-plan-field="format">
          <option value="post" ${item.format === "post" ? "selected" : ""}>Статичный пост</option>
          <option value="carousel" ${item.format === "carousel" ? "selected" : ""}>Карусель</option>
          <option value="reel" ${item.format === "reel" ? "selected" : ""}>Рилс</option>
        </select>
      </label>
      <label class="field"><span>Основной тезис</span><textarea data-plan-field="thesis">${esc(item.thesis || "")}</textarea></label>
      <label class="field"><span>Призыв к действию</span><input data-plan-field="cta" type="text" value="${esc(item.cta || "")}"></label>
      ${item.format === "reel" ? reelPlanFields(item, index) : ""}
    </article>`).join("");
  const counts = plan.reduce((acc, item) => {
    acc[item.format] = (acc[item.format] || 0) + 1;
    return acc;
  }, {});
  return `${progress("plan")}
    <h2>Согласование контент-плана</h2>
    <p class="muted">Сейчас в плане: постов ${counts.post || 0}, каруселей ${counts.carousel || 0}, рилсов ${counts.reel || 0}. Лимит бесплатной пробы — 3 материала.</p>
    <div class="plan-grid">${cards}</div>
    ${nav(true, "Создать материалы по этому плану", "start-run")}`;
}

function screenRun(current) {
  const jobs = current.jobs || [];
  const stages = jobs.length ? jobs.map((job) => `
    <div class="stage-item ${job.status === "completed" ? "is-done" : ""} ${job.status === "processing" ? "is-on" : ""}">
      <div>
        <strong>${esc(job.title || formatLabel(job.format))}</strong>
        <p class="muted">${esc(job.stage || statusLabel(job.status))}</p>
      </div>
      <span>${esc(statusLabel(job.status))}</span>
    </div>`).join("") : `<p class="muted">Задания ещё не созданы.</p>`;
  const busy = jobs.some((job) => job.status === "queued" || job.status === "processing");
  return `${progress("run")}
    <h2>Выполнение</h2>
    <p class="lead">Можно закрыть вкладку — серверные задания продолжат работу. После возврата состояние подтянется.</p>
    <div class="stage-list">${stages}</div>
    <div class="btn-row">
      <button class="btn-ghost" type="button" data-back>Назад к плану</button>
      <button class="btn" type="button" data-action="refresh-jobs">${busy ? "Обновить статусы" : "К результатам"}</button>
    </div>
    <p class="notice" id="form-note" hidden></p>`;
}

let videoFormatsCache = null;
async function loadVideoFormats() {
  if (videoFormatsCache) return videoFormatsCache;
  try {
    videoFormatsCache = await api("/api/videos/formats");
  } catch (error) {
    videoFormatsCache = { formats: REEL_TYPES.map((item) => ({ ...item, available: item.id === "infographic" || item.id === "talking_head" })) };
  }
  return videoFormatsCache;
}

function reelPlanFields(item, index) {
  const current = REEL_TYPES.some((type) => type.id === item.reelType)
    ? item.reelType
    : "infographic";
  const availability = Object.fromEntries((videoFormatsCache?.formats || []).map((row) => [row.id, row.available !== false]));
  const tiles = REEL_TYPES.map((type) => {
    const available = availability[type.id] !== false;
    return `
    <button class="reel-type ${current === type.id ? "is-on" : ""} ${available ? "" : "is-disabled"}" type="button" data-reel-type="${type.id}" data-plan-index="${index}" ${available ? "" : "disabled"}>
      <strong>${esc(type.title)}</strong>
      <span>${esc(type.hint)}</span>
    </button>`;
  }).join("");
  const later = (typeof REEL_TYPES_LATER !== "undefined" ? REEL_TYPES_LATER : []).map((type) => `
    <button class="reel-type is-disabled" type="button" disabled>
      <strong>${esc(type.title)}</strong>
      <span>${esc(type.hint)}</span>
    </button>`).join("");
  return `
    <div class="field image-tools" style="box-shadow:none;border:0;padding:0;background:transparent">
      <span>Тип ролика</span>
      <div class="reel-type-grid">${tiles}${later}</div>
      <label class="field">
        <span>Идея / сценарий ролика</span>
        <textarea data-plan-field="reelIdea" placeholder="Что должно произойти в ролике">${esc(item.reelIdea || item.thesis || "")}</textarea>
      </label>
      <label class="field">
        <span>Пожелания к монтажу</span>
        <textarea data-plan-field="editNotes" placeholder="Например: крупные субтитры, спокойный стиль, акцент на цифрах">${esc(item.editNotes || "")}</textarea>
      </label>
      <label class="field">
        <span>Длительность, сек (до 30)</span>
        <input data-plan-field="reelDuration" type="number" min="5" max="30" value="${esc(item.reelDuration || 15)}">
      </label>
      <p class="muted" data-reel-cost="${index}">Оценка стоимости подтянется после выбора типа.</p>
      ${current === "talking_head" ? `
        <div class="field">
          <span>Видеокуски для говорящей головы</span>
          <p class="muted">Загрузите 1–5 коротких вертикальных фрагментов. Без них этот тип не соберётся.</p>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" multiple data-reel-clips="${index}" id="reel-clips-${index}">
          <p class="muted" id="reel-clips-name-${index}">${(item.reelClips || []).length ? `Выбрано файлов: ${(item.reelClips || []).length}` : "Файлы не выбраны"}</p>
        </div>` : `
        <p class="muted">Исходники необязательны: инфографику собираем из AI-кадров и текста.</p>`}
      ${renderPalettePicker({ prefix: `plan-${index}`, selected: item.palette?.mode || "auto" })}
    </div>`;
}

function normalizeClientMaterial(item) {
  const format = item?.format || "post";
  return {
    ...item,
    format,
    slides: format === "carousel" && Array.isArray(item.slides) ? item.slides : []
  };
}

function sanitizeMaterials(list) {
  return (list || []).map(normalizeClientMaterial);
}

function screenResults(current) {
  const materials = (current.materials || []).map(normalizeClientMaterial);
  if (!materials.length) {
    return `${progress("results")}
      <h2>Результаты</h2>
      <p class="lead">Готовых материалов пока нет.</p>
      ${nav(true, "Вернуться к выполнению", "to-run")}`;
  }
  const cards = materials.map((item, index) => {
    const expires = item.expiresAt ? new Date(item.expiresAt).toLocaleString("ru-RU") : "—";
    const previewUrl = withCacheBust(item.imageUrl);
    const isCarousel = item.format === "carousel";
    const isReel = item.format === "reel";
    const videoJob = (state().videoJobs || []).find((job) => job.materialId === item.id) || null;
    const preview = isCarousel
      ? ""
      : item.videoUrl || videoJob?.resultUrl
        ? `<video controls playsinline src="${esc(item.videoUrl || videoJob.resultUrl)}"></video>`
        : item.imageUrl
          ? `<div class="result-media"><button class="zoom-media" type="button" data-zoom-src="${esc(previewUrl)}" aria-label="Увеличить изображение"><img src="${esc(previewUrl)}" alt=""></button></div>`
          : isReel
            ? renderVideoProgress(videoJob, {
              idleText: "Видео ещё собирается или не запущено.",
              showCancel: true
            })
            : `<p class="muted">Изображение ещё не готово. Загрузите своё фото или пересоберите картинку ниже.</p>`;
    const subtitleEditor = isReel && videoJob?.format === "talking_head" && (videoJob.subtitleSegments || []).length
      ? `<div class="field"><span>Субтитры (можно поправить и пересобрать)</span>
          <div class="subtitle-editor" data-subtitle-job="${esc(videoJob.id)}">
            ${(videoJob.subtitleSegments || []).map((seg, sIndex) => `
              <label class="field" style="box-shadow:none;border:1px solid var(--line)">
                <span>${esc(Number(seg.start).toFixed(1))}–${esc(Number(seg.end).toFixed(1))} с</span>
                <textarea data-sub-text="${sIndex}">${esc(seg.text || "")}</textarea>
              </label>`).join("")}
          </div>
          <div class="btn-row">
            <button class="btn" type="button" data-video-rebuild="${esc(videoJob.id)}">Собрать снова с этими субтитрами</button>
          </div>
        </div>`
      : "";
    const slides = isCarousel
      ? (item.slides || []).map((slide, sIndex) => {
        const slideUrl = slide.imageUrl ? withCacheBust(slide.imageUrl) : "";
        return `<div class="slide"><p class="tag">Слайд ${sIndex + 1}</p>
      ${slideUrl
          ? `<button class="zoom-media" type="button" data-zoom-src="${esc(slideUrl)}" aria-label="Увеличить слайд ${sIndex + 1}"><img src="${esc(slideUrl)}" alt=""></button>`
          : `<div class="slide-empty muted">Нет изображения</div>`}
      <p>${esc(slide.text || "")}</p></div>`;
      }).join("")
      : "";
    const showImageTools = item.format === "post" || item.format === "carousel";
    return `<article class="result-card" data-material-id="${esc(item.id)}">
      <p class="tag">${esc(formatLabel(item.format))}</p>
      <h3>${esc(item.topic || "Материал")}</h3>
      ${preview}
      <p>${esc(item.caption || item.text || "")}</p>
      ${subtitleEditor}
      ${slides ? `<div class="carousel-preview">${slides}</div>` : ""}
      ${item.imageError ? `<p class="notice notice-error">Картинка не собралась: ${esc(item.imageError)}</p>` : ""}
      <p class="muted">Хранение до ${esc(expires)}. После срока файлы удаляются.</p>
      <div class="btn-row">
        <button class="btn-ghost" type="button" data-edit-text="${index}">Изменить текст</button>
        <a class="btn-ghost" href="${esc(item.downloadUrl || "#")}" ${item.downloadUrl ? "download" : ""} data-download="${index}">Скачать материал</a>
      </div>
      ${showImageTools ? `
      <div class="field image-tools" style="margin-top:0.9rem">
        <span>${isCarousel ? "Правка ко всей карусели" : "Своё фото и правки к изображению"}</span>
        <p class="muted">${isCarousel
          ? "Загрузите своё фото и напишите общую правку — AI применит её ко всем слайдам, чтобы на каждом была одна и та же личность."
          : "Можно загрузить своё фото как есть или попросить AI поправить по вашему тексту."}</p>
        <input type="file" accept="image/*" data-image-file="${index}" hidden id="image-file-${index}">
        <label class="btn-ghost" for="image-file-${index}">Выбрать фото</label>
        <p class="muted" id="image-file-name-${index}">Файл не выбран</p>
        <label class="field" style="margin-top:0.7rem;box-shadow:none;border:0;padding:0;background:transparent">
          <span>${isCarousel ? "Общая правка для всех слайдов" : "Что поправить на фото"}</span>
          <textarea data-image-note="${index}" placeholder="${isCarousel
            ? "Например: я должна быть на каждом слайде вместе с коровами"
            : "Например: светлее, убрать фон, добавить продукт крупнее"}">${esc(item.imageNote || "")}</textarea>
        </label>
        <div class="btn-row">
          <button class="btn-ghost" type="button" data-image-action="upload" data-index="${index}">${isCarousel ? "Поставить фото на 1-й слайд" : "Поставить своё фото"}</button>
          <button class="btn" type="button" data-image-action="edit" data-index="${index}">${isCarousel ? "Применить правку ко всем слайдам" : "Загрузить и поправить через AI"}</button>
          <button class="btn-ghost" type="button" data-image-action="regenerate" data-index="${index}">${isCarousel ? "Пересобрать все слайды AI" : "Пересобрать картинку AI"}</button>
        </div>
        ${isCarousel ? `<div class="btn-row" style="margin-top:0"><button class="btn-ghost" type="button" data-image-action="fill-missing" data-index="${index}">Добавить картинки к пустым слайдам</button></div>` : ""}
        <p class="notice" data-image-status="${index}" hidden></p>
      </div>` : ""}
      ${item.demo ? `<p class="notice">Пример: демо-результат, не ответ нейросети.</p>` : ""}
    </article>`;
  }).join("");
  return `${progress("results")}
    <h2>Результаты</h2>
    <p class="notice notice-ok">Скачайте материалы. Готовые файлы хранятся не больше 72 часов. Для постов и каруселей можно заменить фото или написать правки.</p>
    <div class="result-grid">${cards}</div>
    <label class="field">
      <span>Оценка комплекта (по желанию)</span>
      <select id="review-score">
        <option value="">Без оценки</option>
        <option>1</option><option>2</option><option>3</option><option>4</option><option>5</option>
      </select>
      <textarea id="review-comment" placeholder="Комментарий"></textarea>
    </label>
    <div class="btn-row">
      <button class="btn-ghost" type="button" data-action="save-review">Сохранить отзыв</button>
      <a class="btn" href="/api/export/zip" id="download-zip">Скачать весь комплект</a>
      <a class="btn-ghost" href="tarif.html">Недельный пакет за 500 ₽</a>
      <a class="btn-ghost" href="cabinet.html">В кабинет</a>
    </div>
    <p class="notice" id="form-note" hidden></p>`;
}

function statusLabel(status) {
  return {
    queued: "В очереди",
    processing: "Выполняется",
    completed: "Готово",
    failed: "Ошибка",
    canceled: "Отменено",
    waiting_for_input: "Нужно действие"
  }[status] || status;
}

function render() {
  const current = state();
  const step = current.step || "brief";
  const screens = {
    brief: screenBrief,
    strategy: screenStrategy,
    plan: screenPlan,
    run: screenRun,
    results: screenResults
  };
  app.innerHTML = (screens[step] || screenBrief)(current);
  if (step === "plan") {
    refreshReelCosts();
    bindPalettePicker(app);
  }
}

function savePlanFromDom() {
  const plan = (state().plan || []).map((item) => ({ ...item }));
  document.querySelectorAll("[data-plan-index]").forEach((card) => {
    const index = Number(card.dataset.planIndex);
    card.querySelectorAll("[data-plan-field]").forEach((input) => {
      plan[index][input.dataset.planField] = input.value;
    });
    const paletteRoot = card.querySelector(`[data-palette-root="plan-${index}"]`);
    if (paletteRoot) plan[index].palette = readPaletteFromRoot(paletteRoot);
  });
  return plan;
}

let mediaRecorder = null;
let recordedChunks = [];
let recordedUrl = "";
let recordedBlob = null;
const voiceUi = {
  recording: false,
  hasClip: false,
  mode: "brief",
  disputeNote: "",
  disputeText: ""
};

async function startRecorder(mode) {
  if (voiceUi.recording) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedChunks = [];
    const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
    mediaRecorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size) recordedChunks.push(event.data);
    };
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      voiceUi.recording = false;
      recordedBlob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      recordedUrl = URL.createObjectURL(recordedBlob);
      voiceUi.hasClip = recordedBlob.size > 0;
      if (mode === "dispute") {
        voiceUi.disputeNote = "Запись готова. Расшифровываем…";
        keepDisputeOpen();
        render();
        await uploadDisputeVoice(recordedBlob);
      } else {
        saveState({ brief: { ...state().brief, voiceNote: "Запись готова. Расшифровываем…" } });
        render();
        await uploadVoice(recordedBlob);
      }
    };
    mediaRecorder.start();
    voiceUi.recording = true;
    voiceUi.mode = mode;
    if (mode === "dispute") {
      voiceUi.disputeNote = "Идёт запись замечания… Нажмите «Остановить», когда закончите.";
      keepDisputeOpen();
      render();
    } else {
      saveState({ brief: { ...readBriefFromForm(), voiceNote: "Идёт запись… Нажмите «Остановить», когда закончите." } });
      render();
    }
  } catch (error) {
    voiceUi.recording = false;
    if (mode === "dispute") {
      voiceUi.disputeNote = "Микрофон недоступен. Разрешите доступ или введите замечание текстом.";
      keepDisputeOpen();
      render();
    } else {
      note("Микрофон недоступен. Разрешите доступ к микрофону или введите текст вручную.");
    }
  }
}

function keepDisputeOpen() {
  // после render снова откроем блок замечания
  voiceUi.disputeOpen = true;
}

async function handleVoice(action) {
  if (action === "record") {
    await startRecorder("brief");
    return;
  }
  if (action === "dispute-record") {
    document.querySelector("#dispute-box")?.removeAttribute("hidden");
    const existing = document.querySelector("#dispute-text")?.value || "";
    voiceUi.disputeText = existing;
    await startRecorder("dispute");
    return;
  }
  if (action === "stop" || action === "dispute-stop") {
    if (mediaRecorder && voiceUi.recording) mediaRecorder.stop();
    return;
  }
  if (action === "play" && recordedUrl) {
    new Audio(recordedUrl).play();
    return;
  }
  if (action === "clear") {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    recordedUrl = "";
    recordedBlob = null;
    recordedChunks = [];
    voiceUi.hasClip = false;
    saveState({ brief: { ...state().brief, voiceNote: "", voiceText: "" } });
    render();
    return;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function transcribeBlob(blob) {
  const audioBase64 = await blobToBase64(blob);
  return api("/api/transcribe", {
    method: "POST",
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || "audio/webm"
    })
  });
}

async function uploadVoice(blob) {
  try {
    const data = await transcribeBlob(blob);
    const brief = { ...state().brief };
    if (data.text) {
      brief.voiceText = String(data.text).trim();
      brief.voiceNote = "Расшифровка готова. Проверьте текст ниже — он войдёт в общее ТЗ.";
    } else {
      brief.voiceNote = "Запись сохранена, но текст не распознан. Можно наговорить ещё раз или вписать вручную.";
    }
    saveState({ brief });
  } catch (error) {
    saveState({
      brief: {
        ...state().brief,
        voiceNote: error.message || "Распознавание недоступно. Запись можно прослушать, смысл допишите текстом."
      }
    });
  }
  render();
}

async function uploadDisputeVoice(blob) {
  try {
    const data = await transcribeBlob(blob);
    const text = String(data.text || "").trim();
    const prev = String(voiceUi.disputeText || "").trim();
    voiceUi.disputeText = text ? (prev ? prev + "\n" + text : text) : prev;
    voiceUi.disputeNote = text
      ? "Расшифровка замечания готова. Проверьте текст и нажмите «Поспорить»."
      : "Запись есть, но текст не распознан. Впишите замечание вручную.";
  } catch (error) {
    voiceUi.disputeNote = error.message || "Распознавание недоступно. Впишите замечание текстом.";
  }
  keepDisputeOpen();
  render();
  const box = document.querySelector("#dispute-box");
  const area = document.querySelector("#dispute-text");
  if (box) box.hidden = false;
  if (area) area.value = voiceUi.disputeText || "";
}

async function readFiles(fileList) {
  const current = state();
  const limit = 5;
  const next = (current.files || []).slice();
  for (const file of [...fileList].slice(0, Math.max(0, limit - next.length))) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    const dataUrl = `data:${file.type || "application/octet-stream"};base64,${btoa(binary)}`;
    next.push({
      name: file.name,
      kind: file.type.startsWith("image/") ? "photo" : file.type.startsWith("video/") ? "video" : "doc",
      type: file.type,
      size: file.size,
      dataUrl: file.type.startsWith("image/") ? dataUrl : "",
      localOnly: !file.type.startsWith("image/")
    });
  }
  if (next.length > limit) note("В пробном тарифе можно приложить до пяти файлов.");
  saveState({ files: next.slice(0, limit) });
  render();
}

function openZoom(src) {
  if (!src) return;
  let overlay = document.querySelector(".zoom-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "zoom-overlay";
    overlay.innerHTML = `
      <button class="zoom-close" type="button" aria-label="Закрыть">×</button>
      <img class="zoom-image" alt="">`;
    document.body.appendChild(overlay);
    const close = () => {
      overlay.classList.remove("is-open");
      document.body.classList.remove("zoom-open");
    };
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay || event.target.closest(".zoom-close")) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && overlay.classList.contains("is-open")) close();
    });
  }
  const image = overlay.querySelector(".zoom-image");
  image.src = src;
  overlay.classList.add("is-open");
  document.body.classList.add("zoom-open");
}

async function refreshReelCosts() {
  const plan = state().plan || [];
  for (let index = 0; index < plan.length; index += 1) {
    const item = plan[index];
    if (item.format !== "reel") continue;
    const node = document.querySelector(`[data-reel-cost="${index}"]`);
    if (!node) continue;
    const reelType = item.reelType || "infographic";
    try {
      const data = await api("/api/videos/estimate", {
        method: "POST",
        body: JSON.stringify({ format: reelType, durationSec: item.reelDuration || 15 })
      });
      if (data.unavailable) {
        node.textContent = data.note || "Видеогенерация недоступна.";
      } else if (reelType === "realistic" || reelType === "cartoon") {
        node.textContent = data.estimatedCostUsd
          ? `Оценка внешнего video API: ≈ $${data.estimatedCostUsd}. ${data.note || ""}`
          : (data.note || "Оценка недоступна");
        if (data.capped) node.textContent += " Выше лимита — уменьшите длительность.";
      } else {
        node.textContent = "Без внешнего video API — стоимость входит в генерацию материалов.";
      }
    } catch (error) {
      node.textContent = error.message || "Не удалось оценить стоимость.";
    }
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
    reader.readAsDataURL(file);
  });
}

app.addEventListener("click", async (event) => {
  const zoom = event.target.closest("[data-zoom-src]");
  if (zoom) {
    openZoom(zoom.dataset.zoomSrc);
    return;
  }
  const reelTypeBtn = event.target.closest("[data-reel-type]");
  if (reelTypeBtn) {
    const index = Number(reelTypeBtn.dataset.planIndex);
    const plan = savePlanFromDom();
    plan[index].reelType = reelTypeBtn.dataset.reelType;
    if (!plan[index].reelDuration) plan[index].reelDuration = 15;
    saveState({ plan });
    render();
    refreshReelCosts();
    return;
  }
  const voice = event.target.closest("[data-voice]");
  if (voice) {
    await handleVoice(voice.dataset.voice);
    return;
  }
  const remove = event.target.closest("[data-remove-file]");
  if (remove) {
    const files = state().files.slice();
    files.splice(Number(remove.dataset.removeFile), 1);
    saveState({ files });
    render();
    return;
  }
  if (event.target.closest("[data-back]")) {
    const current = state();
    if (current.step === "brief") return;
    const brief = document.querySelector("[data-brief]") ? readBriefFromForm() : current.brief;
    const index = stepIndex(current.step);
    saveState({ brief, step: STEPS[Math.max(0, index - 1)], plan: current.step === "plan" ? savePlanFromDom() : current.plan });
    render();
    return;
  }
  const edit = event.target.closest("[data-edit-text]");
  if (edit) {
    const materials = state().materials.slice();
    const item = materials[Number(edit.dataset.editText)];
    const next = prompt("Новый текст публикации", item.text || item.caption || "");
    if (next === null) return;
    item.text = next;
    item.caption = next;
    saveState({ materials });
    render();
    return;
  }
  const videoCancel = event.target.closest("[data-video-cancel]");
  if (videoCancel) {
    try {
      await api(`/api/videos/${encodeURIComponent(videoCancel.dataset.videoCancel)}/cancel`, {
        method: "POST",
        body: "{}"
      });
      await pollVideoJobs(true);
    } catch (error) {
      note(error.message);
    }
    return;
  }
  const videoRebuild = event.target.closest("[data-video-rebuild]");
  if (videoRebuild) {
    const jobId = videoRebuild.dataset.videoRebuild;
    const root = document.querySelector(`[data-subtitle-job="${jobId}"]`);
    const segments = [];
    root?.querySelectorAll("[data-sub-text]").forEach((node) => {
      const index = Number(node.dataset.subText);
      const current = (state().videoJobs || []).find((job) => job.id === jobId);
      const prev = current?.subtitleSegments?.[index] || { start: index * 3, end: index * 3 + 3 };
      segments.push({ start: prev.start, end: prev.end, text: node.value });
    });
    try {
      await api(`/api/videos/${encodeURIComponent(jobId)}/subtitles`, {
        method: "POST",
        body: JSON.stringify({ segments })
      });
      note("Пересобираем ролик…");
      await api(`/api/videos/${encodeURIComponent(jobId)}/rebuild`, {
        method: "POST",
        body: "{}"
      });
      await pollVideoJobs(true);
    } catch (error) {
      note(error.message);
    }
    return;
  }
  const imageAction = event.target.closest("[data-image-action]");
  if (imageAction) {
    await handleMaterialImage(imageAction.dataset.imageAction, Number(imageAction.dataset.index));
    return;
  }
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const name = action.dataset.action;
  const current = state();

  if (name === "to-strategy") {
    const brief = readBriefFromForm();
    if (!brief.name.trim() || !brief.niche.trim()) return note("Нужны название и ниша.");
    saveState({ brief, step: "strategy" });
    render();
    return;
  }

  if (name === "build-strategy") {
    action.disabled = true;
    note("Собираем стратегию…");
    try {
      const data = await api("/api/strategy", {
        method: "POST",
        body: JSON.stringify({ brief: current.brief, files: current.files })
      });
      saveState({
        strategy: data.strategy,
        strategyVersions: [...(current.strategyVersions || []), data.strategy],
        demo: !!data.strategy.demo,
        step: "strategy"
      });
    } catch (error) {
      action.disabled = false;
      return note(error.message);
    }
    render();
    return;
  }

  if (name === "dispute") {
    document.querySelector("#dispute-box")?.removeAttribute("hidden");
    voiceUi.disputeOpen = true;
    const text = document.querySelector("#dispute-text")?.value.trim() || voiceUi.disputeText.trim();
    if (!text) return note("Напишите или наговорите замечание, затем нажмите «Поспорить» ещё раз.");
    action.disabled = true;
    note("Учитываем замечание…");
    try {
      const data = await api("/api/strategy", {
        method: "POST",
        body: JSON.stringify({ brief: current.brief, files: current.files, dispute: text, previous: current.strategy })
      });
      voiceUi.disputeText = "";
      voiceUi.disputeNote = "";
      voiceUi.disputeOpen = false;
      saveState({
        strategy: data.strategy,
        strategyVersions: [...(current.strategyVersions || []), data.strategy]
      });
    } catch (error) {
      action.disabled = false;
      return note(error.message);
    }
    render();
    return;
  }

  if (name === "accept-strategy") {
    saveState({ step: "plan" });
    render();
    return;
  }

  if (name === "build-plan") {
    action.disabled = true;
    note("Собираем контент-план…");
    try {
      const data = await api("/api/plan", {
        method: "POST",
        body: JSON.stringify({ brief: current.brief, strategy: current.strategy, free: true })
      });
      saveState({ plan: data.plan, step: "plan" });
    } catch (error) {
      action.disabled = false;
      return note(error.message);
    }
    render();
    return;
  }

  if (name === "start-run") {
    const plan = savePlanFromDom();
    const reelCount = plan.filter((item) => item.format === "reel").length;
    if (reelCount > 1) return note("В бесплатной пробе рилс сверх лимита. Оставьте не больше одного рилса или замените формат до запуска.");
    if (plan.length > 3) return note("Бесплатная проба — три материала.");
    for (const item of plan) {
      if (item.format !== "reel") continue;
      if (!item.reelType) item.reelType = "infographic";
      if (item.reelType === "talking_head" && !(item.reelClips || []).length) {
        return note("Для «Говорящей головы» загрузите хотя бы один видеокусок.");
      }
    }
    action.disabled = true;
    note("Ставим задания в очередь…");
    try {
      const data = await api("/api/materials/generate", {
        method: "POST",
        body: JSON.stringify({ brief: current.brief, strategy: current.strategy, plan, files: current.files })
      });
      saveState({ plan, jobs: data.jobs, materials: sanitizeMaterials(data.materials || []), step: "run" });
      pollJobs();
    } catch (error) {
      action.disabled = false;
      return note(error.message);
    }
    render();
    return;
  }

  if (name === "refresh-jobs") {
    try {
      const data = await api("/api/jobs");
      saveState({ jobs: data.jobs, materials: sanitizeMaterials(data.materials || state().materials) });
      const busy = (data.jobs || []).some((job) => job.status === "queued" || job.status === "processing");
      if (!busy) saveState({ step: "results" });
    } catch (error) {
      return note(error.message);
    }
    render();
    return;
  }

  if (name === "to-run") {
    saveState({ step: "run" });
    render();
    return;
  }

  if (name === "save-review") {
    const score = document.querySelector("#review-score")?.value;
    const comment = document.querySelector("#review-comment")?.value || "";
    try {
      await api("/api/reviews", { method: "POST", body: JSON.stringify({ score, comment }) });
      note("Спасибо. Оценка сохранена и не мешает скачиванию.");
    } catch (error) {
      note(error.message);
    }
  }
});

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

async function handleMaterialImage(mode, index) {
  const materials = state().materials.slice();
  const item = materials[index];
  if (!item?.id) return cardNote(index, "Материал не найден.", true);
  const noteText = document.querySelector(`[data-image-note="${index}"]`)?.value.trim() || "";
  const fileInput = document.querySelector(`#image-file-${index}`);
  const file = fileInput?.files?.[0] || null;
  let action = mode;
  if (action === "fill-missing") action = "fill-missing"; // обработается отдельно
  else if (action === "regenerate" && file) action = "edit";
  if ((action === "upload" || action === "edit") && !file) {
    return cardNote(index, "Сначала выберите фото.", true);
  }
  if (action === "edit" && !noteText) {
    return cardNote(index, "Напишите, что поправить на фото.", true);
  }
  const buttons = document.querySelectorAll(`[data-image-action][data-index="${index}"]`);
  buttons.forEach((btn) => { btn.disabled = true; });
  const isCarousel = item.format === "carousel";
  const statusText = action === "upload"
    ? "Сохраняем ваше фото…"
    : action === "edit"
      ? (isCarousel
        ? "Применяем ваше фото и правку ко всем слайдам. Обычно 1–3 минуты…"
        : "Правим фото через AI. Обычно это занимает 20–60 секунд…")
      : action === "fill-missing"
        ? "Генерируем картинки для пустых слайдов…"
        : (isCarousel ? "Пересобираем все слайды через AI…" : "Пересобираем картинку через AI…");
  cardNote(index, statusText);

  if (action === "fill-missing") {
    try {
      await fillMissingSlides(item, index, materials, noteText);
    } catch (error) {
      buttons.forEach((btn) => { btn.disabled = false; });
      cardNote(index, error.message || "Не удалось сгенерировать картинки.", true);
    }
    return;
  }

  try {
    const payload = {
      materialId: item.id,
      mode: action,
      note: noteText
    };
    if (file && (action === "upload" || action === "edit")) {
      cardNote(index, "Читаем фото и отправляем в AI…");
      payload.imageBase64 = await fileToBase64(file);
      payload.mimeType = file.type || "image/png";
    }
    const data = await api("/api/materials/image", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    const next = { ...item, ...data.material };
    if (next.imageUrl) next.imageUrl = withCacheBust(next.imageUrl.split("?")[0]);
    if (Array.isArray(next.slides)) {
      next.slides = next.slides.map((slide) => (
        slide.imageUrl
          ? { ...slide, imageUrl: withCacheBust(String(slide.imageUrl).split("?")[0]) }
          : slide
      ));
    }
    materials[index] = next;
    saveState({ materials });
    const scrollY = window.scrollY;
    render();
    window.scrollTo(0, scrollY);
    const done = action === "upload"
      ? "Своё фото поставлено."
      : action === "edit" && isCarousel
        ? (next.imageError
          ? `Правка применена к слайдам с замечанием: ${next.imageError}`
          : "Правка применена ко всем слайдам карусели.")
        : next.imageError
          ? `Готово с замечанием: ${next.imageError}`
          : "Изображение обновлено.";
    cardNote(index, done, !!next.imageError);
  } catch (error) {
    buttons.forEach((btn) => { btn.disabled = false; });
    cardNote(index, error.message || "Не удалось обновить изображение.", true);
  }
}

async function fillMissingSlides(item, index, materials, noteText) {
  const slides = Array.isArray(item.slides) ? item.slides.slice() : [];
  const missing = slides.map((s, i) => (!s.imageUrl ? i : -1)).filter((i) => i >= 0);
  if (!missing.length) {
    cardNote(index, "У всех слайдов уже есть изображения.", false);
    document.querySelectorAll(`[data-image-action][data-index="${index}"]`).forEach((btn) => { btn.disabled = false; });
    return;
  }
  const fileInput = document.querySelector(`#image-file-${index}`);
  const file = fileInput?.files?.[0] || null;
  let imageBase64 = "";
  let mimeType = "image/png";
  if (file) {
    cardNote(index, "Читаем ваше фото для всех пустых слайдов…");
    imageBase64 = await fileToBase64(file);
    mimeType = file.type || "image/png";
  }
  let done = 0;
  const errors = [];
  for (const sIndex of missing) {
    cardNote(index, `Генерируем слайд ${sIndex + 1} из ${slides.length}…`);
    try {
      const data = await api("/api/materials/image", {
        method: "POST",
        body: JSON.stringify({
          materialId: item.id,
          mode: "regenerate-slide",
          slideIndex: sIndex,
          note: noteText,
          slideText: slides[sIndex].text || `Слайд ${sIndex + 1}`,
          imageBase64,
          mimeType
        })
      });
      if (data.material) {
        const next = { ...item, ...data.material };
        if (Array.isArray(next.slides)) {
          next.slides = next.slides.map((s) => (
            s.imageUrl ? { ...s, imageUrl: withCacheBust(String(s.imageUrl).split("?")[0]) } : s
          ));
        }
        materials[index] = next;
        item = next;
        saveState({ materials: materials.slice() });
        const scrollY = window.scrollY;
        render();
        window.scrollTo(0, scrollY);
        done += 1;
      }
    } catch (error) {
      errors.push(`Слайд ${sIndex + 1}: ${error.message || "ошибка"}`);
    }
  }
  document.querySelectorAll(`[data-image-action][data-index="${index}"]`).forEach((btn) => { btn.disabled = false; });
  const msg = done > 0
    ? `Добавлено изображений: ${done}${errors.length ? ". Ошибки: " + errors.join("; ") : ""}`
    : (errors.join("; ") || "Не удалось сгенерировать.");
  cardNote(index, msg, errors.length > 0 && done === 0);
}

app.addEventListener("change", async (event) => {
  if (event.target.id === "brief-files") {
    await readFiles(event.target.files);
    return;
  }
  if (event.target.matches("[data-reel-clips]")) {
    const index = Number(event.target.dataset.reelClips);
    const plan = savePlanFromDom();
    const files = [...(event.target.files || [])].slice(0, 5);
    const nameNode = document.querySelector(`#reel-clips-name-${index}`);
    if (nameNode) nameNode.textContent = files.length ? `Загрузка ${files.length} файл(ов)…` : "Файлы не выбраны";
    try {
      const clips = [];
      for (const file of files) {
        clips.push(await uploadVideoClip(file));
      }
      plan[index].reelClips = clips;
      saveState({ plan });
      if (nameNode) nameNode.textContent = clips.length ? `Выбрано файлов: ${clips.length}` : "Файлы не выбраны";
    } catch (error) {
      plan[index].reelClips = [];
      saveState({ plan });
      if (nameNode) nameNode.textContent = "Файлы не выбраны";
      note(error.message || "Не удалось загрузить видеокуски.");
    }
    return;
  }
  if (event.target.matches("[data-plan-field]")) {
    const plan = savePlanFromDom();
    saveState({ plan });
    if (event.target.dataset.planField === "format") render();
    if (["reelDuration", "format"].includes(event.target.dataset.planField)) refreshReelCosts();
    return;
  }
  if (event.target.matches("[data-image-file]")) {
    const index = event.target.dataset.imageFile;
    const nameNode = document.querySelector(`#image-file-name-${index}`);
    if (nameNode) nameNode.textContent = event.target.files?.[0]?.name || "Файл не выбран";
    return;
  }
  if (event.target.matches("[data-brief]")) {
    if (voiceUi.recording) {
      // во время записи не перерисовываем весь экран — иначе пропадёт «Остановить»
      const brief = readBriefFromForm();
      brief.voiceNote = state().brief.voiceNote;
      saveState({ brief });
      return;
    }
    saveState({ brief: readBriefFromForm() });
    if (["online", "hasLocal", "hidePrice", "tone"].includes(event.target.dataset.brief)) render();
  }
});

let pollTimer = null;
function pollJobs() {
  clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    if (state().step !== "run") {
      clearInterval(pollTimer);
      return;
    }
    try {
      const data = await api("/api/jobs");
      saveState({ jobs: data.jobs, materials: sanitizeMaterials(data.materials || state().materials) });
      const busy = (data.jobs || []).some((job) => job.status === "queued" || job.status === "processing");
      if (!busy) {
        clearInterval(pollTimer);
        saveState({ step: "results" });
      }
      render();
    } catch (error) {
      /* keep polling later */
    }
  }, 2000);
}

{
  const current = state();
  if (current.materials?.length) {
    saveState({ materials: sanitizeMaterials(current.materials) });
  }
}
render();
if (state().step === "run") pollJobs();

async function syncMaterialsFromServer() {
  try {
    const data = await api("/api/jobs");
    if (!Array.isArray(data.materials)) return;
    const local = sanitizeMaterials(state().materials || []);
    const byId = new Map(local.map((item) => [item.id, item]));
    data.materials.forEach((item) => {
      const normalized = normalizeClientMaterial(item);
      const prev = byId.get(normalized.id);
      byId.set(normalized.id, prev ? { ...prev, ...normalized } : normalized);
    });
    const merged = [...byId.values()];
    saveState({
      materials: merged,
      jobs: data.jobs || state().jobs
    });
    if (state().step === "results" || state().step === "run") render();
  } catch (error) {
    /* guest / offline */
  }
}

let videoPollTimer = null;
async function pollVideoJobs(forceRender) {
  try {
    const data = await api("/api/videos");
    const jobsList = data.jobs || [];
    const prevJobs = state().videoJobs || [];
    let needFullRender = !!forceRender;
    jobsList.forEach((job) => {
      const old = prevJobs.find((item) => item.id === job.id);
      if (!old || old.status !== job.status || (old.resultUrl || "") !== (job.resultUrl || "")) {
        needFullRender = true;
      } else if (old.progress !== job.progress || old.stage !== job.stage) {
        patchVideoProgressDom(job);
      }
    });
    if (prevJobs.length !== jobsList.length) needFullRender = true;
    saveState({ videoJobs: jobsList });
    const materials = sanitizeMaterials(state().materials || []).map((item) => {
      const related = jobsList.find((job) => job.materialId === item.id && job.resultUrl);
      if (!related) return item;
      return { ...item, videoUrl: related.resultUrl, downloadUrl: related.resultUrl || item.downloadUrl };
    });
    saveState({ materials });
    const busy = jobsList.some((job) => videoJobBusy(job));
    if (needFullRender && (state().step === "results" || state().step === "run" || forceRender)) {
      const scrollY = window.scrollY;
      render();
      window.scrollTo(0, scrollY);
    }
    clearTimeout(videoPollTimer);
    if (busy && (state().step === "results" || state().step === "run")) {
      videoPollTimer = setTimeout(() => pollVideoJobs(), 2000);
    }
  } catch (error) {
    /* ignore */
  }
}

loadVideoFormats().then(() => {
  if (state().step === "plan") render();
});
syncMaterialsFromServer();
pollVideoJobs();
