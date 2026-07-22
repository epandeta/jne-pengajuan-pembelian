const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { query } = require('../db');
const config = require('../config');

const router = express.Router();

// Bruteforce protection: kode akses cuma 2 kombinasi tetap, jadi endpoint ini
// WAJIB dibatasi rate-nya per-IP.
const loginLimiter = rateLimit({
  windowMs: config.loginRateLimitWindowMinutes * 60 * 1000,
  max: config.loginRateLimitMaxAttempts,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan login. Coba lagi beberapa menit lagi.' },
});

const loginSchema = z.object({
  kode: z.string().min(1, 'Kode akses wajib diisi.'),
});

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { kode } = parsed.data;

  try {
    const { rows } = await query('SELECT role, code_hash FROM access_codes');

    for (const row of rows) {
      const match = await bcrypt.compare(kode, row.code_hash);
      if (match) {
        const token = jwt.sign({ role: row.role }, config.jwtSecret, {
          expiresIn: config.jwtExpiresIn,
        });
        return res.json({ token, role: row.role, expiresIn: config.jwtExpiresIn });
      }
    }

    return res.status(401).json({ error: 'Kode akses salah.' });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  }
});

module.exports = router;
