# Промпт для Lovable · сервис «Неделя»

Скопируй блок ниже целиком в Lovable.

---

```text
Design a complete multi-page product UI for a Russian content-marketing web service called «Неделя» (Nedelya).

This is a real working product concept. Build a polished interface that we can later port into an existing Node.js app. Focus on visual design, layout, typography, empty/filled states, and clear interaction hierarchy. Use Russian UI copy throughout.

CRITICAL AUDIENCE NOTE:
The audience is SMM specialists, content marketers, and designers of content. They are extremely sensitive to visual quality. The UI must feel like Apple product design: minimal, calm, precise, expensive in its simplicity — never busy, never “template”, never decorative for decoration’s sake.

============================================================
PRODUCT SUMMARY
============================================================
«Неделя» helps a business owner create a week of ready-to-publish content with a content marketer’s method (author: Элина Читлова, 15 years experience).

The user:
1) answers a short brief about the business,
2) agrees on a content strategy / weekly plan,
3) gets finished materials: texts + images + reels,
4) edits and re-generates materials in a personal cabinet,
5) downloads files.

Brand name «Неделя» must feel hero-level on the landing page — not just a small logo in the nav.

Tone of voice:
- calm, confident, expert but friendly
- no hype, no startup jargon spam
- clear Russian, short sentences

============================================================
HARD DESIGN RULES (VERY IMPORTANT)
============================================================

DESIGN LANGUAGE = APPLE MINIMALISM + IMMERSIVE INTERACTION
- Minimal, extremely simple, highly aesthetic
- Clean whitespace, perfect alignment, soft hierarchy
- Rounded cards and rounded corners everywhere (inputs, buttons, material cards, previews, modals)
- Smooth, modern sans-serif typography ONLY
- NO serif fonts, NO display/decorative fonts, NO “scary” experimental typefaces
- Think Apple Marketing / Apple Settings / iOS clarity: quiet surfaces, refined spacing, restrained color
- Few elements on screen; every element must earn its place
- Soft shadows or no shadows; no noisy textures; no visual clutter
- IMMERSIVE, RESPONSIVE TO THE USER:
  - UI should feel alive and attentive, not static brochure
  - hover / press / focus states on cards, buttons, chips, nav items
  - soft micro-interactions: gentle lift, soft scale, opacity shifts, smooth transitions
  - progress feedback that reacts while generating/rendering
  - selected states clearly visible (palette, format, steps)
  - scroll and section transitions feel smooth and intentional
  - still Apple-calm: immersive ≠ noisy; no bouncing spam, no carnival motion
  - motion only purposeful and refined

DO NOT include:
- hanging / swinging polaroid cards on strings
- carousel of floating photo cards in the hero
- a row of large “format explanation cards” under the hero headline (the old 3 big cards: post / carousel / reel with long text)
- serif headlines or mixed font personalities
- skeuomorphism, stickers, neon, glassmorphism overload, heavy gradients

INSTEAD, on the homepage, mark content types lightly and elegantly:
- use a compact static chip/tag row OR a quiet static format strip
- three items only:
  1) Пост (static image + text)
  2) Пост-карусель (multi-slide static images)
  3) Рилс (vertical video)
- each item can have a small static thumbnail/mock (phone or rounded square frame), but NO motion of hanging cards, NO swinging, NO toy-like animation
- keep this secondary to the brand + headline + CTA
- all chips/cards/previews must have smooth rounded corners

Also avoid:
- purple-on-white / purple-indigo AI cliché theme
- cream + terracotta newspaper look
- dense broadsheet layouts
- emoji decoration
- too many glow effects and random pill clusters
- dashboard-looking first viewport
- loud colors and competing accents

Prefer:
- one strong, calm composition in the first viewport
- Apple-like sans typography (SF Pro / system-ui / similar geometric humanist sans)
- soft neutral background with very subtle depth (light mist, soft wash) — not flat dead gray, not busy art
- brand first, then one headline, one short support line, one CTA group
- content-type tags/strip as a restrained secondary signal
- rounded material cards in cabinet with generous padding
- mobile-first, then desktop

============================================================
PAGES TO DESIGN
============================================================

1) HOME / LANDING (index)
Header:
- brand «Неделя»
- «Войти»

Hero (first viewport):
- brand «Неделя» as a major signal
- kicker: «Сервис контент-маркетолога»
- headline: «Давайте вместе создадим контент на эту неделю!»
- short lead: service created by a content marketer with 15 years experience; even beginners can follow the steps
- primary CTA: «Создать три бесплатных материала»
- secondary CTA: «Посмотреть тарифы»
- content-type markers nearby (tags or quiet static strip): Пост · Пост-карусель · Рилс
  (static mock visuals allowed; no swinging cards; no big explanatory card grid under the title)

Optional lower sections after the first viewport (tasteful, not cluttered):
- short “how it works” in 3 steps: Бриф → План → Готовые материалы
- soft trust line about methodology (facts from the brief, no fake reviews)
- footer with links: О сервисе / Тарифы / Оферта / Конфиденциальность

2) LOGIN / AUTH
- email login / magic-link style or code confirmation
- clean, calm form
- return to home, link to start free materials

3) ONBOARDING / SCENARIO FLOW (create materials)
Multi-step wizard with clear progress:
Step A — About the business
- fields: company name, niche, audience, offer, tone of voice (Дружелюбный / Экспертный / Партнёрский / Энергичный / Спокойный / Свой)
Step B — Strategy / weekly plan agreement
- proposed topics for the week
- format per item: Пост / Карусель / Рилс
- for reel items: choose reel type
  - Инфографика
  - Говорящая голова
  - (later/disabled) Реалистичное видео, Мультик
Step C — Generation in progress
- progress states, not a spinner-only dead end
Step D — Results preview
- list of finished materials with status badges

4) PERSONAL CABINET (most important product screen)
Top nav inside cabinet:
- Результаты
- Компания
- Проекты
- Оплата
- Профиль

A) Результаты (week materials)
For each material card show:
- topic title
- format badge: Пост / Карусель / Рилс
- preview (image, carousel slides, or vertical reel thumbnail)
- text / caption editable area
- download button
- for images: replace/upload own photo, regenerate
- for carousel: edit all slides
- for reel:
  - reel type (Инфографика / Говорящая голова)
  - notes field for remake instructions (example placeholder: «крупные субтитры; без графики; спокойнее»)
  - color palette picker: Авто / Кобальт / Тёплый / Монохром / Своя
  - buttons: «Собрать рилс», «Собрать снова» / remake after edits
  - progress while rendering («Идёт монтаж…»)
  - preview + download MP4 when ready

Empty state:
- explain that user should first complete onboarding
- CTA «Создать материалы»

B) Компания
- saved brief summary
- edit company facts used for generation

C) Проекты
- list of projects / weeks
- active project highlight

D) Оплата
- current plan status
- link to tariffs
- purchase history placeholder

E) Профиль / Settings
- email, notifications, logout
- support contacts: Telegram / MAX

5) TARIFFS
Three plans (match product reality):
- Free: 0 ₽ — three materials (2 posts + 1 carousel), one-time per account
- Week: 500 ₽ — seven materials (3 posts, 2 carousels, 2 reels), files available 72 hours
- Month: 1500 ₽ — coming soon / disabled
CTAs: try free / buy week package / weekly renewal option

6) ABOUT / AUTHOR
- Элина Читлова
- short methodology explanation
- contacts

7) ADMIN PANEL (for Элина / operator — REQUIRED)
Separate calm admin area (not mixed into user cabinet). Same Apple-minimal visual language, denser information, still readable.

Admin access:
- protected entry (admin login / role gate)
- clear label that this is админка, not user cabinet

Admin navigation:
- Обзор (dashboard)
- Пользователи
- Задачи / очередь
- Результаты / материалы
- Платежи
- Поддержка / обращения
- Настройки

A) Обзор
- KPI cards (rounded): users today, active generations, failed jobs, payments
- recent activity feed
- quick links to stuck tasks

B) Пользователи
- searchable/filterable table or card list
- columns/fields: email, name/company, plan (free/week), registered date, last activity, materials count, status
- open user detail: brief summary, projects, materials, payments, notes

C) Задачи / очередь
- list of generation and video jobs
- statuses: в очереди / выполняется / готово / ошибка / отменено
- type: пост / карусель / рилс (инфографика / говорящая голова)
- progress %, stage text (e.g. «Распознаём речь», «HyperFrames + Remotion»)
- timestamps, retry action, open related user/result

D) Результаты / материалы
- gallery/list of finished outputs
- preview thumbnails, format badges, download availability, expiry (72h), linked user
- filter by format / date / status

E) Платежи
- purchases, renewals, amount, status, linked user
- free trial usage marker

F) Поддержка
- inbox of questions from the bottom-right widget / chat
- user + message + status (новое / в работе / закрыто)

G) Настройки
- feature flags placeholders, tariff visibility (month = soon), storage notes
- no real secrets shown in UI mock

Admin must feel trustworthy and operational: scan users → inspect task → open result in a few clicks.

============================================================
KEY UI COMPONENTS TO DESIGN CLEARLY
============================================================
- primary / secondary / ghost buttons
- material cards (post, carousel, reel)
- format badges / tags
- reel palette swatches
- upload zone for talking-head video clips
- render progress block
- editable caption/text fields
- support / contact floating widget (bottom-right) — see rules below
- mobile navigation
- admin tables/lists, filters, status pills, detail drawers/pages
- immersive interactive states (hover/focus/selected/progress)

============================================================
BUTTONS (VERY IMPORTANT)
============================================================
There will be MANY buttons across the product (CTAs, cabinet actions, remake, download, tariff buys, wizard next steps).
All primary/action buttons must share one refined system:
- soft gentle gradient / soft “перелив” (subtle luminous shift), never harsh neon
- smooth rounded corners
- calm Apple-like shape, but with a soft premium shimmer/gradient fill
- hover/pressed states stay soft and elegant
- secondary/ghost buttons stay quieter, but still belong to the same family
- do not make flat boring rectangles; do not make loud rainbow gradients
- the gradient should feel expensive and light, like polished glass/soft light — not candy

============================================================
SUPPORT / CONTACT WIDGET (BOTTOM-RIGHT)
============================================================
There is a floating helper block in the bottom-right corner so the user can contact Элина / ask about content.
Requirements:
- MUST be noticeable and catch the eye (clear presence, soft accent, readable label)
- MUST NOT block or fight the main interface
- do not cover primary CTAs, forms, download buttons, or material previews
- keep a safe margin from edges; on mobile, compact but still visible
- can expand on click/tap into a small panel with Telegram / MAX / short message
- default collapsed teaser copy idea: «Есть вопрос по контенту? Напишите Элине» or «Спросите iBot»
- visually: rounded, soft shadow, soft gradient accent possible, but restrained
- eye-catching ≠ annoying: no giant popup, no constant bounce spam

============================================================
REEL PRODUCT DETAILS (for realistic cabinet UI)
============================================================
Talking-head reel workflow in UI terms:
- user uploads one or more short clips
- chooses palette and optional edit notes
- presses «Собрать рилс» / remake
- system returns vertical MP4 1080×1920 with captions, optional graphics, optional B-roll
- user can change palette and rebuild

Infographic reel:
- motion cards / numbers / schemes from topic text
- preview + download

Do not invent fake backend screens. Show polished front-end states only.

============================================================
VISUAL DIRECTION
============================================================
Apple aesthetic for content professionals:
- minimalist, calm, premium simplicity
- neutral palette with one quiet accent
- rounded cards, rounded buttons, rounded image frames
- sans-serif only; no serifs anywhere
- strong brand presence without loud decoration
- lots of breathing room; generous padding
- craft is in spacing, type weight, and corner radius — not ornaments
- static mockups of post / carousel / reel should look like real Instagram/content previews, not clipart
- if SMM designers open the site, they should think: “clean, modern, tasteful” — never “cheap template”

============================================================
DELIVERABLES INSIDE LOVABLE
============================================================
Create linked screens for:
1. Landing
2. Login
3. Onboarding wizard (brief → plan → generating → results)
4. Cabinet: results with post/carousel/reel examples
5. Cabinet: reel assembly / remake panel with palette
6. Tariffs
7. Profile/settings
8. Admin overview/dashboard
9. Admin users list + user detail
10. Admin tasks/queue + material results
11. Admin payments + support inbox

Use realistic Russian microcopy.
Make desktop and mobile versions feel intentional.
Show immersive interactive feel in prototypes (hover, selected, progress), while staying Apple-minimal.
Remember again:
- Apple minimalism: rounded cards, sans-serif only, lots of whitespace
- Immersive responsive UI: soft micro-interactions, clear hover/focus/progress
- Buttons: soft gentle gradient / soft перелив on action buttons
- Bottom-right support widget: noticeable, but never blocking the UI
- Include both USER CABINET and ADMIN PANEL (users, tasks, results, payments, support)
- NO swinging polaroid gallery
- NO large format-card grid under the hero
- Content types = elegant tags or quiet static strip only
- Design must impress SMM professionals
```

---

## Как пользоваться

1. Вставь промпт в Lovable одним сообщением.
2. Если дизайн уедет в «карточки-карусель» — ответом закрепи:  
   `Remove any hanging/swinging cards and any large format card grid under the hero. Keep only quiet tags/static strip: Пост · Пост-карусель · Рилс.`
3. Если шрифты или стиль «шумные» — закрепи:  
   `Make the whole UI more Apple-like: minimal, rounded cards, sans-serif only, no serifs, more whitespace, quieter and more premium.`
4. Если кнопки слишком плоские — закрепи:  
   `Make all primary buttons use a soft elegant gradient / soft luminous перелив. Keep them rounded, calm, premium — not neon, not flat.`
5. Если виджет поддержки теряется или мешает — закрепи:  
   `Bottom-right support widget must be eye-catching but never cover main CTAs/forms/previews. Compact, rounded, noticeable.`
6. Отдельно попроси экраны кабинета с рилсом и палитрой, если в первой сборке их мало.
