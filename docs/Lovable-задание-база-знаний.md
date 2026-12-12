# Отдельное задание для Lovable · База знаний (админка)

Сайт уже собран. **Не пересобирай проект с нуля.**  
Добавь только раздел ниже. Сохрани текущий Apple-минимализм.

Скопируй блок в Lovable одним сообщением.

---

```text
Update the already built «Неделя» product. Do NOT rebuild the whole site from scratch. Keep the current Apple-minimal design: rounded cards, soft gradient buttons, sans-serif only, calm spacing, bottom-right support widget.

Add ONE new admin feature: Knowledge Base («База знаний») for Элина.

============================================================
1) WHERE IT LIVES
============================================================
Put this ONLY in the ADMIN panel (not in the public site, not in the user cabinet).

Add a new admin navigation item:
«База знаний»

Place it near existing admin sections (users / tasks / results / support).

============================================================
2) PURPOSE (show as short helper text on the page)
============================================================
Russian helper copy under the page title:

«Сюда загружайте методички, книги, выжимки по воронке, правила монтажа и другие наработки. Позже алгоритмы будут использовать эти материалы при советах, сценариях и сборке рилсов.»

============================================================
3) PAGE LAYOUT — ADMIN / БАЗА ЗНАНИЙ
============================================================
Page title: «База знаний»

Top actions:
- soft-gradient button: «Загрузить файл»
- secondary button: «Добавить заметку»

Upload accepts (mock is fine):
- PDF, DOCX, TXT, MD
- optional: images / short video notes later (show as “скоро” if needed)

After upload / note create, show items in a clean list or calm grid (not cluttered cards-for-everything).

Each item row/card shows:
- title
- type badge: Файл / Заметка
- category tag (see below)
- date added
- toggle: «Использовать в ИИ» (on by default for new items)
- actions: Открыть / Переименовать / Удалить

============================================================
4) CATEGORIES / TAGS
============================================================
Allow assigning one or more tags when uploading or editing:

- Воронка контента
- Сценарии и хуки
- Монтаж рилсов
- Говорящая голова
- Инфографика
- Мультик
- Тон и стиль
- Офферы
- Запреты / нельзя
- Книги и длинные материалы
- Другое

Filter chips at the top of the page to filter the list by tag.
Search field: «Поиск по базе…»

============================================================
5) ADD NOTE FLOW
============================================================
«Добавить заметку» opens a simple modal/drawer:
- title
- tag select
- large text area for the knowledge text
- toggle «Использовать в ИИ»
- soft-gradient save button «Сохранить»

============================================================
6) UPLOAD FLOW
============================================================
«Загрузить файл» opens a simple modal/drawer:
- drag & drop / file picker
- title (prefill from filename, editable)
- tag select
- short description (optional)
- toggle «Использовать в ИИ»
- soft-gradient button «Загрузить»

Mock upload is fine if backend is demo-only: after “upload”, item appears in the list with a success toast.

============================================================
7) HOW AI WILL USE IT LATER (UI HINTS ONLY)
============================================================
Do NOT build real RAG/backend yet.
But make the product intention visible:

A) On Admin → База знаний, add a calm info strip:
«Материалы со статусом “Использовать в ИИ” будут подключаться к советам по трендам, генерации идей, сценарию недели и правилам монтажа.»

B) In the create/brief flow (and/or scenario step), add a small non-blocking note for the user OR only for admin preview:
«Сценарий учитывает методику из базы знаний Элины.»
Keep it subtle — one short line, not a big promo block.

C) Optional admin-only badge on generated plan/scenario mock:
«С опорой на базу знаний»

============================================================
8) EMPTY STATE
============================================================
If no files/notes yet, show a calm empty state:
- short text: «Пока пусто. Загрузите первую методичку или добавьте заметку.»
- CTA buttons: «Загрузить файл» / «Добавить заметку»

============================================================
9) DEMO SEED CONTENT (so the page is not empty)
============================================================
Pre-seed 4–6 mock items, for example:
1) «Контент-воронка Недели» — tag Воронка контента
2) «Хуки для рилсов» — tag Сценарии и хуки
3) «Правила монтажа: говорящая голова» — tag Монтаж рилсов + Говорящая голова
4) «Правила монтажа: инфографика» — tag Инфографика
5) «Тон общения бренда» — tag Тон и стиль
6) «Чего не делать в роликах» — tag Запреты / нельзя

All with «Использовать в ИИ» ON.

============================================================
10) ACCESS
============================================================
Only admin role can open / manage База знаний.
Regular users must NOT see upload UI or the full knowledge library.

============================================================
DELIVER
============================================================
1) Admin nav item «База знаний»
2) Knowledge list with search + tag filters
3) Upload file modal (mock OK)
4) Add note modal
5) «Использовать в ИИ» toggle per item
6) Empty state + seeded demo items
7) Subtle product hint that AI will use this knowledge in advice / scenario / reel rules
8) Keep existing design system untouched otherwise
```

---

## Если Lovable начнёт ломать текущий сайт

Отправь следом:

```text
Do not rebuild the whole site. Only add Admin → База знаний as specified. Do not change unrelated pages.
```

## Куда вставлять

В уже готовый проект Lovable — **новым сообщением**, после доработок из `Lovable-задание-доработки.md`.
