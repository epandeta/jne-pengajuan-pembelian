const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const config = require('../config');

const DEFAULT_TRADERS = [
  { kode: 'TRD-001', nama: 'Andra Wicaksono' },
  { kode: 'TRD-002', nama: 'Siti Rahma' },
  { kode: 'TRD-003', nama: 'Bagus Santoso' },
];

async function seedAccessCodes() {
  const pairs = [
    ['pengajuan', config.accessCodePengajuan],
    ['operasional', config.accessCodeOperasional],
  ];

  for (const [role, plainCode] of pairs) {
    if (!plainCode) {
      console.warn(`Lewati seed kode untuk role "${role}" - env var kosong.`);
      continue;
    }
    const hash = await bcrypt.hash(plainCode, 12);
    await pool.query(
      `INSERT INTO access_codes (role, code_hash, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (role) DO UPDATE SET code_hash = EXCLUDED.code_hash, updated_at = now()`,
      [role, hash]
    );
    console.log(`Kode akses untuk role "${role}" tersimpan (hashed).`);
  }
}

async function seedTraders() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM traders');
  if (rows[0].count > 0) {
    console.log('Tabel traders sudah berisi data, lewati seed default.');
    return;
  }
  for (const t of DEFAULT_TRADERS) {
    await pool.query('INSERT INTO traders (kode, nama) VALUES ($1, $2) ON CONFLICT (kode) DO NOTHING', [
      t.kode,
      t.nama,
    ]);
  }
  console.log(`Seed ${DEFAULT_TRADERS.length} trader default selesai.`);
}

async function main() {
  try {
    await seedAccessCodes();
    await seedTraders();
    console.log('Seeding selesai.');
  } catch (err) {
    console.error('Seeding gagal:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
