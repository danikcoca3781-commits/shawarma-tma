Шаверма — Telegram Mini App

Мини-приложение для заказа шавермы в Telegram: меню, корзина, оформление доставки или самовывоза, отслеживание статуса с уведомлениями от бота и экран оператора (меню + заказы). Роль оператора выдаётся сервером по `ADMIN_IDS` после проверки `initData`.

- Бот: `https://t.me/goryachiy_lavash_bot/app` *(заменить на username продакшн-бота)
- Production: `https://shawarma-tma.vercel.app`

Стек

- Vite + React + TypeScript + React Router
- `telegram-web-app.js` + `@types/telegram-web-app`
- Vercel Functions (`/api`) + `@tma.js/init-data-node`
- Postgres (Neon, `@neondatabase/serverless`)

Переменные окружения

- `BOT_TOKEN` — токен бота (только сервер, на Vercel как Secret)
- `ADMIN_IDS` — Telegram ID операторов через запятую
- `DATABASE_URL` — строка подключения к Neon (для API)
- `DATABASE_URL_UNPOOLED` — прямое подключение к Neon (для миграций)
- `ALLOW_MOCK_AUTH=1` — включает `?mock=` локально 

Локальный запуск

```bash
npm i
npx vercel link
npx vercel env pull .env   # дописать в .env: BOT_TOKEN, ADMIN_IDS, ALLOW_MOCK_AUTH=1
npm run db:migrate && npm run db:seed
npx vercel dev
```

В браузере: `http://localhost:3000/?mock=client` или `?mock=admin` (плюс `&theme=dark`, сброс `?mock=off`).

API

Авторизация через `Authorization: tma <initData>` (локально с `ALLOW_MOCK_AUTH=1` — `mock`).

- `GET /api/me` — текущий пользователь и `isAdmin`
- `GET /api/menu` — меню (`?all=1` со скрытыми позициями — только оператор)
- `GET /api/orders` — свои заказы (`?scope=all&status=` — все заказы для оператора)
- `POST /api/orders` — создание заказа (цены и сумма считаются на сервере)
- `GET /api/orders/:id` — заказ по id (чужой → `404`)
- `PATCH /api/orders/:id` — смена статуса (оператор) или отмена своего `new` (клиент)
- `POST /api/admin/categories`, `PATCH /api/admin/categories/:id` — категории (оператор)
- `POST /api/admin/items`, `PATCH /api/admin/items/:id` — блюда, цены, наличие, скрытие (оператор)

Бонусы

- Виброотклик (`HapticFeedback`) на действиях
- Подтверждение отмены заказа через `showConfirm`
- Отмена нового заказа со стороны клиента
- Оператору приходит сообщение о новом заказе (`sendMessage` всем из `ADMIN_IDS` после `POST /api/orders`)
