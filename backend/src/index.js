require('dotenv').config();

const db = require('./db');
const { createApp } = require('./app');

const port = Number(process.env.PORT) || 3000;
const app = createApp(db);

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Backend API listening on http://0.0.0.0:${port}`);
});

const shutdown = async () => {
  console.log('Shutting down backend server...');
  server.close(async () => {
    await db.pool.end();
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
