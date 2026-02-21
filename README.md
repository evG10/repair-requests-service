# Веб-сервис "Заявки в ремонтную службу"

Веб-приложение для приёма и обработки заявок в ремонтную службу. Разработано в рамках тестового задания для компании "База Бизнеса".

## 🚀 Быстрый старт

### Вариант A: Без Docker (рекомендуется для Windows)

```bash
# Установка зависимостей
npm install

# Инициализация БД и добавление тестовых данных
npm run seed

# Запуск сервера
npm start

# Или для разработки с авто-перезагрузкой
npm run dev
```

Приложение доступно по адресу: **http://localhost:3000**

### Вариант B: Docker Compose

```bash
docker compose up
```

## 👤 Тестовые пользователи

| Роль | Логин | Пароль | Описание |
|------|-------|--------|----------|
| Диспетчер | `dispatcher` | `dispatcher123` | Управление всеми заявками |
| Мастер 1 | `master1` | `master123` | Алексей |
| Мастер 2 | `master2` | `master123` | Дмитрий |

## 📋 Функционал

### Роли
- **Диспетчер** — создание заявок, назначение мастеров, отмена заявок, просмотр всех заявок
- **Мастер** — просмотр своих заявок, взятие в работу, завершение

### Статусы заявок
- `new` — новая заявка
- `assigned` — назначена мастеру
- `in_progress` — в работе
- `done` — завершена
- `canceled` — отменена

### Поля заявки
- `clientName` — имя клиента (обязательно)
- `phone` — телефон (обязательно)
- `address` — адрес (обязательно)
- `problemText` — описание проблемы (обязательно)
- `status` — статус
- `assignedTo` — назначенный мастер
- `createdAt`, `updatedAt` — даты создания/обновления

## 🌐 Страницы

1. **Главная** (`/`) — страница входа
2. **Панель диспетчера** (`/dispatcher`) — управление заявками
3. **Панель мастера** (`/master`) — работа с назначенными заявками

## 🧪 Запуск тестов

```bash
# Запустить все автотесты
npm test
```

### Проверка защиты от гонок (Race Condition)

#### Через npm скрипт:
```bash
node tests/test-race-condition.js
```

#### Через shell-скрипт (Linux/Mac):
```bash
./race_test.sh
```

#### Через PowerShell (Windows):
```powershell
.\race_test.ps1
```

#### Вручную через curl:

1. Запустите сервер: `npm start`
2. Откройте два терминала
3. В каждом выполните запрос на взятие заявки (одновременно):

```bash
# Терминал 1
curl -X PUT http://localhost:3000/api/requests/1/take \
  -H "Content-Type: application/json" \
  -H "X-Session-Id: YOUR_SESSION_ID"

# Терминал 2 (одновременно)
curl -X PUT http://localhost:3000/api/requests/1/take \
  -H "Content-Type: application/json" \
  -H "X-Session-Id: YOUR_SESSION_ID"
```

**Ожидаемый результат:** Один запрос вернёт `200 OK`, второй — `409 Conflict`

## 📁 Структура проекта

```
job/
├── src/
│   ├── db/
│   │   ├── database.js      # Подключение к SQLite
│   │   └── migrations.js    # Миграции БД
│   ├── services/
│   │   ├── authService.js   # Аутентификация
│   │   └── requestService.js # Логика заявок
│   ├── routes/
│   │   ├── authRoutes.js    # API авторизации
│   │   └── requestRoutes.js # API заявок
│   ├── middleware/
│   │   └── auth.js          # Middleware авторизации
│   └── index.js             # Точка входа
├── public/
│   ├── index.html           # Страница входа
│   ├── dispatcher.html      # Панель диспетчера
│   ├── master.html          # Панель мастера
│   └── styles.css           # Стили
├── seeds/
│   └── seed.js              # Сиды (тестовые данные)
├── tests/
│   ├── run-tests.js         # Тестовый раннер
│   ├── test-requests.js     # CRUD тесты
│   └── test-race-condition.js # Тесты гонок
├── database.sqlite          # Файл БД (создаётся автоматически)
├── package.json
├── README.md
├── DECISIONS.md             # Ключевые решения
└── PROMPTS.md               # История запросов к AI
```

## 🔌 API Endpoints

### Авторизация
| Метод | Endpoint | Описание |
|-------|----------|----------|
| POST | `/api/auth/login` | Вход |
| POST | `/api/auth/logout` | Выход |
| GET | `/api/auth/me` | Текущий пользователь |

### Заявки
| Метод | Endpoint | Описание |
|-------|----------|----------|
| GET | `/api/requests` | Все заявки (диспетчер) |
| GET | `/api/requests/my` | Мои заявки (мастер) |
| GET | `/api/requests/:id` | Заявка по ID |
| POST | `/api/requests` | Создать заявку |
| PUT | `/api/requests/:id/assign` | Назначить мастера |
| PUT | `/api/requests/:id/take` | Взять в работу |
| PUT | `/api/requests/:id/complete` | Завершить заявку |
| PUT | `/api/requests/:id/cancel` | Отменить заявку |
| GET | `/api/requests/:id/events` | История событий |

## 🛠 Технологии

- **Backend:** Node.js, Express.js
- **База данных:** SQLite (better-sqlite3)
- **Frontend:** Vanilla JS, HTML, CSS
- **Аутентификация:** Сессионная (in-memory + cookie)

## 📝 Дополнительные возможности

- ✅ История событий по каждой заявке (audit log)
- ✅ Сообщения об ошибках в UI
- ✅ Слоистая архитектура (routes → services → db)
- ✅ Оптимистичная блокировка для защиты от гонок
- ✅ WAL-режим SQLite для лучшей производительности

## 🔒 Безопасность

- Пароли хешируются с помощью bcrypt
- Сессии хранятся на сервере с 8-часовым TTL
- API защищено от CORS (настроено для localhost)
- Валидация входных данных

---

**Разработано:** 2026 г.  
**Для:** компании "База Бизнеса"
