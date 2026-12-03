const DIRECTIONS = [
  { id: "beauty", title: "Салон и бьюти", text: "Уход, записи, работы" },
  { id: "food", title: "Еда и места", text: "Блюда, зал, бронь" },
  { id: "service", title: "Услуги рядом", text: "Заявки, район, результат" },
  { id: "expert", title: "Эксперт", text: "Мысли, разборы, приглашения" },
  { id: "custom", title: "Свой вариант", text: "Название ниши напишете сами" }
];

const CHANNELS = [
  { id: "vk", title: "ВК", text: "Стена сообщества" },
  { id: "telegram", title: "Telegram", text: "Канал" },
  { id: "max", title: "MAX", text: "Канал" }
];

const RUBRICS = {
  beauty: ["Работа", "Уход", "Запись", "Отзыв", "Команда", "Вопрос", "Приглашение"],
  food: ["Блюдо", "Кухня", "Сезон", "Отзыв", "Бронь", "Процесс", "Вопрос"],
  service: ["Кейс", "Процесс", "Результат", "Вопрос", "Район", "Отзыв", "Условие"],
  expert: ["Мысль", "Разбор", "Кейс", "Вопрос", "Закулисье", "Ошибка", "Приглашение"],
  custom: ["Польза", "Процесс", "Результат", "Вопрос", "История", "Отзыв", "Приглашение"]
};

const TIMES = ["10:00", "12:30", "18:00", "11:00", "19:00", "12:00", "17:00"];
const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

const app = document.querySelector("#app");

function blankState() {
  return {
    step: 0,
    direction: "",
    customDirection: "",
    channels: [],
    facts: { name: "", city: "", service: "", client: "", voice: "" },
    photos: [],
    posts: [],
    profileKey: "",
    connected: { vk: false, telegram: false, max: false },
    trial: false
  };
}

function state() {
  return { ...blankState(), ...loadState(), facts: { ...blankState().facts, ...(loadState().facts || {}) } };
}

function directionTitle(current) {
  if (current.direction === "custom" && current.customDirection.trim()) return current.customDirection.trim();
  const found = DIRECTIONS.find((item) => item.id === current.direction);
  return found ? found.title : "компания";
}

function profileKey(current) {
  return JSON.stringify({
    direction: current.direction,
    customDirection: current.customDirection,
    channels: current.channels,
    facts: current.facts
  });
}

function sentence(current, rubric) {
  const facts = current.facts;
  const name = facts.name.trim() || "Компания";
  const city = facts.city.trim() || "город не указан";
  const service = facts.service.trim() || "главная услуга";
  const client = facts.client.trim() || "ваши клиенты";
  const voice = facts.voice.trim() || "спокойно и по делу";
  const lines = {
    Работа: `${name}, ${city}. Сегодня показываем работу, а не общее обещание. Услуга: ${service}. Это для тех, кто ${client}.`,
    Уход: `Один понятный совет, без длинного ритуала. Если вы ${client}, вот что важно знать об услуге «${service}». Пишем ${voice}.`,
    Запись: `${name} принимает записи. Город: ${city}. Мест немного, поэтому говорим прямо об услуге «${service}». Тон: ${voice}.`,
    Блюдо: `${name}, ${city}. Одно блюдо, крупно и без лишних слов. Услуга: ${service}. Для тех, кто ${client}.`,
    Кухня: `Коротко с кухни. Как собирается «${service}». Говорим ${voice}.`,
    Сезон: `Что сейчас уместно. Город: ${city}. «${service}» без сезонной суеты. Для тех, кто ${client}.`,
    Бронь: `Стол в «${name}» можно занять заранее. Город: ${city}. Пишем ${voice}.`,
    Кейс: `${name}, ${city}. Был запрос, есть результат. Услуга: ${service}. Клиент: ${client}.`,
    Процесс: `Как проходит работа, по шагам. Услуга: ${service}. Без внутреннего жаргона. Тон: ${voice}.`,
    Результат: `Что меняется после услуги «${service}». Город: ${city}. Это написано для тех, кто ${client}.`,
    Район: `${name} работает рядом. Город: ${city}. Услуга «${service}» для тех, кому важно не ехать через весь город.`,
    Условие: `Срок, состав и что входит в «${service}». Говорим ${voice}, без мелкой сноски вместо сути.`,
    Мысль: `Одна мысль на неделю. Тема: ${service}. Для тех, кто ${client}. Формулируем ${voice}.`,
    Разбор: `Разбираем одну ситуацию тех, кто ${client}. Тема: ${service}.`,
    Закулисье: `Как готовится материал. ${name}, ${city}. Коротко и ${voice}.`,
    Ошибка: `Ошибка, которую лучше не повторять в теме «${service}». Пишем для тех, кто ${client}.`,
    Приглашение: `Если вам близко то, как работает ${name}, можно прийти. Услуга: ${service}. Город: ${city}.`,
    Польза: `${name}: одна полезная вещь про «${service}». Город: ${city}. Для тех, кто ${client}.`,
    История: `Короткая история, а не лозунг. Тема: ${service}. Тон: ${voice}.`,
    Отзыв: `Слова клиента своими словами, без крика «нам доверяют». Услуга: ${service}. Город: ${city}.`,
    Команда: `Кто делает «${service}» в ${name}. Один человек, одно дело. Город: ${city}.`,
    Вопрос: `Вопрос, который задают об услуге «${service}». Ответ короткий, ${voice}.`
  };
  return lines[rubric] || `${name}. ${rubric}: ${service}. ${city}. ${voice}.`;
}

function buildPosts(current) {
  const rubrics = RUBRICS[current.direction] || RUBRICS.custom;
  return rubrics.map((rubric, index) => ({
    day: DAYS[index],
    time: TIMES[index],
    rubric,
    text: index < 3 ? sentence(current, rubric) : "",
    approved: false
  }));
}

function ensurePosts(current) {
  const key = profileKey(current);
  if (current.generated && current.posts.length && current.profileKey === key) return current;
  if (!current.posts.length || current.profileKey !== key) {
    current.posts = buildPosts(current);
    current.profileKey = key;
    current.generated = false;
  }
  return current;
}

function render() {
  const current = state();
  const step = Math.min(current.step || 0, 6);
  const screens = [screenDirection, screenChannels, screenFacts, screenPhotos, screenResult, screenConnect, screenAfter];
  app.innerHTML = screens[step](current);
}

function progress(step) {
  if (step > 4) return "";
  const number = step + 1;
  return `<div class="progress"><p>Шаг ${number} из 5</p><div class="bar"><i style="width:${number * 20}%"></i></div></div>`;
}

function screenDirection(current) {
  const choices = DIRECTIONS.map((item) => `
    <button class="choice ${current.direction === item.id ? "is-on" : ""}" type="button" data-direction="${item.id}">
      <strong>${esc(item.title)}</strong><br><small>${esc(item.text)}</small>
    </button>`).join("");
  const custom = current.direction === "custom"
    ? `<label class="field"><span>Ваше направление</span><input id="custom-direction" type="text" value="${esc(current.customDirection)}" placeholder="Например, цветочная мастерская"></label>`
    : "";
  return `${progress(0)}
    <h2>Чем занимаетесь</h2>
    <p class="muted">Один выбор. От него зависят темы постов. Маршрут дальше тот же.</p>
    <div class="choice-list">${choices}</div>
    ${custom}
    ${nav(false, "Дальше", "next-direction")}`;
}

function screenChannels(current) {
  const choices = CHANNELS.map((item) => `
    <button class="check ${current.channels.includes(item.id) ? "is-on" : ""}" type="button" data-channel="${item.id}">
      <strong>${esc(item.title)}</strong><br><small>${esc(item.text)}</small>
    </button>`).join("");
  return `${progress(1)}
    <h2>Куда публикуем</h2>
    <p class="muted">Можно выбрать несколько.</p>
    <div class="check-list">${choices}</div>
    ${nav(true, "Дальше", "next-channels")}`;
}

function screenFacts(current) {
  const facts = current.facts;
  const field = (key, label, value) => `
    <label class="field"><span>${label}</span><input data-fact="${key}" type="text" value="${esc(value)}"></label>`;
  return `${progress(2)}
    <h2>Пять фактов о компании</h2>
    <div class="stack">
      ${field("name", "Название", facts.name)}
      ${field("city", "Город", facts.city)}
      ${field("service", "Главная услуга", facts.service)}
      ${field("client", "Кто клиент", facts.client)}
      ${field("voice", "Как вы говорите с людьми", facts.voice)}
    </div>
    ${nav(true, "Дальше", "next-facts")}`;
}

function screenPhotos(current) {
  const photos = current.photos.map((photo) => `<img src="${photo.url}" alt="${esc(photo.name)}">`).join("");
  return `${progress(3)}
    <h2>Ваши фото</h2>
    <p class="muted">От трёх до десяти снимков: работы, зал, блюда, человек. Из них соберутся картинки к постам.</p>
    <label class="btn-ghost">Выбрать фото
      <input id="photos" type="file" accept="image/*" multiple hidden>
    </label>
    <div class="photo-grid">${photos}</div>
    <p class="notice" id="photo-note" hidden></p>
    ${nav(true, "Собрать неделю", "next-photos")}`;
}

function screenResult(current) {
  const ready = ensurePosts(current);
  saveState({ posts: ready.posts, profileKey: ready.profileKey, step: 4, generated: !!ready.generated });
  const where = ready.channels.map(channelLabel).join(", ") || "площадки выберете на шаге 2";
  const source = ready.generated
    ? `Тексты написаны через API OpenAI. Ключ остался на сервере.${ready.imageNote ? " " + ready.imageNote : ""}`
    : "Это заготовка из анкеты. Кнопка «Собрать неделю» запрашивает API, когда запущен сервер.";
  const plan = ready.posts.map((post, index) => `
    <div><span>${esc(post.day)} · ${esc(post.time)} · ${esc(post.rubric)}</span><span>${esc(where)}</span></div>`).join("");
  const posts = ready.posts.slice(0, 3).map((post, index) => {
    const photo = ready.photos[index];
    const picture = post.image || (photo && photo.url);
    const image = picture ? `<img src="${picture}" alt="">` : `<p class="muted">Картинка появится из вашего фото.</p>`;
    return `<article class="post">${image}<p class="tag">${esc(post.day)} · ${esc(post.rubric)}</p><h3>${esc(ready.facts.name || directionTitle(ready))}</h3><p>${esc(post.text)}</p></article>`;
  }).join("");
  return `${progress(4)}
    <p class="kicker">Результат до оплаты</p>
    <h2>Неделя готова</h2>
    <p class="notice">${esc(source)}</p>
    <p class="lead">${esc(ready.facts.name || directionTitle(ready))}. План на 7 дней и три поста, которые можно прочитать до оплаты.</p>
    <div class="plan">${plan}</div>
    <div class="stack">${posts}</div>
    ${nav(true, "Подключить площадки", "next-result")}`;
}

function screenConnect(current) {
  const rows = CHANNELS.filter((item) => current.channels.includes(item.id)).map((item) => {
    const on = current.connected[item.id];
    return `<div class="platform"><div><strong>${esc(item.title)}</strong><br><small>${on ? "Подключено в этом черновике" : "Пока не подключено"}</small></div><button class="btn-ghost" type="button" data-connect="${item.id}">${on ? "Отключить" : "Подключить"}</button></div>`;
  }).join("");
  const empty = current.channels.length ? rows : `<p class="muted">Сначала выберите площадки.</p>`;
  return `<h2>Подключить площадки</h2>
    <p class="muted">В боевой версии здесь бот Telegram и MAX и доступ администратора сообщества ВК. Пока площадка не подключена, пост ждёт в кабинете.</p>
    ${empty}
    ${nav(true, "К тарифу", "next-connect")}`;
}

function screenAfter() {
  return `<h2>Дальше тариф</h2>
    <p class="lead">Пробный период, затем месяц. Публикация после кнопки «Одобрить».</p>
    <div class="btn-row"><a class="btn" href="tarif.html">Открыть тариф</a><a class="btn-ghost" href="cabinet.html">В кабинет</a></div>`;
}

function nav(back, label, action) {
  const backButton = back ? `<button class="btn-ghost" type="button" data-back>Назад</button>` : "";
  return `<div class="btn-row">${backButton}<button class="btn" type="button" data-action="${action}">${label}</button></div><p class="notice" id="form-note" hidden></p>`;
}

function note(text) {
  const box = document.querySelector("#form-note") || document.querySelector("#photo-note");
  if (!box) return;
  box.hidden = false;
  box.textContent = text;
}

function readFacts() {
  const facts = { ...state().facts };
  document.querySelectorAll("[data-fact]").forEach((input) => {
    facts[input.dataset.fact] = input.value.trim();
  });
  return facts;
}

app.addEventListener("click", async (event) => {
  const current = state();
  const direction = event.target.closest("[data-direction]");
  if (direction) {
    saveState({ direction: direction.dataset.direction });
    render();
    return;
  }
  const channel = event.target.closest("[data-channel]");
  if (channel) {
    const id = channel.dataset.channel;
    const channels = current.channels.includes(id)
      ? current.channels.filter((item) => item !== id)
      : current.channels.concat(id);
    saveState({ channels });
    render();
    return;
  }
  const connect = event.target.closest("[data-connect]");
  if (connect) {
    const id = connect.dataset.connect;
    saveState({ connected: { ...current.connected, [id]: !current.connected[id] } });
    render();
    return;
  }
  if (event.target.closest("[data-back]")) {
    saveState({ step: Math.max(0, (current.step || 0) - 1), facts: document.querySelector("[data-fact]") ? readFacts() : current.facts });
    render();
    return;
  }
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const name = action.dataset.action;
  if (name === "next-direction") {
    const customDirection = document.querySelector("#custom-direction");
    if (!current.direction) return note("Выберите направление.");
    if (current.direction === "custom" && customDirection && !customDirection.value.trim()) return note("Напишите своё направление.");
    saveState({ step: 1, customDirection: customDirection ? customDirection.value.trim() : current.customDirection });
  }
  if (name === "next-channels") {
    if (!current.channels.length) return note("Выберите хотя бы одну площадку.");
    saveState({ step: 2 });
  }
  if (name === "next-facts") {
    const facts = readFacts();
    if (!facts.name || !facts.service) return note("Нужны название и главная услуга.");
    saveState({ step: 3, facts });
  }
  if (name === "next-photos") {
    if (current.photos.length > 10) return note("Оставьте не больше десяти фото.");
    action.disabled = true;
    note("Сервер отправляет анкету в API OpenAI…");
    try {
      const response = await fetch("/api/week", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direction: directionTitle(current),
          channels: current.channels,
          facts: current.facts,
          rubrics: (RUBRICS[current.direction] || RUBRICS.custom).slice(0, 3)
        })
      });
      const data = await response.json();
      if (!response.ok) {
        action.disabled = false;
        return note(data.message || "API не ответило.");
      }
      const posts = buildPosts(current);
      data.posts.forEach((item, index) => {
        if (posts[index] && item.text) posts[index].text = item.text;
      });
      if (data.image) posts[0].image = data.image;
      const next = { step: 4, posts, profileKey: profileKey(current), generated: true, imageNote: data.imageNote || "" };
      try {
        saveState(next);
      } catch (error) {
        posts[0].image = "";
        saveState({ ...next, posts, imageNote: "Тексты сохранились. Картинка слишком большая для браузера и в черновик не вошла." });
      }
    } catch (error) {
      action.disabled = false;
      return note("Сервер не запущен. В папке сайта выполните node pay-server.js и откройте http://127.0.0.1:8756/scenario.html");
    }
  }
  if (name === "next-result") saveState({ step: 5 });
  if (name === "next-connect") saveState({ step: 6 });
  render();
});

app.addEventListener("change", async (event) => {
  if (event.target.id !== "photos") return;
  const files = [...event.target.files].slice(0, 10);
  const photos = [];
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    photos.push(await readPhoto(file));
  }
  try {
    saveState({ photos });
  } catch (error) {
    note("Фото слишком тяжёлые. Выберите снимки поменьше.");
    return;
  }
  render();
});

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 900 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ name: file.name, url: canvas.toDataURL("image/jpeg", 0.72) });
    };
    image.onerror = () => reject(new Error("photo"));
    image.src = url;
  });
}

render();
