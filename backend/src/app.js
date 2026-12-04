const express = require('express');
const cors = require('cors');
const path = require('node:path');
const { registerAuthRoutes } = require('./auth');
const { registerAdminRoutes } = require('./admin');
const { registerQuizRoutes } = require('./quiz');

const ANIMAL_COLUMNS = `id, name, species, breed, age, gender, size, neutered,
  vaccine_status, photo_url, monthly_cost, personality, status, description, created_at`;

// 動物編號只接受正整數字串（"1"、"42"），"abc"、"0"、"-1"、"1.5" 一律視為不存在
const ANIMAL_ID_PATTERN = /^[1-9]\d*$/;

/**
 * 建立 Express app。db 由外部注入（正式環境用 ./db，測試用假的 db），
 * 只需要提供 query(sql, params) 方法。
 */
function createApp(db, { uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads') } = {}) {
  const app = express();

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
    })
  );
  app.use(express.json());

  app.get('/api/health', async (_req, res) => {
    try {
      const result = await db.query('SELECT NOW() AS now');
      res.json({
        status: 'ok',
        service: 'animal-adoption-backend',
        database: 'connected',
        timestamp: result.rows[0].now,
      });
    } catch (error) {
      console.error('Database health check failed:', error.message);
      res.status(500).json({
        status: 'error',
        service: 'animal-adoption-backend',
        database: 'disconnected',
        message: error.message,
      });
    }
  });

  // 清單不列出已下架（removed）的動物
  app.get('/api/animals', async (_req, res) => {
    try {
      const result = await db.query(
        `SELECT ${ANIMAL_COLUMNS}
         FROM animals
         WHERE status <> 'removed'
         ORDER BY id ASC`
      );
      res.json({
        count: result.rowCount,
        data: result.rows,
      });
    } catch (error) {
      console.error('Failed to fetch animals:', error.message);
      res.status(500).json({
        error: 'Failed to load animals from database',
      });
    }
  });

  // 單筆動物詳細資料；已下架（removed）目前比照「不存在」回 404
  app.get('/api/animals/:id', async (req, res) => {
    const { id } = req.params;
    if (!ANIMAL_ID_PATTERN.test(id)) {
      return res.status(404).json({ error: 'ANIMAL_NOT_FOUND' });
    }

    try {
      const result = await db.query(
        `SELECT ${ANIMAL_COLUMNS}
         FROM animals
         WHERE id = $1 AND status <> 'removed'`,
        [Number(id)]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'ANIMAL_NOT_FOUND' });
      }
      return res.json({ data: result.rows[0] });
    } catch (error) {
      console.error('Failed to fetch animal:', error.message);
      return res.status(500).json({
        error: 'Failed to load animal from database',
      });
    }
  });

  // 推薦（Story 3 會在此加上配對邏輯）：只推薦待領養的動物，已被領養與已下架都不出現
  app.get('/api/recommendations', async (_req, res) => {
    try {
      const result = await db.query(
        `SELECT ${ANIMAL_COLUMNS}
         FROM animals
         WHERE status = 'available'
         ORDER BY id ASC`
      );
      res.json({ count: result.rowCount, data: result.rows });
    } catch (error) {
      console.error('Failed to fetch recommendations:', error.message);
      res.status(500).json({ error: 'Failed to load recommendations' });
    }
  });

  registerAuthRoutes(app, db);
  registerAdminRoutes(app, db, { uploadDir });
  registerQuizRoutes(app, db);
  return app;
}

module.exports = { createApp };
