/**
 * 数据库模块 - SQLite (原型)
 * 生产环境可替换为 PostgreSQL
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '../../data/bridge-ai.db');

let db = null;

/**
 * 初始化数据库
 */
function initDatabase() {
  // 确保数据目录存在
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');

  createTables();
  console.log('✅ 数据库初始化完成');
}

/**
 * 创建数据表
 */
function createTables() {
  // 租户表
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      company TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // API Keys 表
  db.exec(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      tenant_id INTEGER NOT NULL,
      name TEXT,
      status TEXT DEFAULT 'active',
      rate_limit INTEGER DEFAULT 100,
      quota_monthly INTEGER DEFAULT 10000,
      quota_used INTEGER DEFAULT 0,
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_used_at DATETIME,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id)
    )
  `);

  // 模型配置表
  db.exec(`
    CREATE TABLE IF NOT EXISTS models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      provider TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      api_key TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      price_per_1k_tokens REAL DEFAULT 0.01,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 请求日志表
  db.exec(`
    CREATE TABLE IF NOT EXISTS request_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      api_key_id INTEGER NOT NULL,
      model TEXT NOT NULL,
      request_tokens INTEGER,
      response_tokens INTEGER,
      total_tokens INTEGER,
      status TEXT,
      latency_ms INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id)
    )
  `);

  // 用量统计表
  db.exec(`
    CREATE TABLE IF NOT EXISTS usage_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      api_key_id INTEGER NOT NULL,
      model TEXT NOT NULL,
      date DATE NOT NULL,
      request_count INTEGER DEFAULT 0,
      total_tokens INTEGER DEFAULT 0,
      total_cost REAL DEFAULT 0,
      UNIQUE(tenant_id, api_key_id, model, date),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id)
    )
  `);

  // 创建索引
  db.exec(`CREATE INDEX IF NOT EXISTS idx_api_keys_tenant ON api_keys(tenant_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_api_keys_key ON api_keys(key)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_request_logs_api_key ON request_logs(api_key_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_request_logs_created ON request_logs(created_at)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_usage_stats_date ON usage_stats(date)`);

  // 插入默认模型配置
  const modelCount = db.prepare('SELECT COUNT(*) as count FROM models').get();
  if (modelCount.count === 0) {
    db.exec(`
      INSERT INTO models (name, provider, endpoint, api_key, price_per_1k_tokens) VALUES
        ('kimi-chat', 'kimi', 'https://api.moonshot.cn/v1/chat/completions', '${process.env.KIMI_API_KEY || ''}', 0.012),
        ('glm-4', 'glm', 'https://open.bigmodel.cn/api/paas/v4/chat/completions', '${process.env.GLM_API_KEY || ''}', 0.01),
        ('glm-3-turbo', 'glm', 'https://open.bigmodel.cn/api/paas/v4/chat/completions', '${process.env.GLM_API_KEY || ''}', 0.005)
    `);
  }
}

/**
 * 获取数据库实例
 */
function getDb() {
  if (!db) {
    initDatabase();
  }
  return db;
}

/**
 * 关闭数据库
 */
function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  closeDatabase
};
