// backend/config/db.js
const mysql = require('mysql2/promise');
const fs = require('fs');
const logger = require('../utils/logger');

const sslConfig = process.env.DB_SSL === 'true'
  ? { rejectUnauthorized: false } // Railway usa cert autofirmado en su MySQL interno
  : undefined;

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_MAX || 10),
  queueLimit: 0,
  charset: 'utf8mb4_unicode_ci',
  timezone: 'Z',
  ssl: sslConfig,
  namedPlaceholders: true
});

async function healthCheck() {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    logger.info('✅ MySQL conectado');
    return true;
  } catch (err) {
    logger.error({ err: err.message }, '❌ MySQL no disponible');
    return false;
  }
}

module.exports = { pool, healthCheck };