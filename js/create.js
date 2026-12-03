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
      <label class="field"><span>Дополнительная информация</span><textarea data-brief="extra">${esc(b.extra)}</textarea></label>
      <label class="field"><span>Источники и конкуренты</span><textarea data-brief="sources" placeholder="Ссылки, которые нужно учесть">${esc(b.sources)}</textarea></label>
      <div class="field">
        <span>Голосовой ввод</span>
        <p class="muted">Наговорите ответы голосом. После остановки сервер попробует расшифровать запись и добавить текст в дополнительную информацию.</p>
        <div class="voice-row">
          <button class="btn-ghost" type="button" data-voice="record" ${voiceUi.recording ? "disabled" : ""}>Записать</button>
          <button class="btn-ghost" type="button" data-voice="stop" ${voiceUi.recording ? "" : "disabled"}>Остановить</button>
          <button class="btn-ghost" type="button" data-voice="play" ${voiceUi.hasClip && !voiceUi.recording ? "" : "disabled"}>Прослушать</button>
          <button class="btn-ghost" type="button" data-voice="clear" ${voiceUi.hasClip && !voiceUi.recording ? "" : "disabled"}>Удалить</button>
        </div>
        <p class="notice" id="voice-note" ${b.voiceNote || voiceUi.recording ? "" : "hidden"}>${esc(voiceUi.recording ? "Идёт запись… Нажмите «Остановить», когда закончите. До 3 минут." : (b.voiceNote || ""))}</p>
      </div>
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
    <label class="field" id="dispute-box" hidden>
      <span>Что поправить</span>
      <textarea id="dispute-text" placeholder="Напишите замечание текстом"></textarea>
      <div class="voice-row">
        <button class="btn-ghost" type="button" data-voice="dispute">Записать замечание голосом</button>
      </div>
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
      ${item.format === "reel" ? `<label class="field"><span>Формат монтажа</span>
        <select data-plan-field="reelType">
          <option value="talking" ${item.reelType === "talking" ? "selected" : ""}>Говорящая голова</option>
          <option value="demo" ${item.reelType === "demo" ? "selected" : ""}>Демонстрация товара</option>
          <option value="photos" ${item.reelType === "photos" || !item.reelType ? "selected" : ""}>Ролик из фотографий</option>
        </select>
      </label>` : ""}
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

function screenResults(current) {
  const materials = current.materials || [];
  if (!materials.length) {
    return `${progress("results")}
      <h2>Результаты</h2>
      <p class="lead">Готовых материалов пока нет.</p>
      ${nav(true, "Вернуться к выполнению", "to-run")}`;
  }
  const cards = materials.map((item, index) => {
    const expires = item.expiresAt ? new Date(item.expiresAt).toLocaleString("ru-RU") : "—";
    const preview = item.imageUrl
      ? `<img src="${esc(item.imageUrl)}" alt="">`
      : item.videoUrl
        ? `<video controls src="${esc(item.videoUrl)}"></video>`
        : `<p class="muted">Предпросмотр появится после генерации файлов.</p>`;
    const slides = (item.slides || []).map((slide, sIndex) => `
      <div class="slide"><p class="tag">Слайд ${sIndex + 1}</p><p>${esc(slide.text || "")}</p>
      ${slide.imageUrl ? `<img src="${esc(slide.imageUrl)}" alt="">` : ""}</div>`).join("");
    return `<article class="result-card">
      <p class="tag">${esc(formatLabel(item.format))}</p>
      <h3>${esc(item.topic || "Материал")}</h3>
      ${preview}
      <p>${esc(item.caption || item.text || "")}</p>
      ${slides ? `<div class="carousel-preview">${slides}</div>` : ""}
      <p class="muted">Хранение до ${esc(expires)}. После срока файлы удаляются.</p>
      <div class="btn-row">
        <button class="btn-ghost" type="button" data-edit-text="${index}">Изменить текст</button>
        <a class="btn-ghost" href="${esc(item.downloadUrl || "#")}" ${item.downloadUrl ? "download" : ""} data-download="${index}">Скачать материал</a>
      </div>
      ${item.demo ? `<p class="notice">Пример: демо-результат, не ответ нейросети.</p>` : ""}
    </article>`;
  }).join("");
  return `${progress("results")}
    <h2>Результаты</h2>
    <p class="notice notice-ok">Скачайте материалы. Готовые файлы хранятся не больше 72 часов.</p>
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
}

function savePlanFromDom() {
  const plan = (state().plan || []).map((item) => ({ ...item }));
  document.querySelectorAll("[data-plan-index]").forEach((card) => {
    const index = Number(card.dataset.planIndex);
    card.querySelectorAll("[data-plan-field]").forEach((input) => {
      plan[index][input.dataset.planField] = input.value;
    });
  });
  return plan;
}

let mediaRecorder = null;
let recordedChunks = [];
let recordedUrl = "";
let recordedBlob = null;
const voiceUi = { recording: false, hasClip: false };

async function handleVoice(action) {
  if (action === "record") {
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
        saveState({ brief: { ...state().brief, voiceNote: "Запись готова. Расшифровываем…" } });
        render();
        await uploadVoice(recordedBlob);
      };
      mediaRecorder.start();
      voiceUi.recording = true;
      saveState({ brief: { ...readBriefFromForm(), voiceNote: "Идёт запись… Нажмите «Остановить», когда закончите." } });
      render();
    } catch (error) {
      voiceUi.recording = false;
      note("Микрофон недоступен. Разрешите доступ к микрофону или введите текст вручную.");
    }
    return;
  }
  if (action === "stop") {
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
    saveState({ brief: { ...state().brief, voiceNote: "" } });
    render();
    return;
  }
  if (action === "dispute") {
    note("Напишите замечание текстом в поле ниже. Голосовое замечание можно добавить через запись на шаге знакомства.");
    document.querySelector("#dispute-box")?.removeAttribute("hidden");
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

async function uploadVoice(blob) {
  try {
    const audioBase64 = await blobToBase64(blob);
    const data = await api("/api/transcribe", {
      method: "POST",
      body: JSON.stringify({
        audioBase64,
        mimeType: blob.type || "audio/webm"
      })
    });
    const brief = { ...state().brief };
    if (data.text) brief.extra = (brief.extra ? brief.extra + "\n" : "") + data.text;
    brief.voiceNote = data.text
      ? "Расшифровка добавлена в «Дополнительная информация». Проверьте и поправьте текст."
      : "Запись сохранена, но текст не распознан.";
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

app.addEventListener("click", async (event) => {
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
    const text = document.querySelector("#dispute-text")?.value.trim();
    if (!text) return note("Напишите, с чем не согласны, и нажмите «Поспорить» ещё раз.");
    action.disabled = true;
    note("Учитываем замечание…");
    try {
      const data = await api("/api/strategy", {
        method: "POST",
        body: JSON.stringify({ brief: current.brief, files: current.files, dispute: text, previous: current.strategy })
      });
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
    action.disabled = true;
    note("Ставим задания в очередь…");
    try {
      const data = await api("/api/materials/generate", {
        method: "POST",
        body: JSON.stringify({ brief: current.brief, strategy: current.strategy, plan, files: current.files })
      });
      saveState({ plan, jobs: data.jobs, materials: data.materials || [], step: "run" });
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
      saveState({ jobs: data.jobs, materials: data.materials || state().materials });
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

app.addEventListener("change", async (event) => {
  if (event.target.id === "brief-files") {
    await readFiles(event.target.files);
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
      saveState({ jobs: data.jobs, materials: data.materials || state().materials });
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

render();
if (state().step === "run") pollJobs();
