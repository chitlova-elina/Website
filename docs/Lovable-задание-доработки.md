# Отдельное задание для Lovable · доработки «Недели»

Сайт уже собран. **Не пересобирай проект с нуля.**  
Внеси только изменения ниже, сохрани текущий Apple-минимализм: скругления, мягкий градиент на кнопках, sans-serif, виджет «Вопрос Элине».

Скопируй блок в Lovable одним сообщением.

---

```text
Update the already built «Неделя» product. Do NOT rebuild the whole site from scratch. Keep the current Apple-minimal design: rounded cards, soft gradient buttons, sans-serif only, calm spacing, bottom-right support widget.

Apply ALL changes below.

============================================================
1) BRIEF STEP «Расскажите о бизнесе» — AI TREND ADVICE
============================================================
On the create/onboarding step «Расскажите о бизнесе» add an optional block:

Title / toggle:
«Нужен совет от ИИ на основе популярных трендов для Вашей ниши?»

UI:
- niche field (can reuse niche from the form if already filled)
- soft-gradient button: «Получить совет»
- soft loading state
- results: about 30 post ideas
- each idea card has a visible badge: «Популярно прямо сейчас»
- ideas should feel specific to the niche, not generic
- user can select ideas / send selected ideas into the scenario/plan step

This block is optional: user may skip it and continue the normal brief.

============================================================
2) HOME — «Посмотреть тренды по моей нише»
============================================================
On the landing page add a clear secondary CTA / button:
«Посмотреть тренды по моей нише»

Opens a SEPARATE page (e.g. /trends) with:
- niche input + button «Показать тренды»
- analysis for TikTok and VK Клипы
- for each trend/clip card show:
  - platform badge (TikTok / VK Клипы)
  - title/topic
  - link to the clip
  - view count
  - short note why it is relevant
- ability to return to the user’s previous section / create flow / cabinet
  (clear back button: «Вернуться»)

IMPORTANT CONNECTION between (1) and (2):
- trends page and AI advice on the brief must feel linked
- if user viewed trends for a niche, that niche and selected trends can be carried into «Расскажите о бизнесе»
- from trend cards: actions like «Использовать в сценарии» / «Получить идеи по тренду»
- selected trend context should help prepare the weekly scenario/plan

Quiet disclaimer on trends page:
«Ориентир по нише. Не гарантия охватов.»

============================================================
3) ABOUT PAGE — AUTHOR PHOTO
============================================================
On «Обо мне» / about page:
- add a place for Элина’s photo (rounded elegant frame)
- use a clear photo placeholder now (named like «Фото Элины») so the real image can be replaced later
- keep layout premium and calm; photo should not overpower the text

============================================================
4) AUTH — EMAIL + GOOGLE + VK
============================================================
On login/registration:
- keep email + code flow
- ALSO add auth buttons:
  - «Войти через Google»
  - «Войти через VK»
- same visual family: rounded, soft, premium
- show both registration and login states consistently

============================================================
5) REELS — TAB ORDER + DEMO PREVIEWS
============================================================
On the reel assembly screen, tabs must be in this order:
1) Говорящая голова  (FIRST)
2) Инфографика
3) Мультик

Launch with these three tabs.
On EACH tab show a ready DEMO example of a finished reel:
- vertical preview area 9:16
- label like «Пример готового рилса»
- placeholder media slot for each type:
  - demo-talking-head
  - demo-infographic
  - demo-cartoon
The real demo videos will be uploaded later by the author. Design the slots now so replacing files is easy.
Keep existing controls (notes, palette, assemble/remake) under/near the active tab.

============================================================
6) NEW USER EMAIL NOTIFY
============================================================
When a new user registers, show/configure product behavior:
- send notification email to: chitlova@yandex.ru
- mock this clearly in UI/admin notes if backend is demo-only
- include at least: email/name of new user + timestamp

============================================================
7) CONTACTS FOR MESSAGES (MAX + TELEGRAM)
============================================================
Pre-configure contacts everywhere support/contact is shown
(support widget, profile, about, auth help if relevant):

Telegram: @chitlovaelina
MAX: https://max.ru/u/f9LHodD0cOKqWqTBCgWlJ_DnoEqW667v7NBI-p6Mo6SO2AsvT-iX1xddARg
Suggested MAX button/label text:
«Я пользуюсь мессенджером MAX. Присоединяйся!»

Support widget «Вопрос Элине» should open options to write in Telegram and MAX using these contacts.
Do not invent other social links.

============================================================
CONSTRAINTS
============================================================
- Do not rebuild the whole product
- Keep current visual system
- Russian UI copy
- Soft gradient primary buttons
- Rounded cards
- No serif fonts, no neon, no hanging polaroids
- Deliver:
  1) updated brief step with AI trend advice → 30 ideas
  2) landing CTA + /trends page (TikTok + VK Clips, links, views)
  3) linked flow trends ↔ scenario
  4) about photo placeholder
  5) Google + VK auth buttons
  6) reel tabs order + 3 demo slots
  7) new-user email notify to chitlova@yandex.ru
  8) Telegram + MAX contacts wired in support
```

---

## Если Lovable начнёт ломать текущий сайт

Отправь следом:

```text
Do not rebuild the whole site. Only apply the listed updates to the existing pages and design system.
```

## Куда вставлять

В уже готовый проект Lovable — **новым сообщением**, не вместо старого большого промпта.
