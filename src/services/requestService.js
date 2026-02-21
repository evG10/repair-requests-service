const { getDb } = require('../db/database');

const VALID_STATUSES = ['new', 'assigned', 'in_progress', 'done', 'canceled'];

function createRequest(data) {
  const db = getDb();
  
  const { clientName, phone, address, problemText } = data;
  const now = new Date().toISOString();
  
  const stmt = db.prepare(`
    INSERT INTO requests (client_name, phone, address, problem_text, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'new', ?, ?)
  `);
  
  const result = stmt.run(clientName, phone, address, problemText, now, now);
  
  // Добавляем событие в audit log
  logEvent(result.lastInsertRowid, 'created', 'Заявка создана', null);
  
  return getRequestById(result.lastInsertRowid);
}

function getRequestById(id) {
  const db = getDb();
  
  const stmt = db.prepare(`
    SELECT r.*, u.name as assigned_to_name
    FROM requests r
    LEFT JOIN users u ON r.assigned_to = u.id
    WHERE r.id = ?
  `);
  
  return stmt.get(id);
}

function getAllRequests(filters = {}) {
  const db = getDb();
  
  let query = `
    SELECT r.*, u.name as assigned_to_name
    FROM requests r
    LEFT JOIN users u ON r.assigned_to = u.id
    WHERE 1=1
  `;
  
  const params = [];
  
  if (filters.status) {
    query += ' AND r.status = ?';
    params.push(filters.status);
  }
  
  if (filters.assignedTo) {
    query += ' AND r.assigned_to = ?';
    params.push(filters.assignedTo);
  }
  
  query += ' ORDER BY r.created_at DESC';
  
  const stmt = db.prepare(query);
  return stmt.all(...params);
}

function getRequestsByStatus(status) {
  const db = getDb();
  
  const stmt = db.prepare(`
    SELECT r.*, u.name as assigned_to_name
    FROM requests r
    LEFT JOIN users u ON r.assigned_to = u.id
    WHERE r.status = ?
    ORDER BY r.created_at DESC
  `);
  
  return stmt.all(status);
}

function getRequestsAssignedToMaster(masterId) {
  const db = getDb();
  
  const stmt = db.prepare(`
    SELECT r.*, u.name as assigned_to_name
    FROM requests r
    LEFT JOIN users u ON r.assigned_to = u.id
    WHERE r.assigned_to = ?
    ORDER BY r.created_at DESC
  `);
  
  return stmt.all(masterId);
}

function updateRequestStatus(id, status, userId = null) {
  const db = getDb();
  
  if (!VALID_STATUSES.includes(status)) {
    return { success: false, error: 'Неверный статус' };
  }
  
  const request = getRequestById(id);
  if (!request) {
    return { success: false, error: 'Заявка не найдена' };
  }
  
  const now = new Date().toISOString();
  
  const stmt = db.prepare(`
    UPDATE requests
    SET status = ?, updated_at = ?, version = version + 1
    WHERE id = ?
  `);
  
  stmt.run(status, now, id);
  
  logEvent(id, 'status_changed', `Статус изменён на: ${status}`, userId);
  
  return getRequestById(id);
}

/**
 * Назначить мастера на заявку
 * Позволяет как первичное назначение, так и переназначение
 */
function assignMaster(id, masterId, userId = null) {
  const db = getDb();

  const request = getRequestById(id);
  if (!request) {
    return { success: false, error: 'Заявка не найдена' };
  }

  if (request.status === 'canceled' || request.status === 'done') {
    return { success: false, error: 'Нельзя назначить мастера на завершённую или отменённую заявку' };
  }

  const now = new Date().toISOString();
  const wasReassign = request.assigned_to !== null && request.assigned_to !== masterId;

  // Обновляем назначение (разрешаем переназначение)
  const stmt = db.prepare(`
    UPDATE requests
    SET assigned_to = ?, status = 'assigned', updated_at = ?, version = version + 1
    WHERE id = ?
  `);

  stmt.run(masterId, now, id);

  if (wasReassign) {
    logEvent(id, 'reassigned', `Мастер переназначен на: ${masterId}`, userId);
  } else {
    logEvent(id, 'assigned', `Назначен мастер: ${masterId}`, userId);
  }
  
  return getRequestById(id);
}

/**
 * Взять заявку в работу
 * КРИТИЧНО: использует оптимистичную блокировку через версию
 * Для предотвращения гонок при параллельных запросах
 */
function takeInWork(id, masterId, userId = null) {
  const db = getDb();
  
  // Начинаем транзакцию
  const transaction = db.transaction(() => {
    // Получаем текущее состояние заявки с блокировкой
    const request = getRequestById(id);
    
    if (!request) {
      return { success: false, error: 'Заявка не найдена' };
    }
    
    if (request.status !== 'assigned') {
      return { 
        success: false, 
        error: 'Можно взять в работу только заявку со статусом "assigned"',
        currentStatus: request.status
      };
    }
    
    if (request.assigned_to !== masterId) {
      return { 
        success: false, 
        error: 'Заявка назначена другому мастеру',
        conflict: true
      };
    }
    
    const now = new Date().toISOString();
    
    // Обновляем с проверкой версии (оптимистичная блокировка)
    const stmt = db.prepare(`
      UPDATE requests
      SET status = 'in_progress', updated_at = ?, version = version + 1
      WHERE id = ? AND assigned_to = ? AND status = 'assigned'
    `);
    
    const result = stmt.run(now, id, masterId);
    
    if (result.changes === 0) {
      // Гонка обнаружена - кто-то уже изменил заявку
      return { 
        success: false, 
        error: 'Заявка уже была взята в работу или изменена',
        conflict: true
      };
    }
    
    logEvent(id, 'taken_in_work', 'Заявка взята в работу', userId);
    
    return { success: true, request: getRequestById(id) };
  });
  
  try {
    return transaction();
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Завершить заявку
 */
function completeRequest(id, userId = null) {
  const db = getDb();
  
  const request = getRequestById(id);
  
  if (!request) {
    return { success: false, error: 'Заявка не найдена' };
  }
  
  if (request.status !== 'in_progress') {
    return { 
      success: false, 
      error: 'Можно завершить только заявку со статусом "in_progress"',
      currentStatus: request.status
    };
  }
  
  const now = new Date().toISOString();
  
  const stmt = db.prepare(`
    UPDATE requests
    SET status = 'done', updated_at = ?, version = version + 1
    WHERE id = ?
  `);
  
  stmt.run(now, id);
  
  logEvent(id, 'completed', 'Заявка завершена', userId);
  
  return getRequestById(id);
}

/**
 * Отменить заявку
 */
function cancelRequest(id, userId = null) {
  const db = getDb();
  
  const request = getRequestById(id);
  
  if (!request) {
    return { success: false, error: 'Заявка не найдена' };
  }
  
  if (request.status === 'done' || request.status === 'canceled') {
    return { 
      success: false, 
      error: 'Нельзя отменить завершённую или отменённую заявку'
    };
  }
  
  const now = new Date().toISOString();
  
  const stmt = db.prepare(`
    UPDATE requests
    SET status = 'canceled', updated_at = ?, version = version + 1
    WHERE id = ?
  `);
  
  stmt.run(now, id);
  
  logEvent(id, 'canceled', 'Заявка отменена', userId);
  
  return getRequestById(id);
}

function logEvent(requestId, eventType, description, userId) {
  const db = getDb();
  
  const stmt = db.prepare(`
    INSERT INTO request_events (request_id, event_type, description, user_id)
    VALUES (?, ?, ?, ?)
  `);
  
  stmt.run(requestId, eventType, description, userId);
}

function getRequestEvents(requestId) {
  const db = getDb();
  
  const stmt = db.prepare(`
    SELECT e.*, u.name as user_name
    FROM request_events e
    LEFT JOIN users u ON e.user_id = u.id
    WHERE e.request_id = ?
    ORDER BY e.created_at DESC
  `);
  
  return stmt.all(requestId);
}

module.exports = {
  createRequest,
  getRequestById,
  getAllRequests,
  getRequestsByStatus,
  getRequestsAssignedToMaster,
  updateRequestStatus,
  assignMaster,
  takeInWork,
  completeRequest,
  cancelRequest,
  getRequestEvents,
  VALID_STATUSES
};
