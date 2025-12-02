const app = require('./app');
const dotenv = require('dotenv');

dotenv.config();

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // Bind to all interfaces for external access

console.log('[Server] Starting server on', HOST + ':' + PORT);
app.listen(PORT, HOST, () => {
  console.log(`[Server] ✅ Server running on ${HOST}:${PORT}`);
  console.log(`[Server] Available at http://${HOST}:${PORT}`);
  console.log(`[Server] Admin API available at http://${HOST}:${PORT}/api/admin/physiotherapists`);
});