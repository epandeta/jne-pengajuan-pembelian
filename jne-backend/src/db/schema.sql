-- PT. Jagad Nusantara Energi — Sistem Pengajuan Pembelian
-- Schema utama. Jalankan dengan: npm run migrate

CREATE EXTENSION IF NOT EXISTS pgcrypto; -- untuk gen_random_uuid()

-- ---------------------------------------------------------------------------
-- Kode akses (Kode Pengajuan Pembelian / Kode Operasional).
-- Disimpan sebagai hash (bcrypt), bukan plaintext. Diisi lewat `npm run seed`.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS access_codes (
  id          SERIAL PRIMARY KEY,
  role        VARCHAR(20) NOT NULL UNIQUE CHECK (role IN ('pengajuan', 'operasional')),
  code_hash   TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Data master trader / purchaser. Nama trader & kode purchaser pada form
-- pengajuan WAJIB merujuk ke baris di tabel ini (bukan input bebas).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS traders (
  id          SERIAL PRIMARY KEY,
  kode        VARCHAR(30) NOT NULL UNIQUE,
  nama        VARCHAR(150) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Pengajuan pembelian BBM.
-- Semua nilai uang (total_pembelian, ongkir_total, grand_total) dihitung
-- ULANG di server saat insert — nilai dari client tidak pernah dipercaya
-- langsung, untuk mencegah manipulasi harga dari sisi frontend.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pengajuan_pembelian (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trader_kode       VARCHAR(30) NOT NULL REFERENCES traders(kode),
  trader_nama       VARCHAR(150) NOT NULL,
  kode_produsen     VARCHAR(20) NOT NULL,
  volume_liter      NUMERIC(14,2) NOT NULL CHECK (volume_liter > 0),
  harga_liter       NUMERIC(14,2) NOT NULL CHECK (harga_liter > 0),
  total_pembelian   NUMERIC(16,2) NOT NULL,
  tgl_kedatangan    DATE NOT NULL,
  jam_kedatangan    TIME NOT NULL,
  zona_penerimaan   VARCHAR(60) NOT NULL,
  ongkir_angkut     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (ongkir_angkut >= 0),
  ongkir_bongkar    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (ongkir_bongkar >= 0),
  ongkir_asuransi   NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (ongkir_asuransi >= 0),
  ongkir_lain       NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (ongkir_lain >= 0),
  ongkir_total      NUMERIC(14,2) NOT NULL,
  grand_total       NUMERIC(16,2) NOT NULL,
  -- catatan: ongkir_total & grand_total di luar pajak (PPN dihitung terpisah, di luar sistem ini)
  waktu_input       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pengajuan_waktu_input ON pengajuan_pembelian (waktu_input DESC);
CREATE INDEX IF NOT EXISTS idx_pengajuan_kode_produsen ON pengajuan_pembelian (kode_produsen);
CREATE INDEX IF NOT EXISTS idx_pengajuan_trader_kode ON pengajuan_pembelian (trader_kode);
