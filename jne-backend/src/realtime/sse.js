// Broadcaster Server-Sent Events (SSE) sederhana, in-memory.
// Setiap client yang subscribe ke GET /api/stream akan menerima event baru
// (pengajuan:new, trader:new, pengajuan:reset) secara realtime tanpa polling.
//
// Catatan skala: implementasi ini menyimpan koneksi di memori proses Node
// yang sedang berjalan. Cukup untuk single-instance deployment. Jika nanti
// di-scale ke banyak instance/container, ganti dengan pub/sub eksternal
// (Redis pub/sub, misalnya) supaya event tersebar ke semua instance.

const clients = new Set();

function addClient(res) {
  clients.add(res);
}

function removeClient(res) {
  clients.delete(res);
}

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    res.write(payload);
  }
}

function clientCount() {
  return clients.size;
}

module.exports = { addClient, removeClient, broadcast, clientCount };
