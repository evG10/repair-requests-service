const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../services/authService');
const { createSession, destroySession } = require('../middleware/auth');

// POST /api/auth/login - вход
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Требуется username и password' });
  }
  
  const result = authenticateUser(username, password);
  
  if (!result.success) {
    return res.status(401).json({ error: result.error });
  }
  
  const sessionId = createSession(result.user);
  
  res.json({
    success: true,
    user: result.user,
    sessionId
  });
});

// POST /api/auth/logout - выход
router.post('/logout', (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (sessionId) {
    destroySession(sessionId);
  }
  res.json({ success: true });
});

// GET /api/auth/me - текущий пользователь
router.get('/me', (req, res) => {
  if (req.user) {
    res.json({ user: req.user });
  } else {
    res.status(401).json({ error: 'Не авторизован' });
  }
});

module.exports = router;
