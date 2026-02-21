const express = require('express');
const router = express.Router();
const requestService = require('../services/requestService');
const { requireAuth } = require('../middleware/auth');
const { getAllMasters } = require('../services/authService');

// GET /api/requests - получить все заявки (для диспетчера)
router.get('/', requireAuth(['dispatcher']), (req, res) => {
  const { status } = req.query;
  const filters = {};
  
  if (status) {
    filters.status = status;
  }
  
  const requests = requestService.getAllRequests(filters);
  res.json({ requests });
});

// GET /api/requests/my - заявки текущего мастера
router.get('/my', requireAuth(['master']), (req, res) => {
  const requests = requestService.getRequestsAssignedToMaster(req.user.id);
  res.json({ requests });
});

// GET /api/requests/:id - получить заявку по ID
router.get('/:id', requireAuth(), (req, res) => {
  const request = requestService.getRequestById(req.params.id);
  
  if (!request) {
    return res.status(404).json({ error: 'Заявка не найдена' });
  }
  
  res.json({ request });
});

// POST /api/requests - создать заявку (доступно всем авторизованным)
router.post('/', requireAuth(), (req, res) => {
  const { clientName, phone, address, problemText } = req.body;
  
  if (!clientName || !phone || !address || !problemText) {
    return res.status(400).json({ 
      error: 'Требуется заполнить все поля: clientName, phone, address, problemText' 
    });
  }
  
  const newRequest = requestService.createRequest({
    clientName,
    phone,
    address,
    problemText
  });
  
  res.status(201).json({ request: newRequest });
});

// PUT /api/requests/:id/assign - назначить мастера (диспетчер)
router.put('/:id/assign', requireAuth(['dispatcher']), (req, res) => {
  const { masterId } = req.body;
  const requestId = parseInt(req.params.id);

  if (!masterId) {
    return res.status(400).json({ error: 'Требуется masterId' });
  }

  const result = requestService.assignMaster(requestId, masterId, req.user.id);

  // assignMaster возвращает заявку при успехе или { error, success: false } при ошибке
  if (result.error) {
    const statusCode = result.conflict ? 409 : 400;
    return res.status(statusCode).json({ error: result.error, conflict: result.conflict });
  }

  res.json({ request: result });
});

// PUT /api/requests/:id/take - взять в работу (мастер)
// С защитой от гонок - возвращает 409 Conflict при параллельных запросах
router.put('/:id/take', requireAuth(['master']), (req, res) => {
  const requestId = parseInt(req.params.id);
  
  const result = requestService.takeInWork(requestId, req.user.id, req.user.id);
  
  if (!result.success) {
    // Возвращаем 409 Conflict при гонке или конфликте
    const statusCode = result.conflict ? 409 : 400;
    return res.status(statusCode).json({ 
      error: result.error, 
      conflict: result.conflict,
      currentStatus: result.currentStatus
    });
  }
  
  res.json({ request: result.request });
});

// PUT /api/requests/:id/complete - завершить заявку (мастер)
router.put('/:id/complete', requireAuth(['master']), (req, res) => {
  const requestId = parseInt(req.params.id);
  
  const result = requestService.completeRequest(requestId, req.user.id);
  
  if (!result.success) {
    return res.status(400).json({ error: result.error, currentStatus: result.currentStatus });
  }
  
  res.json({ request: result });
});

// PUT /api/requests/:id/cancel - отменить заявку (диспетчер)
router.put('/:id/cancel', requireAuth(['dispatcher']), (req, res) => {
  const requestId = parseInt(req.params.id);
  
  const result = requestService.cancelRequest(requestId, req.user.id);
  
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  
  res.json({ request: result });
});

// GET /api/requests/:id/events - история событий заявки
router.get('/:id/events', requireAuth(), (req, res) => {
  const events = requestService.getRequestEvents(req.params.id);
  res.json({ events });
});

// GET /api/requests/masters/list - список мастеров (для диспетчера)
router.get('/masters/list', requireAuth(['dispatcher']), (req, res) => {
  const masters = getAllMasters();
  res.json({ masters });
});

module.exports = router;
