const express = require('express');
const { z } = require('zod');
const { query } = require('../db');
const { verifyToken, requireRole } = require('../middleware/auth');
const sse = require('../realtime/sse');

const router = express.Router();

// Semua route trader butuh login (peran manapun boleh MEMBACA data master).
router.use(verifyToken);

router.get('/', async (req, res) => {
  try {
    const { rows } = await query('SELECT kode, nama, created_at FROM traders ORDER BY nama ASC');
    res.json(rows);
  } catch (err) {
    console.error('Gagal mengambil data trader:', err);
    res.status(500).json({ error: 'Gagal mengambil data trader.' });
  }
});

const newTraderSchema = z.object({
  kode: z
    .string()
    .trim()
    .min(2, 'Kode trader minimal 2 karakter.')
    .max(30)
    .transform((s) => s.toUpperCase()),
  nama: z.string().trim().min(2, 'Nama trader minimal 2 karakter.').max(150),
});

// Hanya pemegang Kode Pengajuan Pembelian yang boleh mendaftarkan trader baru.
router.post('/', requireRole('pengajuan'), async (req, res) => {
  const parsed = newTraderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { kode, nama } = parsed.data;

  try {
    const { rows } = await query(
      'INSERT INTO traders (kode, nama) VALUES ($1, $2) RETURNING kode, nama, created_at',
      [kode, nama]
    );
    const trader = rows[0];
    sse.broadcast('trader:new', trader);
    res.status(201).json(trader);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Kode trader sudah terdaftar di data master.' });
    }
    console.error('Gagal menambah trader:', err);
    res.status(500).json({ error: 'Gagal menambah trader.' });
  }
});

module.exports = router;
