# JNE Pengajuan Backend

Backend API untuk **Sistem Pengajuan Pembelian PT. Jagad Nusantara Energi**
(closed access, internal). Dibangun dengan Node.js + Express + PostgreSQL,
menggantikan penyimpanan sementara di frontend dengan database sungguhan,
autentikasi berbasis JWT, dan endpoint realtime (SSE).

## Fitur

- **Login berbasis kode akses**, bukan lagi kode hardcoded di frontend:
  - `Kode Pengajuan Pembelian` → role `pengajuan` (satu-satunya yang bisa mengisi form)
  - `Kode Operasional` → role `operasional` (hanya bisa membaca/memantau)
  - Kode disimpan **ter-hash** (bcrypt) di database, bukan plaintext.
  - JWT dengan masa berlaku terbatas (default 8 jam).
  - Rate limit di endpoint login untuk mencegah brute-force.
- **Data master trader** (`GET/POST /api/traders`) — nama trader & kode
  purchaser tidak lagi diketik bebas di form, tapi merujuk ke tabel `traders`.
- **Pengajuan pembelian** (`GET/POST/DELETE /api/pengajuan`) — total
  pembelian, subtotal ongkir, dan grand total **dihitung ulang di server**,
  bukan dipercaya dari input client, supaya tidak bisa dimanipulasi.
- **Realtime lewat Server-Sent Events** (`GET /api/stream`) — begitu ada
  pengajuan/trader baru, semua client yang terhubung langsung menerima event,
  tanpa perlu polling.
- Semua endpoint diberi header `X-Robots-Tag: noindex` sesuai kebutuhan
  "closed access tanpa SEO".

## Struktur folder

```
jne-backend/
├── public/
│   └── index.html          # dashboard (frontend), disajikan langsung oleh Express
├── src/
│   ├── server.js              # entrypoint Express (API + static frontend)
│   ├── config.js              # loader environment variable
│   ├── db.js                  # koneksi PostgreSQL (pg Pool)
│   ├── db/
│   │   ├── schema.sql         # definisi tabel
│   │   ├── migrate.js         # jalankan schema.sql ke database
│   │   └── seed.js            # hash kode akses + seed trader default
│   ├── middleware/
│   │   └── auth.js            # verifikasi JWT & pembatasan role
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── traders.routes.js
│   │   ├── pengajuan.routes.js
│   │   └── stream.routes.js
│   └── realtime/
│       └── sse.js             # broadcaster Server-Sent Events
├── docker-compose.yml         # PostgreSQL lokal (opsional)
├── railway.json                # konfigurasi eksplisit build/start untuk Railway
├── .env.example
└── package.json
```

Frontend (`public/index.html`) dan backend sekarang **satu aplikasi** —
Express men-serve dashboard HTML sekaligus API dari origin yang sama, jadi
deploy-nya cukup 1 servis, bukan 2 terpisah.

## Menjalankan secara lokal

1. **Siapkan database.** Pakai Postgres yang sudah ada, atau jalankan yang
   disediakan lewat Docker:
   ```bash
   docker compose up -d
   ```

2. **Salin file environment:**
   ```bash
   cp .env.example .env
   ```
   Sesuaikan `DATABASE_URL`, `JWT_SECRET` (generate string acak panjang), dan
   dua kode akses (`ACCESS_CODE_PENGAJUAN`, `ACCESS_CODE_OPERASIONAL`) sesuai
   kebutuhan produksi.

3. **Install dependencies:**
   ```bash
   npm install
   ```

4. **Migrasi skema database:**
   ```bash
   npm run migrate
   ```

5. **Seed kode akses (ter-hash) & data trader default:**
   ```bash
   npm run seed
   ```

6. **Jalankan server:**
   ```bash
   npm run dev      # dengan auto-reload (nodemon)
   # atau
   npm start
   ```

   Server berjalan di `http://localhost:4000` (atau sesuai `PORT` di `.env`).
   Cek kesehatan server: `GET http://localhost:4000/api/health`.

## Referensi API

Semua endpoint (kecuali `/api/auth/login` dan `/api/health`) butuh header:
```
Authorization: Bearer <token>
```

### `POST /api/auth/login`
```json
// Request
{ "kode": "BELI2026" }

// Response 200
{ "token": "eyJhbGciOi...", "role": "pengajuan", "expiresIn": "8h" }

// Response 401
{ "error": "Kode akses salah." }
```

### `GET /api/traders`
Daftar trader terdaftar (semua role boleh baca).
```json
[{ "kode": "TRD-001", "nama": "Andra Wicaksono", "created_at": "..." }]
```

### `POST /api/traders`  *(role: `pengajuan` saja)*
```json
// Request
{ "kode": "TRD-045", "nama": "Rian Pradana" }

// Response 201 -> objek trader baru
// Response 409 -> { "error": "Kode trader sudah terdaftar di data master." }
```

### `GET /api/pengajuan?limit=200`
Daftar pengajuan terbaru (semua role boleh baca), diurutkan dari yang terbaru.

### `POST /api/pengajuan`  *(role: `pengajuan` saja)*
```json
{
  "traderKode": "TRD-001",
  "kodeProdusen": "PTM",
  "volumeLiter": 8000,
  "hargaLiter": 9850,
  "tglKedatangan": "2026-07-25",
  "jamKedatangan": "09:00",
  "zonaPenerimaan": "Semarang Utara",
  "ongkirAngkut": 350000,
  "ongkirBongkar": 150000,
  "ongkirAsuransi": 50000,
  "ongkirLain": 0
}
```
Server menghitung ulang `total_pembelian`, `ongkir_total`, dan `grand_total`
lalu mengembalikan baris lengkap yang tersimpan (201), dan menyiarkannya ke
semua client via SSE (`event: pengajuan:new`).

### `DELETE /api/pengajuan`  *(role: `pengajuan` saja)*
Mengosongkan seluruh data pengajuan (dipakai tombol "Reset data demo").

### `GET /api/stream?token=<jwt>`
Endpoint Server-Sent Events. Contoh pemakaian di browser:
```js
const es = new EventSource(`${API_URL}/api/stream?token=${token}`);
es.addEventListener('pengajuan:new', (e) => {
  const record = JSON.parse(e.data);
  // tambahkan ke state / re-render dashboard
});
es.addEventListener('trader:new', (e) => {
  const trader = JSON.parse(e.data);
  // tambahkan ke dropdown trader
});
es.addEventListener('pengajuan:reset', () => {
  // kosongkan tabel/chart di UI
});
```

## Deploy ke production — Railway (langkah konkret)

1. **Deploy lewat Railway CLI** (paling cepat karena kamu sudah punya file
   proyek ini, tidak wajib push ke GitHub dulu — meski itu juga bisa):
   ```bash
   npm i -g @railway/cli      # sekali saja kalau belum terpasang
   cd jne-backend
   railway login
   railway init                # bikin project baru di Railway
   railway up                  # upload & deploy folder ini
   ```
   Alternatif: hubungkan repo GitHub lewat dashboard Railway (*New Project*
   → *Deploy from GitHub repo*) kalau kamu lebih suka alur push-to-deploy.

2. **Tambahkan PostgreSQL:** di dashboard project Railway → *New* →
   *Database* → *Add PostgreSQL*. Railway otomatis menyediakan variabel
   `DATABASE_URL` pada service Postgres tersebut.

3. **Hubungkan `DATABASE_URL` ke service Node-mu:** buka service backend →
   tab *Variables* → *New Variable* → pilih *Add Reference* → arahkan ke
   `DATABASE_URL` milik service Postgres (Railway akan menyalin nilainya
   otomatis dan tetap sinkron kalau kredensial Postgres berubah).

4. **Isi environment variable lain** di tab *Variables* service backend,
   sesuai `.env.example`:
   - `JWT_SECRET` — string acak baru (jangan pakai contoh di repo)
   - `ACCESS_CODE_PENGAJUAN` / `ACCESS_CODE_OPERASIONAL` — kode asli untuk tim
   - `NODE_ENV=production`
   - `DATABASE_SSL=false` (koneksi internal Railway antar-service tidak
     mewajibkan SSL; ganti ke `true` hanya kalau Railway memintanya)
   - `CORS_ORIGIN` — isi domain Railway yang nanti diberikan (mis.
     `https://jne-pengajuan-production.up.railway.app`); boleh diisi setelah
     domain muncul di langkah 6 lalu redeploy
   - **Tidak perlu** set `PORT` manual — Railway otomatis menyuntikkan
     `PORT`, dan `src/config.js` sudah membaca `process.env.PORT`.

5. **Jalankan migrasi & seed** — cara termudah tanpa install CLI tambahan:
   dari terminal lokal yang sudah `railway login` & berada di folder
   `jne-backend`:
   ```bash
   railway link          # pilih project & service backend kamu
   railway run npm run migrate
   railway run npm run seed
   ```
   `railway run` menjalankan perintah dengan environment variables service
   kamu (termasuk `DATABASE_URL`) otomatis ter-inject.

6. **Generate domain publik:** service backend → tab *Settings* →
   *Networking* → *Generate Domain*. Railway akan memberi URL seperti
   `https://jne-pengajuan-production.up.railway.app` — itu sudah dashboard
   sekaligus API yang sama, siap dipakai tim dengan Kode Pengajuan Pembelian
   / Kode Operasional yang kamu set di langkah 4.

**Setelah live**, ganti kode akses secara berkala: ubah `ACCESS_CODE_*` di
tab *Variables*, lalu jalankan ulang `railway run npm run seed` — tidak
perlu redeploy penuh.

### Kalau perlu memisah frontend & backend

Kalau nanti kamu ingin frontend di-hosting terpisah (mis. Vercel/Netlify
untuk `public/index.html`) sementara backend tetap di Render:
- Hapus `app.use(express.static(...))` dan route `GET /` di `src/server.js`.
- Di `public/index.html`, ubah baris `const API_BASE = '';` menjadi URL
  penuh backend, mis. `const API_BASE = 'https://jne-pengajuan-api.onrender.com';`
- Tambahkan domain frontend ke `CORS_ORIGIN` di backend agar tidak diblokir CORS.

## Catatan keamanan untuk produksi

- Ganti `JWT_SECRET` dan kedua kode akses sebelum deploy; jangan pakai nilai
  contoh di `.env.example`.
- Jalankan di belakang HTTPS (lewat reverse proxy seperti Nginx, atau
  platform hosting yang menyediakan TLS otomatis).
- Pertimbangkan menambah audit log (siapa/role apa yang submit pengajuan apa,
  kapan) jika dibutuhkan untuk pertanggungjawaban internal — skema saat ini
  belum mencatat IP/device, hanya role.
- Rotasi kode akses secara berkala; jalankan ulang `npm run seed` dengan nilai
  env baru untuk mengganti hash di database tanpa downtime.
