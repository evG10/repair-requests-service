const { getDb, closeDb } = require('../src/db/database');
const { runMigrations } = require('../src/db/migrations');
const bcrypt = require('bcryptjs');

function seed() {
  const db = getDb();
  
  // Сначала выполняем миграции
  runMigrations();

  const hashPassword = (password) => bcrypt.hashSync(password, 10);

  // Проверяем, есть ли уже диспетчер
  const existingDispatcher = db.prepare('SELECT id FROM users WHERE username = ?').get('dispatcher');
  
  if (!existingDispatcher) {
    // Очищаем существующие данные только если нет пользователей
    db.exec('DELETE FROM request_events');
    db.exec('DELETE FROM requests');
    db.exec('DELETE FROM users');

    // Создаём пользователей
    db.prepare(`
      INSERT INTO users (username, password_hash, role, name)
      VALUES (?, ?, ?, ?)
    `).run('dispatcher', hashPassword('dispatcher123'), 'dispatcher', 'Диспетчер Иван');

    db.prepare(`
      INSERT INTO users (username, password_hash, role, name)
      VALUES (?, ?, ?, ?)
    `).run('master1', hashPassword('master123'), 'master', 'Мастер Алексей');

    db.prepare(`
      INSERT INTO users (username, password_hash, role, name)
      VALUES (?, ?, ?, ?)
    `).run('master2', hashPassword('master123'), 'master', 'Мастер Дмитрий');
  }
  
  // Проверяем, есть ли заявки
  const existingRequests = db.prepare('SELECT id FROM requests').all();
  
  if (existingRequests.length === 0) {
    // Создаём тестовые заявки
    const now = new Date().toISOString();
    
    // Заявка 1: новая
    db.prepare(`
      INSERT INTO requests (client_name, phone, address, problem_text, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('Петров Иван', '+7 (900) 111-22-33', 'ул. Ленина, д. 10, кв. 5', 'Не работает розетка на кухне', 'new', now, now);

    // Заявка 2: назначена мастеру 1
    db.prepare(`
      INSERT INTO requests (client_name, phone, address, problem_text, status, assigned_to, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('Сидорова Анна', '+7 (900) 444-55-66', 'пр. Мира, д. 25, кв. 12', 'Протекает кран в ванной', 'assigned', 2, now, now);

    // Заявка 3: в работе у мастера 2
    db.prepare(`
      INSERT INTO requests (client_name, phone, address, problem_text, status, assigned_to, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('Козлов Петр', '+7 (900) 777-88-99', 'ул. Гагарина, д. 5, кв. 30', 'Сломался дверной замок', 'in_progress', 3, now, now);

    // Заявка 4: завершена
    db.prepare(`
      INSERT INTO requests (client_name, phone, address, problem_text, status, assigned_to, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('Морозова Елена', '+7 (900) 123-45-67', 'ул. Пушкина, д. 8, кв. 15', 'Установка светильника', 'done', 2, now, now);

    // Заявка 5: отменена
    db.prepare(`
      INSERT INTO requests (client_name, phone, address, problem_text, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('Волков Сергей', '+7 (900) 999-00-11', 'ул. Чехова, д. 3, кв. 7', 'Консультация по электрике', 'canceled', now, now);

    // Заявка 6: ещё одна новая
    db.prepare(`
      INSERT INTO requests (client_name, phone, address, problem_text, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('Новикова Ольга', '+7 (900) 222-33-44', 'ул. Советская, д. 15, кв. 22', 'Ремонт проводки в гостиной', 'new', now, now);
  }

  console.log('Сиды успешно добавлены:');
  console.log('  - 1 диспетчер (dispatcher / dispatcher123)');
  console.log('  - 2 мастера (master1 / master123, master2 / master123)');
  console.log('  - 6 заявок в разных статусах');

  closeDb();
}

seed();
