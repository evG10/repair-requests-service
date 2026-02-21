/**
 * Тест CRUD операций с заявками
 * Проверяет создание, чтение и обновление заявок
 */

const { getDb, closeDb } = require('../src/db/database');
const { runMigrations } = require('../src/db/migrations');
const requestService = require('../src/services/requestService');
const bcrypt = require('bcryptjs');

let db;

// Вспомогательная функция для очистки БД перед тестами
function cleanup() {
  db.exec('DELETE FROM request_events');
  db.exec('DELETE FROM requests');
  db.exec('DELETE FROM users');
}

// Создание тестового пользователя
function createTestUser(username = 'testuser') {
  const hash = bcrypt.hashSync('test123', 10);
  
  try {
    db.prepare(`
      INSERT INTO users (username, password_hash, role, name)
      VALUES (?, ?, ?, ?)
    `).run(username, hash, 'master', 'Тестовый пользователь');
  } catch (e) {
    // Пользователь уже существует
  }
  
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username);
}

// Тесты
let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function testCreateRequest() {
  console.log('  - Тест создания заявки...');
  
  const requestData = {
    clientName: 'Тестовый клиент',
    phone: '+7 (999) 000-00-00',
    address: 'ул. Тестовая, д. 1',
    problemText: 'Тестовая проблема'
  };
  
  const created = requestService.createRequest(requestData);
  
  assert(created, 'Заявка не создана');
  assert(created.id > 0, 'ID заявки некорректен');
  assert(created.client_name === requestData.clientName, 'Имя клиента не совпадает');
  assert(created.status === 'new', 'Статус должен быть "new"');
  assert(created.problem_text === requestData.problemText, 'Описание проблемы не совпадает');
  
  testsPassed++;
  console.log('    ✅ Создание заявки: OK');
}

function testGetRequestById() {
  console.log('  - Тест получения заявки по ID...');
  
  const requestData = {
    clientName: 'Клиент 2',
    phone: '+7 (999) 111-22-33',
    address: 'ул. Вторая, д. 2',
    problemText: 'Проблема 2'
  };
  
  const created = requestService.createRequest(requestData);
  const retrieved = requestService.getRequestById(created.id);
  
  assert(retrieved, 'Заявка не найдена');
  assert(retrieved.id === created.id, 'ID не совпадает');
  assert(retrieved.phone === requestData.phone, 'Телефон не совпадает');
  
  testsPassed++;
  console.log('    ✅ Получение по ID: OK');
}

function testGetAllRequests() {
  console.log('  - Тест получения всех заявок...');
  
  const allRequests = requestService.getAllRequests();
  assert(allRequests.length >= 2, 'Должно быть хотя бы 2 заявки');
  
  testsPassed++;
  console.log('    ✅ Получение всех заявок: OK');
}

function testGetRequestsByStatus() {
  console.log('  - Тест фильтрации по статусу...');
  
  const newRequests = requestService.getRequestsByStatus('new');
  assert(newRequests.length >= 1, 'Должна быть хотя бы 1 новая заявка');
  
  const allNew = newRequests.every(r => r.status === 'new');
  assert(allNew, 'Все заявки должны быть со статусом "new"');
  
  testsPassed++;
  console.log('    ✅ Фильтрация по статусу: OK');
}

function testUpdateStatus() {
  console.log('  - Тест обновления статуса...');
  
  const requestData = {
    clientName: 'Клиент 3',
    phone: '+7 (999) 444-55-66',
    address: 'ул. Третья, д. 3',
    problemText: 'Проблема 3'
  };
  
  const created = requestService.createRequest(requestData);
  assert(created.status === 'new', 'Начальный статус должен быть "new"');
  
  const updated = requestService.updateRequestStatus(created.id, 'assigned');
  assert(updated.status === 'assigned', 'Статус должен измениться на "assigned"');
  
  testsPassed++;
  console.log('    ✅ Обновление статуса: OK');
}

function testAssignMaster() {
  console.log('  - Тест назначения мастера...');
  
  const user = createTestUser('testuser1');
  
  const requestData = {
    clientName: 'Клиент 4',
    phone: '+7 (999) 777-88-99',
    address: 'ул. Четвёртая, д. 4',
    problemText: 'Проблема 4'
  };
  
  const created = requestService.createRequest(requestData);
  const result = requestService.assignMaster(created.id, user.id);
  
  // assignMaster возвращает заявку при успехе, или { success: false, error } при ошибке
  if (result.error) {
    throw new Error('Назначение не успешно: ' + result.error);
  }
  
  assert(result.assigned_to === user.id, 'Мастер должен быть назначен');
  assert(result.status === 'assigned', 'Статус должен быть "assigned"');
  
  testsPassed++;
  console.log('    ✅ Назначение мастера: OK');
}

function testTakeInWork() {
  console.log('  - Тест взятия в работу...');
  
  const user = createTestUser('testuser2');
  
  const requestData = {
    clientName: 'Клиент 5',
    phone: '+7 (999) 000-11-22',
    address: 'ул. Пятая, д. 5',
    problemText: 'Проблема 5'
  };
  
  const created = requestService.createRequest(requestData);
  requestService.assignMaster(created.id, user.id);
  
  const result = requestService.takeInWork(created.id, user.id);
  
  assert(result.success, 'Взятие в работу должно быть успешным');
  assert(result.request.status === 'in_progress', 'Статус должен быть "in_progress"');
  
  testsPassed++;
  console.log('    ✅ Взятие в работу: OK');
}

function testCompleteRequest() {
  console.log('  - Тест завершения заявки...');
  
  const user = createTestUser('testuser3');
  
  const requestData = {
    clientName: 'Клиент 6',
    phone: '+7 (999) 333-44-55',
    address: 'ул. Шестая, д. 6',
    problemText: 'Проблема 6'
  };
  
  const created = requestService.createRequest(requestData);
  requestService.assignMaster(created.id, user.id);
  const takeResult = requestService.takeInWork(created.id, user.id);
  
  if (!takeResult.success) {
    throw new Error('Взятие в работу не успешно: ' + takeResult.error);
  }
  
  const result = requestService.completeRequest(created.id);
  
  // completeRequest возвращает заявку при успехе
  if (result.error) {
    throw new Error('Завершение не успешен: ' + result.error);
  }
  
  assert(result.status === 'done', 'Статус должен быть "done"');
  
  testsPassed++;
  console.log('    ✅ Завершение заявки: OK');
}

function testCancelRequest() {
  console.log('  - Тест отмены заявки...');
  
  const requestData = {
    clientName: 'Клиент 7',
    phone: '+7 (999) 666-77-88',
    address: 'ул. Седьмая, д. 7',
    problemText: 'Проблема 7'
  };
  
  const created = requestService.createRequest(requestData);
  const result = requestService.cancelRequest(created.id);
  
  // cancelRequest возвращает заявку при успехе
  if (result.error) {
    throw new Error('Отмена не успешна: ' + result.error);
  }
  
  assert(result.status === 'canceled', 'Статус должен быть "canceled"');
  
  testsPassed++;
  console.log('    ✅ Отмена заявки: OK');
}

function testCannotCompleteCanceled() {
  console.log('  - Тест нельзя завершить отменённую заявку...');
  
  const user = createTestUser('testuser4');
  
  const requestData = {
    clientName: 'Клиент 8',
    phone: '+7 (999) 999-00-11',
    address: 'ул. Восьмая, д. 8',
    problemText: 'Проблема 8'
  };
  
  const created = requestService.createRequest(requestData);
  requestService.cancelRequest(created.id);
  
  const result = requestService.completeRequest(created.id);
  
  assert(!result.success, 'Завершение должно быть неуспешным');
  assert(result.currentStatus === 'canceled', 'Статус должен остаться "canceled"');
  
  testsPassed++;
  console.log('    ✅ Нельзя завершить отменённую: OK');
}

// Запуск тестов
try {
  console.log('\n📋 Тесты CRUD операций с заявками\n');
  
  db = getDb();
  runMigrations();
  cleanup();
  
  testCreateRequest();
  testGetRequestById();
  testGetAllRequests();
  testGetRequestsByStatus();
  testUpdateStatus();
  testAssignMaster();
  testTakeInWork();
  testCompleteRequest();
  testCancelRequest();
  testCannotCompleteCanceled();
  
  console.log(`\n✅ Все тесты пройдены: ${testsPassed}/${testsPassed + testsFailed}`);
  
} catch (error) {
  console.error(`\n❌ Ошибка теста: ${error.message}`);
  console.error(error.stack);
  process.exit(1);
} finally {
  closeDb();
}
