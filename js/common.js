const SITE_NAME = "Неделя";
const STORAGE_KEY = "nedelya-project-v2";
const SUPPORT = {
  name: "Элина Читлова",
  text: "Возникли вопросы или нужен индивидуальный подход? Напишите мне. Я Элина Читлова, контент-маркетолог и создатель этого сервиса. Помогу разобраться.",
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
      clarifications: []
    },
    files: [],
    strategy: null,
    strategyVersions: [],
    plan: [],
    materials: [],
    jobs: [],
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
  const response = await fetch(apiUrl(path), {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });
  let data = null;
  const text = await response.text();
  try {
    data = text ? JSON.parse(text) : {};
  } catch (error) {
    data = { message: text || "Сервер вернул непонятный ответ." };
  }
  if (!response.ok) {
    const error = new Error(data.message || "Запрос не выполнен.");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function mountSupport() {
  if (document.querySelector(".support")) return;
  const root = document.createElement("aside");
  root.className = "support";
  root.innerHTML = `
    <button class="btn-ghost support-toggle" type="button" data-support-toggle>Помощь</button>
    <div class="support-card">
      <div class="support-avatar" aria-hidden="true">ЭЧ</div>
      <p>${esc(SUPPORT.text)}</p>
      <div class="support-links">
        <a class="btn-ghost" href="${esc(SUPPORT.telegram)}" target="_blank" rel="noopener">Telegram</a>
        <a class="btn-ghost" href="${esc(SUPPORT.max)}" target="_blank" rel="noopener">MAX</a>
        <a class="btn-ghost" href="${esc(SUPPORT.site)}" target="_blank" rel="noopener">Сайт</a>
      </div>
    </div>`;
  document.body.appendChild(root);
  root.querySelector("[data-support-toggle]")?.addEventListener("click", () => {
    root.classList.toggle("is-open");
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

document.querySelectorAll("[data-site-name]").forEach((node) => {
  node.textContent = SITE_NAME;
});

document.addEventListener("DOMContentLoaded", () => {
  mountSupport();
  enhanceFooter();
});
