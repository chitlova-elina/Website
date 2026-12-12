const root = document.querySelector("#settings");

function initialFromEmail(email) {
  const local = String(email || "").split("@")[0] || "";
  return (local.slice(0, 1) || "?").toUpperCase();
}

function tariffStatus(quota) {
  const pack = quota?.pack || "none";
  if (pack === "week" || pack === "month") {
    return {
      badge: packLabel(pack),
      tone: "ok",
      detail: `Осталось материалов в пакете: ${quota.weekRemaining || 0}`
    };
  }
  return {
    badge: "Тариф не активен",
    tone: "warn",
    detail: `Бесплатно использовано ${quota?.freeUsed || 0} из ${quota?.freeLimit || 3}`
  };
}

function render(data) {
  const user = data.user;
  if (!user) {
    root.innerHTML = `<div class="empty">
      <h2>Нужен вход</h2>
      <p>Чтобы увидеть почту, тариф и имя, войдите по коду из письма.</p>
      <a class="btn" href="login.html">Войти</a>
    </div>`;
    return;
  }

  const quota = data.quota || {};
  const status = tariffStatus(quota);
  const created = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
    : "—";

  root.innerHTML = `
    <div class="settings-main">
      <section class="settings-section">
        <h2>Пользователь</h2>
        <label class="settings-row field">
          <span>Имя</span>
          <input id="settings-name" type="text" maxlength="80" value="${esc(user.name || "")}" placeholder="Как к вам обращаться">
        </label>
        <div class="settings-row">
          <div>
            <p class="settings-label">Почта</p>
            <p>${esc(user.email)}</p>
            <p class="muted">Вход по коду на эту почту. Пароль не нужен.</p>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn" type="button" data-save-name>Сохранить имя</button>
          <p class="notice" data-name-note hidden></p>
        </div>
      </section>

      <section class="settings-section">
        <h2>Тариф</h2>
        <div class="settings-row">
          <div>
            <p class="settings-label">Текущий план</p>
            <p><span class="settings-badge settings-badge-${status.tone}">${esc(status.badge)}</span></p>
            <p class="muted">${esc(status.detail)}</p>
            ${user.renew ? `<p class="muted">Подключено еженедельное продление.</p>` : ""}
          </div>
          <a class="btn-ghost" href="tarif.html">Тарифы и цены</a>
        </div>
        <div class="settings-row">
          <div>
            <p class="settings-label">Материалы</p>
            <p class="muted">Результаты проекта и скачивание файлов — в кабинете.</p>
          </div>
          <a class="btn-ghost" href="cabinet.html">К результатам</a>
        </div>
      </section>

      <section class="settings-section">
        <h2>Сессия</h2>
        <div class="settings-row">
          <div>
            <p class="settings-label">Аккаунт создан</p>
            <p>${esc(created)}</p>
          </div>
          <button class="btn-ghost" type="button" data-logout>Выйти</button>
        </div>
      </section>
    </div>

    <aside class="settings-aside">
      <div class="settings-profile">
        <div class="settings-avatar" aria-hidden="true">${esc(initialFromEmail(user.email))}</div>
        <p class="settings-email">${esc(user.email)}</p>
        <p class="muted">${esc(user.name || "Имя пока не указано")}</p>
      </div>
      <div class="settings-hint">
        <p>В этом разделе можно указать имя, посмотреть почту входа и статус тарифа. Материалы и проекты открываются из кабинета.</p>
      </div>
    </aside>`;

  root.querySelector("[data-save-name]")?.addEventListener("click", saveName);
  root.querySelector("[data-logout]")?.addEventListener("click", logout);
}

async function saveName() {
  const input = root.querySelector("#settings-name");
  const note = root.querySelector("[data-name-note]");
  if (!input) return;
  try {
    const data = await api("/api/me", {
      method: "POST",
      body: JSON.stringify({ name: input.value })
    });
    if (note) {
      note.hidden = false;
      note.textContent = "Имя сохранено.";
    }
    setHeaderAccount(data.user || null);
    const asideName = root.querySelector(".settings-profile .muted");
    if (asideName) asideName.textContent = data.user?.name || "Имя пока не указано";
  } catch (error) {
    if (note) {
      note.hidden = false;
      note.textContent = error.message || "Не удалось сохранить.";
    }
  }
}

async function logout() {
  try {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
  } catch (error) {
    /* ignore and still leave */
  }
  location.href = "login.html";
}

async function boot() {
  try {
    const data = await api("/api/me");
    if (data.quota) saveState({ quota: data.quota });
    render(data);
  } catch (error) {
    root.innerHTML = `<div class="empty">
      <h2>Не удалось загрузить профиль</h2>
      <p>${esc(error.message || "Попробуйте обновить страницу.")}</p>
      <a class="btn" href="login.html">Войти</a>
    </div>`;
  }
}

boot();
