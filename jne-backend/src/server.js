const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');

const authRoutes = require('./routes/auth.routes');
const tradersRoutes = require('./routes/traders.routes');
const pengajuanRoutes = require('./routes/pengajuan.routes');
const streamRoutes = require('./routes/stream.routes');

const app = express();

// Halaman ini closed-access, jadi selain header keamanan standar, kita juga
// tegaskan noindex lewat header X-Robots-Tag untuk setiap response.
// contentSecurityPolicy dimatikan di helmet karena frontend memakai inline
// <script>/<style> dan CDN eksternal (Google Fonts, Chart.js) — kalau perlu
// diperketat nanti, ganti dengan CSP kustom yang mengizinkan domain tersebut.
app.use(helmet({ contentSecurityPolicy: false }));
app.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
});

app.use(
  cors({
    origin: config.corsOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'jne-pengajuan-backend', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/traders', tradersRoutes);
app.use('/api/pengajuan', pengajuanRoutes);
app.use('/api/stream', streamRoutes);

// ---------------------------------------------------------------------------
// Frontend statis (public/index.html) disajikan dari server yang sama, jadi
// frontend + backend deploy sebagai SATU service, satu origin, tanpa CORS.
// ---------------------------------------------------------------------------
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// 404 handler (untuk request /api/* yang tidak cocok route manapun)
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
});

// Error handler terakhir (menangkap error tak terduga dari route manapun)
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

app.listen(config.port, () => {
  console.log(`JNE Pengajuan Backend berjalan di port ${config.port} (${config.nodeEnv})`);
});
