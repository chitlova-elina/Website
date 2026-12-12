const SITE_NAME = "Неделя";
const STORAGE_KEY = "nedelya-project-v2";
const SUPPORT = {
  name: "Элина Читлова",
  teaser: "Есть вопрос по контенту? Спросите iBot",
  greeting: "Привет! Если есть вопросы, как делать контент — могу подсказать. Спрашивайте смело.",
  text: "Нужен живой разбор — напишите Элине. Я Элина Читлова, контент-маркетолог и создатель этого сервиса.",
  max: "https://max.ru/u/f9LHodD0cOLmshA6oQIwTrAY8Q-tf3VdI4eRzXcqJX5MhgquHUVFjIzndIY",
  telegram: "https://t.me/chitlovaelina",
  site: "https://marketolog-chitlova.ru/"
};

const TONES = [
  { id: "friendly", title: "Дружелюбный" },
  { id: "expert", title: "Экспертный" },
  { id: "partner", title: "Партнёрский" },
  { id: "energetic", title: "Энергичный" },
  { id: "calm", title: "Спокойный" },
  { id: "custom", title: "Свой тон" }
];

const FORMAT_LABELS = {
  post: "Статичный пост",
  carousel: "Карусель",
  reel: "Рилс"
};

const REEL_TYPES = [
  { id: "infographic", title: "Инфографика", hint: "Цифры, схемы и карточки с движением" },
  { id: "talking_head", title: "Говорящая голова", hint: "Ваши куски + субтитры и монтаж" }
];

const REEL_TYPES_LATER = [
  { id: "realistic", title: "Реалистичное видео", hint: "Подключим после запуска проекта" },
  { id: "cartoon", title: "Мультик", hint: "Подключим после запуска проекта" }
];

function reelTypeLabel(id) {
  return REEL_TYPES.find((item) => item.id === id)?.title || id || "Рилс";
}

const REEL_PALETTES = [
  { id: "auto", label: "Авто", bg: "#171A20", text: "#FFFFFF", accent: "#80B7FF" },
  { id: "cobalt", label: "Кобальт", bg: "#10285E", text: "#FFFFFF", accent: "#FF997F" },
  { id: "warm", label: "Тёплый", bg: "#3A2424", text: "#FFF5E9", accent: "#FFB486" },
  { id: "mono", label: "Монохром", bg: "#191919", text: "#FAFAFA", accent: "#D6D6D6" },
  { id: "custom", label: "Своя", bg: "#171A20", text: "#FFFFFF", accent: "#80B7FF" }
];

function renderPalettePicker({ name = "reel-palette", selected = "auto", prefix = "" } = {}) {
  const current = String(selected || "auto");
  return `<div class="palette-picker" data-palette-root="${esc(prefix)}">
    <span class="palette-label">Цветовая гамма</span>
    <div class="palette-grid" role="radiogroup" aria-label="Цветовая гамма">
      ${REEL_PALETTES.map((item) => `
        <button class="palette-swatch ${current === item.id ? "is-on" : ""}" type="button"
          role="radio" aria-checked="${current === item.id ? "true" : "false"}"
          data-palette-id="${esc(item.id)}"
          data-palette-bg="${esc(item.bg)}"
          data-palette-text="${esc(item.text)}"
          data-palette-accent="${esc(item.accent)}"
          title="${esc(item.label)}">
          <span class="palette-chips" aria-hidden="true">
            <i style="background:${esc(item.bg)}"></i>
            <i style="background:${esc(item.text)}"></i>
            <i style="background:${esc(item.accent)}"></i>
          </span>
          <strong>${esc(item.label)}</strong>
          <em class="palette-check" aria-hidden="true">✓</em>
        </button>`).join("")}
    </div>
    <div class="palette-preview" data-palette-preview hidden>
      <span class="palette-preview-caption">Субтитр</span>
      <span class="palette-preview-card">Графика</span>
    </div>
    <div class="palette-custom" data-palette-custom ${current === "custom" ? "" : "hidden"}>
      <label>Подложка <input type="color" data-palette-custom-bg value="#171A20"></label>
      <label>Текст <input type="color" data-palette-custom-text value="#FFFFFF"></label>
      <label>Акцент <input type="color" data-palette-custom-accent value="#80B7FF"></label>
    </div>
  </div>`;
}

function readPaletteFromRoot(root) {
  if (!root) return { mode: "auto" };
  const on = root.querySelector(".palette-swatch.is-on");
  const id = on?.dataset.paletteId || "auto";
  if (id === "custom") {
    return {
      mode: "custom",
      bg: root.querySelector("[data-palette-custom-bg]")?.value || "#171A20",
      text: root.querySelector("[data-palette-custom-text]")?.value || "#FFFFFF",
      accent: root.querySelector("[data-palette-custom-accent]")?.value || "#80B7FF"
    };
  }
  return {
    mode: id,
    bg: on?.dataset.paletteBg,
    text: on?.dataset.paletteText,
    accent: on?.dataset.paletteAccent
  };
}

function bindPalettePicker(scope = document) {
  scope.querySelectorAll("[data-palette-root]").forEach((root) => {
    if (root.dataset.bound === "1") return;
    root.dataset.bound = "1";
    const preview = root.querySelector("[data-palette-preview]");
    const custom = root.querySelector("[data-palette-custom]");
    const applyPreview = (bg, text, accent) => {
      if (!preview) return;
      preview.hidden = false;
      preview.style.setProperty("--p-bg", bg);
      preview.style.setProperty("--p-text", text);
      preview.style.setProperty("--p-accent", accent);
    };
    root.querySelectorAll(".palette-swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll(".palette-swatch").forEach((node) => {
          node.classList.remove("is-on");
          node.setAttribute("aria-checked", "false");
        });
        btn.classList.add("is-on");
        btn.setAttribute("aria-checked", "true");
        if (custom) custom.hidden = btn.dataset.paletteId !== "custom";
        applyPreview(btn.dataset.paletteBg, btn.dataset.paletteText, btn.dataset.paletteAccent);
      });
    });
    root.querySelectorAll("[data-palette-custom-bg],[data-palette-custom-text],[data-palette-custom-accent]").forEach((input) => {
      input.addEventListener("input", () => {
        applyPreview(
          root.querySelector("[data-palette-custom-bg]")?.value,
          root.querySelector("[data-palette-custom-text]")?.value,
          root.querySelector("[data-palette-custom-accent]")?.value
        );
      });
    });
    const on = root.querySelector(".palette-swatch.is-on");
    if (on) applyPreview(on.dataset.paletteBg, on.dataset.paletteText, on.dataset.paletteAccent);
  });
}

function videoJobBusy(job) {
  return !!job && ["queued", "planning", "generating_assets", "rendering"].includes(job.status);
}

function videoProgressPercent(job) {
  return Math.max(0, Math.min(100, Math.round(Number(job?.progress) || 0)));
}

function videoProgressStage(job) {
  if (!job) return "Ожидание";
  if (job.status === "failed") return job.stage || "Ошибка";
  if (job.status === "completed") return job.stage || "Готово";
  if (job.status === "cancelled") return "Отменено";
  return job.stage || "Идёт монтаж…";
}

function renderVideoProgress(job, { idleText = "Видео ещё не собрано.", showCancel = false } = {}) {
  if (!job) {
    return `<div class="video-progress"><p class="video-progress-stage muted">${esc(idleText)}</p></div>`;
  }
  const pct = videoProgressPercent(job);
  const busy = videoJobBusy(job);
  const failed = job.status === "failed";
  return `<div class="video-progress${busy ? " is-live" : ""}" data-video-progress="${esc(job.id)}">
    <div class="video-progress-head">
      <p class="video-progress-stage muted">${esc(videoProgressStage(job))}</p>
      <strong class="video-progress-pct">${pct}%</strong>
    </div>
    <div class="video-progress-track${busy ? " is-busy" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Прогресс сборки рилса">
      <i style="width:${pct}%"></i>
    </div>
    ${busy ? `<p class="video-progress-hint muted">Монтаж идёт на сервере — страница сама обновит шкалу.</p>` : ""}
    ${failed && job.error ? `<p class="field-error">${esc(job.error)}</p>` : ""}
    ${busy && showCancel ? `<button class="btn-ghost" type="button" data-video-cancel="${esc(job.id)}">Отменить</button>` : ""}
  </div>`;
}

function patchVideoProgressDom(job) {
  if (!job?.id) return false;
  const nodes = document.querySelectorAll(`[data-video-progress="${job.id}"]`);
  if (!nodes.length) return false;
  const pct = videoProgressPercent(job);
  const busy = videoJobBusy(job);
  const stageText = videoProgressStage(job);
  nodes.forEach((root) => {
    root.classList.toggle("is-live", busy);
    const stage = root.querySelector(".video-progress-stage");
    const pctEl = root.querySelector(".video-progress-pct");
    const track = root.querySelector(".video-progress-track");
    const bar = track?.querySelector("i");
    const hint = root.querySelector(".video-progress-hint");
    if (stage) stage.textContent = stageText;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (bar) bar.style.width = `${pct}%`;
    if (track) {
      track.classList.toggle("is-busy", busy);
      track.setAttribute("aria-valuenow", String(pct));
    }
    if (hint) hint.hidden = !busy;
  });
  return true;
}

function blankProject() {
  return {
    step: "brief",
    brief: {
      name: "",
      niche: "",
      city: "",
      online: false,
      hasLocal: false,
      address: "",
      offer: "",
      price: "",
      hidePrice: false,
      audience: "",
      tone: "friendly",
      toneCustom: "",
      cta: "",
      contact: "",
      extra: "",
      sources: "",
      voiceNote: "",
      voiceText: "",
      clarifications: []
    },
    files: [],
    strategy: null,
    strategyVersions: [],
    plan: [],
    materials: [],
    jobs: [],
    videoJobs: [],
    quota: {
      freeUsed: 0,
      freeLimit: 3,
      weekRemaining: 0,
      pack: "none"
    },
    authHint: null,
    demo: false
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return blankProject();
    return deepMerge(blankProject(), JSON.parse(raw));
  } catch (error) {
    return blankProject();
  }
}

function saveState(patch) {
  const next = deepMerge(loadState(), patch || {});
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

function deepMerge(base, patch) {
  if (Array.isArray(patch)) return patch.slice();
  if (!patch || typeof patch !== "object") return patch === undefined ? base : patch;
  const out = { ...base };
  Object.keys(patch).forEach((key) => {
    const value = patch[key];
    if (value && typeof value === "object" && !Array.isArray(value) && base[key] && typeof base[key] === "object" && !Array.isArray(base[key])) {
      out[key] = deepMerge(base[key], value);
    } else {
      out[key] = value;
    }
  });
  return out;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function formatLabel(id) {
  return FORMAT_LABELS[id] || id;
}

function toneLabel(brief) {
  if (brief.tone === "custom" && brief.toneCustom) return brief.toneCustom;
  const found = TONES.find((item) => item.id === brief.tone);
  return found ? found.title : "спокойный";
}

function apiUrl(path) {
  return path.startsWith("/") ? path : "/" + path;
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !(options.body instanceof Blob) && !(options.body instanceof File) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  let response;
  try {
    response = await fetch(apiUrl(path), {
      credentials: "include",
      ...options,
      headers
    });
  } catch (error) {
    throw new Error("Нет связи с сервером. Обновите страницу и попробуйте снова.");
  }
  let data = null;
  const text = await response.text();
  try {
    data = text ? JSON.parse(text) : {};
  } catch (error) {
    data = { message: text || "Сервер вернул непонятный ответ." };
  }
  if (!response.ok) {
    const err = new Error(data.message || "Запрос не выполнен.");
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function uploadVideoClip(file) {
  const response = await fetch(apiUrl("/api/videos/clips"), {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "X-Filename": encodeURIComponent(file.name || "clip.mp4")
    },
    body: file
  });
  let data = null;
  const text = await response.text();
  try {
    data = text ? JSON.parse(text) : {};
  } catch (error) {
    data = { message: text || "Сервер вернул непонятный ответ." };
  }
  if (!response.ok) {
    throw new Error(data.message || "Не удалось загрузить видеокусок.");
  }
  return {
    clipId: data.clipId,
    name: data.name || file.name || "clip.mp4",
    size: data.size || file.size || 0
  };
}

function mountSupport() {
  if (document.querySelector(".support")) return;
  const root = document.createElement("aside");
  root.className = "support";
  root.innerHTML = `
    <div class="support-card">
      <button class="support-teaser" type="button" data-support-toggle aria-expanded="false">
        <span class="support-teaser-text">${esc(SUPPORT.teaser)}</span>
        <span class="support-teaser-icon" aria-hidden="true"></span>
      </button>
      <div class="support-body" hidden>
        <div class="ibot-head">
          <div class="support-avatar" aria-hidden="true">iB</div>
          <div>
            <strong class="ibot-title">iBot · советы по контенту</strong>
            <p class="muted ibot-sub">Отвечает через актуальную модель ChatGPT</p>
          </div>
        </div>
        <div class="ibot-thread" data-ibot-thread>
          <div class="ibot-msg is-bot">${esc(SUPPORT.greeting)}</div>
        </div>
        <form class="ibot-form" data-ibot-form>
          <label class="ibot-field">
            <span class="visually-hidden">Ваш вопрос</span>
            <textarea data-ibot-input rows="2" placeholder="Например: какой хук взять для рилса?" maxlength="2000"></textarea>
          </label>
          <button class="btn" type="submit" data-ibot-send>Спросить</button>
        </form>
        <p class="notice" data-ibot-note hidden></p>
        <p class="muted ibot-human">${esc(SUPPORT.text)}</p>
        <div class="support-links">
          <a class="btn-ghost" href="${esc(SUPPORT.telegram)}" target="_blank" rel="noopener">Telegram</a>
          <a class="btn-ghost" href="${esc(SUPPORT.max)}" target="_blank" rel="noopener">MAX</a>
          <a class="btn-ghost" href="${esc(SUPPORT.site)}" target="_blank" rel="noopener">Сайт</a>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const toggle = root.querySelector("[data-support-toggle]");
  const body = root.querySelector(".support-body");
  const form = root.querySelector("[data-ibot-form]");
  const input = root.querySelector("[data-ibot-input]");
  const thread = root.querySelector("[data-ibot-thread]");
  const note = root.querySelector("[data-ibot-note]");
  const sendBtn = root.querySelector("[data-ibot-send]");
  const history = [];

  const showNote = (text, isError) => {
    if (!note) return;
    note.hidden = !text;
    note.textContent = text || "";
    note.classList.toggle("notice-error", !!isError);
  };

  const appendMsg = (text, role) => {
    if (!thread) return;
    const node = document.createElement("div");
    node.className = `ibot-msg ${role === "user" ? "is-user" : "is-bot"}`;
    node.textContent = text;
    thread.appendChild(node);
    thread.scrollTop = thread.scrollHeight;
  };

  toggle?.addEventListener("click", () => {
    const open = root.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (body) body.hidden = !open;
    if (open) input?.focus();
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = String(input?.value || "").trim();
    if (!message) return;
    appendMsg(message, "user");
    history.push({ role: "user", content: message });
    input.value = "";
    showNote("");
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = "Думаю…";
    }
    try {
      const data = await api("/api/support/chat", {
        method: "POST",
        body: JSON.stringify({
          message,
          history: history.slice(0, -1)
        })
      });
      const reply = String(data.reply || "").trim() || "Пока не получилось ответить. Попробуйте ещё раз.";
      appendMsg(reply, "assistant");
      history.push({ role: "assistant", content: reply });
    } catch (error) {
      showNote(error.message || "Не удалось связаться с iBot.", true);
    } finally {
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Спросить";
      }
      input?.focus();
    }
  });

  input?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form?.requestSubmit();
    }
  });
}

function enhanceFooter() {
  const nav = document.querySelector(".foot nav");
  if (!nav) return;
  const links = [
    ["tarif.html", "Тарифы и цены"],
    ["about.html", "О вас"],
    ["materials.html", "Материалы"],
    ["offer.html", "Оферта"],
    ["privacy.html", "Политика конфиденциальности"]
  ];
  nav.innerHTML = links.map(([href, label]) => `<a href="${href}">${label}</a>`).join("");
}

function cabinetIconSvg() {
  return `<svg class="enter-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="8" r="3.25" stroke="currentColor" stroke-width="1.7"/>
    <path d="M5.5 19.25c1.6-3.1 3.9-4.65 6.5-4.65s4.9 1.55 6.5 4.65" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  </svg>`;
}

function packLabel(pack) {
  if (pack === "week") return "Недельный пакет";
  if (pack === "month") return "Месячный пакет";
  return "Бесплатный доступ";
}

function setHeaderAccount(user) {
  const enter = document.querySelector(".top .enter");
  if (!enter) return;
  const onAccount =
    /settings\.html$/i.test(location.pathname) ||
    location.pathname.endsWith("/settings") ||
    /cabinet\.html$/i.test(location.pathname) ||
    location.pathname.endsWith("/cabinet");
  if (user || onAccount) {
    enter.href = "settings.html";
    enter.classList.add("enter-cabinet");
    enter.setAttribute("aria-label", user?.email ? `Личный кабинет · ${user.email}` : "Личный кабинет");
    enter.title = user?.email ? user.email : "Личный кабинет";
    enter.innerHTML = cabinetIconSvg() + `<span class="enter-label">Кабинет</span>`;
  } else {
    enter.href = "login.html";
    enter.classList.remove("enter-cabinet");
    enter.removeAttribute("aria-label");
    enter.title = "";
    enter.textContent = "Войти";
  }
}

async function enhanceHeader() {
  const onAccount =
    /settings\.html$/i.test(location.pathname) ||
    location.pathname.endsWith("/settings") ||
    /cabinet\.html$/i.test(location.pathname) ||
    location.pathname.endsWith("/cabinet");
  if (onAccount) setHeaderAccount({ email: "" });
  try {
    const data = await api("/api/me");
    setHeaderAccount(data.user || null);
  } catch (error) {
    if (!onAccount) setHeaderAccount(null);
  }
}

document.querySelectorAll("[data-site-name]").forEach((node) => {
  node.textContent = SITE_NAME;
});

document.addEventListener("DOMContentLoaded", () => {
  mountSupport();
  enhanceFooter();
  enhanceHeader();
});
