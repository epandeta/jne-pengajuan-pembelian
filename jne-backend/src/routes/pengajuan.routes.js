const express = require('express');
const { z } = require('zod');
const { query } = require('../db');
const { verifyToken, requireRole } = require('../middleware/auth');
const sse = require('../realtime/sse');

const router = express.Router();

router.use(verifyToken);

// GET /api/pengajuan — kedua role boleh membaca (dashboard realtime).
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const { rows } = await query(
      `SELECT id, trader_kode, trader_nama, kode_produsen, volume_liter, harga_liter,
              total_pembelian, tgl_kedatangan, jam_kedatangan, zona_penerimaan,
              ongkir_angkut, ongkir_bongkar, ongkir_asuransi, ongkir_lain,
              ongkir_total, grand_total, waktu_input
       FROM pengajuan_pembelian
       ORDER BY waktu_input DESC
       LIMIT $1`,
      [limit]
    );
    res.json(rows);
  } catch (err) {
    console.error('Gagal mengambil data pengajuan:', err);
    res.status(500).json({ error: 'Gagal mengambil data pengajuan.' });
  }
});

const pengajuanSchema = z.object({
  traderKode: z.string().trim().min(1, 'Trader wajib dipilih.'),
  kodeProdusen: z.string().trim().min(1, 'Kode produsen wajib diisi.').max(20).transform((s) => s.toUpperCase()),
  volumeLiter: z.number().positive('Volume harus lebih dari 0.'),
  hargaLiter: z.number().positive('Harga per liter harus lebih dari 0.'),
  tglKedatangan: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid (YYYY-MM-DD).'),
  jamKedatangan: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam tidak valid (HH:MM).'),
  zonaPenerimaan: z.string().trim().min(1, 'Zona penerimaan wajib diisi.').max(60),
  ongkirAngkut: z.number().min(0).optional().default(0),
  ongkirBongkar: z.number().min(0).optional().default(0),
  ongkirAsuransi: z.number().min(0).optional().default(0),
  ongkirLain: z.number().min(0).optional().default(0),
});

// POST /api/pengajuan — HANYA Kode Pengajuan Pembelian yang boleh mengisi.
// Semua nilai uang dihitung ulang di server; angka yang dikirim client untuk
// total/grand-total (jika ada) diabaikan sepenuhnya.
router.post('/', requireRole('pengajuan'), async (req, res) => {
  const parsed = pengajuanSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const d = parsed.data;

  try {
    const traderResult = await query('SELECT kode, nama FROM traders WHERE kode = $1', [d.traderKode]);
    if (traderResult.rowCount === 0) {
      return res.status(400).json({ error: 'Trader tidak ditemukan di data master.' });
    }
    const trader = traderResult.rows[0];

    const totalPembelian = round2(d.volumeLiter * d.hargaLiter);
    const ongkirTotal = round2(d.ongkirAngkut + d.ongkirBongkar + d.ongkirAsuransi + d.ongkirLain);
    const grandTotal = round2(totalPembelian + ongkirTotal);

    const { rows } = await query(
      `INSERT INTO pengajuan_pembelian
         (trader_kode, trader_nama, kode_produsen, volume_liter, harga_liter, total_pembelian,
          tgl_kedatangan, jam_kedatangan, zona_penerimaan,
          ongkir_angkut, ongkir_bongkar, ongkir_asuransi, ongkir_lain, ongkir_total, grand_total)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING *`,
      [
        trader.kode,
        trader.nama,
        d.kodeProdusen,
        d.volumeLiter,
        d.hargaLiter,
        totalPembelian,
        d.tglKedatangan,
        d.jamKedatangan,
        d.zonaPenerimaan,
        d.ongkirAngkut,
        d.ongkirBongkar,
        d.ongkirAsuransi,
        d.ongkirLain,
        ongkirTotal,
        grandTotal,
      ]
    );

    const record = rows[0];
    sse.broadcast('pengajuan:new', record);
    res.status(201).json(record);
  } catch (err) {
    console.error('Gagal menyimpan pengajuan:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengajuan.' });
  }
});

// DELETE /api/pengajuan — reset data (dipakai tombol "Reset data demo" di frontend).
// Dibatasi ke role 'pengajuan' juga, supaya viewer/operasional tidak bisa menghapus apa pun.
router.delete('/', requireRole('pengajuan'), async (req, res) => {
  try {
    await query('TRUNCATE TABLE pengajuan_pembelian');
    sse.broadcast('pengajuan:reset', {});
    res.status(204).end();
  } catch (err) {
    console.error('Gagal reset data pengajuan:', err);
    res.status(500).json({ error: 'Gagal reset data pengajuan.' });
  }
});

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

module.exports = router;
