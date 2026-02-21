const { getDb } = require('../db/database');
const bcrypt = require('bcryptjs');

function authenticateUser(username, password) {
  const db = getDb();
  
  const stmt = db.prepare('SELECT * FROM users WHERE username = ?');
  const user = stmt.get(username);
  
  if (!user) {
    return { success: false, error: 'Пользователь не найден' };
  }
  
  const isValid = bcrypt.compareSync(password, user.password_hash);
  
  if (!isValid) {
    return { success: false, error: 'Неверный пароль' };
  }
  
  return {
    success: true,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role
    }
  };
}

function getUserById(userId) {
  const db = getDb();
  
  const stmt = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?');
  return stmt.get(userId);
}

function getAllMasters() {
  const db = getDb();
  
  const stmt = db.prepare('SELECT id, name FROM users WHERE role = ?');
  return stmt.all('master');
}

module.exports = { authenticateUser, getUserById, getAllMasters };
