/**
 * AI 网关代理路由
 * 用于阿里云 API 网关部署
 */

const express = require('express');
const router = express.Router();

/**
 * GET /gateway/health
 * 网关健康检查
 */
router.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Bridge AI Gateway',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

/**
 * GET /gateway/status
 * 服务状态
 */
router.get('/status', (req, res) => {
  const { getDb } = require('../models/database');
  const db = getDb();

  const stats = {
    tenants: db.prepare('SELECT COUNT(*) as count FROM tenants').get().count,
    api_keys: db.prepare('SELECT COUNT(*) as count FROM api_keys').get().count,
    models: db.prepare("SELECT COUNT(*) as count FROM models WHERE status = 'active'").get().count,
    requests_today: db.prepare(`
      SELECT COUNT(*) as count FROM request_logs 
      WHERE DATE(created_at) = DATE('now')
    `).get().count
  };

  res.json({ stats });
});

module.exports = router;
