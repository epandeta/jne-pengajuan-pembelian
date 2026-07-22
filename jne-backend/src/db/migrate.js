const fs = require('fs');
const path = require('path');
const { pool } = require('../db');

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  console.log('Menjalankan migrasi skema database...');
  try {
    await pool.query(sql);
    console.log('Migrasi selesai. Tabel: access_codes, traders, pengajuan_pembelian siap.');
  } catch (err) {
    console.error('Migrasi gagal:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

migrate();
