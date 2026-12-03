const view = document.querySelector("#cabinet");
const links = document.querySelectorAll("[data-view]");

function current() {
  return loadState();
}

function show(name) {
  links.forEach((link) => link.classList.toggle("is-on", link.dataset.view === name));
  const data = current();
  const screens = { week: week, company: company, projects: projects, billing: billing };
  view.innerHTML = (screens[name] || week)(data);
}

function week(data) {
  const materials = data.materials || [];
  if (!materials.length) {
    return `<div class="empty"><h2>Материалов пока нет</h2><p>Сначала пройдите знакомство и согласуйте план.</p><a class="btn" href="scenario.html">Создать материалы</a></div>`;
  }
  const cards = materials.map((item) => {
    const expires = item.expiresAt ? new Date(item.expiresAt).toLocaleString("ru-RU") : "—";
    return `<article class="result-card">
      <p class="tag">${esc(formatLabel(item.format))}</p>
      <h3>${esc(item.topic || "Материал")}</h3>
      <p>${esc(item.caption || item.text || "")}</p>
      <p class="muted">Хранение до ${esc(expires)}</p>
      ${item.videoUrl ? `<video controls src="${esc(item.videoUrl)}"></video>` : ""}
      ${item.imageUrl ? `<img src="${esc(item.imageUrl)}" alt="">` : ""}
    </article>`;
  }).join("");
  return `<h2>Результаты проекта</h2><div class="stack">${cards}</div>`;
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
    </article>`;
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

links.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    show(link.dataset.view);
  });
});

show("week");

async function syncServer() {
  try {
    const data = await api("/api/me");
    if (data.quota) saveState({ quota: data.quota });
    if (data.materials) saveState({ materials: data.materials });
    show(document.querySelector(".cab-nav a.is-on")?.dataset.view || "week");
  } catch (error) {
    /* guest mode */
  }
}

syncServer();
