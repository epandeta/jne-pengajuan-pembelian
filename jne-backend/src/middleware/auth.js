const jwt = require('jsonwebtoken');
const config = require('../config');

/**
 * Memverifikasi JWT dari header Authorization: Bearer <token>.
 * Juga menerima token lewat query string (?token=...) khusus untuk endpoint
 * SSE (EventSource browser tidak bisa mengirim custom header).
 */
function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';
  const bearerToken = header.startsWith('Bearer ') ? header.slice(7) : null;
  const token = bearerToken || req.query.token;

  if (!token) {
    return res.status(401).json({ error: 'Token akses tidak ditemukan.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.auth = { role: payload.role };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token akses tidak valid atau sudah kedaluwarsa.' });
  }
}

/**
 * Membatasi route hanya untuk role tertentu.
 * Contoh: requireRole('pengajuan') -> hanya pemegang Kode Pengajuan Pembelian.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth || !allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'Role ini tidak memiliki izin untuk aksi tersebut.' });
    }
    next();
  };
}

module.exports = { verifyToken, requireRole };
