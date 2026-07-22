const express = require('express');
const { verifyToken } = require('../middleware/auth');
const sse = require('../realtime/sse');

const router = express.Router();

// GET /api/stream?token=<jwt>
// EventSource (browser) tidak bisa mengirim header Authorization, jadi token
// dikirim lewat query string di endpoint khusus ini. verifyToken sudah
// mendukung kedua cara (lihat middleware/auth.js).
router.get('/', verifyToken, (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();

  // Beritahu client role apa yang tersambung, dan kirim comment ping awal
  // supaya koneksi langsung dianggap "open" oleh browser.
  res.write(`: connected as ${req.auth.role}\n\n`);
  sse.addClient(res);

  // Jaga koneksi tetap hidup (beberapa proxy/load balancer memutus koneksi idle).
  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sse.removeClient(res);
  });
});

module.exports = router;
