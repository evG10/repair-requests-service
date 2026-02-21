// Простая сессионная аутентификация на основе cookie
// Для упрощения используем in-memory хранилище сессий

const sessions = new Map();

function sessionMiddleware(req, res, next) {
  const sessionId = req.headers['x-session-id'] || req.cookies?.sessionId;
  
  if (sessionId && sessions.has(sessionId)) {
    req.session = sessions.get(sessionId);
    req.user = req.session.user;
  }
  
  next();
}

function requireAuth(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Требуется авторизация' });
    }
    
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    next();
  };
}

function createSession(user) {
  const sessionId = require('crypto').randomUUID();
  sessions.set(sessionId, {
    user,
    createdAt: new Date()
  });
  return sessionId;
}

function destroySession(sessionId) {
  sessions.delete(sessionId);
}

// Очистка старых сессий (каждые 10 минут)
setInterval(() => {
  const now = Date.now();
  const maxAge = 8 * 60 * 60 * 1000; // 8 часов
  
  for (const [id, session] of sessions.entries()) {
    if (now - session.createdAt.getTime() > maxAge) {
      sessions.delete(id);
    }
  }
}, 10 * 60 * 1000);

module.exports = { sessionMiddleware, requireAuth, createSession, destroySession };
