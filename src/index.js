const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDb, closeDb } = require('./db/database');
const { runMigrations } = require('./db/migrations');
const { sessionMiddleware } = require('./middleware/auth');
const authRoutes = require('./routes/authRoutes');
const requestRoutes = require('./routes/requestRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(sessionMiddleware);

// Статические файлы (frontend)
app.use(express.static(path.join(__dirname, '../public')));

// API маршруты
app.use('/api/auth', authRoutes);
app.use('/api/requests', requestRoutes);

// Главная страница
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Страница диспетчера
app.get('/dispatcher', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/dispatcher.html'));
});

// Страница мастера
app.get('/master', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/master.html'));
});

// Обработка 404
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// Обработка ошибок
app.use((err, req, res, next) => {
  console.error('Ошибка:', err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

// Инициализация БД и запуск сервера
function start() {
  try {
    // Выполняем миграции
    runMigrations();
    
    app.listen(PORT, () => {
      console.log(`
╔═══════════════════════════════════════════════════════════╗
║  Веб-сервис "Заявки в ремонтную службу"                   ║
║  Запущен на http://localhost:${PORT}                        ║
║                                                           ║
║  Тестовые пользователи:                                   ║
║  - Диспетчер: dispatcher / dispatcher123                  ║
║  - Мастер 1: master1 / master123                          ║
║  - Мастер 2: master2 / master123                          ║
╚═══════════════════════════════════════════════════════════╝
      `);
    });
  } catch (error) {
    console.error('Ошибка при запуске:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nОстановка сервера...');
  closeDb();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nОстановка сервера...');
  closeDb();
  process.exit(0);
});

start();

module.exports = app;
