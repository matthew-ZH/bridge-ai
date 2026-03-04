/**
 * 管理后台路由
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const { getDb } = require('../models/database');

/**
 * GET /dashboard/tenants
 * 获取租户列表
 */
router.get('/tenants', (req, res) => {
  const db = getDb();
  const tenants = db.prepare(`
    SELECT 
      id, name, email, company, status, created_at,
      (SELECT COUNT(*) FROM api_keys WHERE tenant_id = tenants.id) as api_key_count,
      (SELECT SUM(quota_used) FROM api_keys WHERE tenant_id = tenants.id) as total_usage
    FROM tenants
    ORDER BY created_at DESC
  `).all();

  res.json({ data: tenants });
});

/**
 * POST /dashboard/tenants
 * 创建新租户
 */
router.post('/tenants', (req, res) => {
  const db = getDb();
  const { name, email, company } = req.body;

  if (!name || !email) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Missing required fields: name, email'
    });
  }

  try {
    const result = db.prepare(`
      INSERT INTO tenants (name, email, company)
      VALUES (?, ?, ?)
    `).run(name, email, company || null);

    res.json({
      success: true,
      data: {
        id: result.lastInsertRowid,
        name,
        email,
        company
      }
    });
  } catch (error) {
    if (error.message.includes('UNIQUE')) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Email already exists'
      });
    }
    throw error;
  }
});

/**
 * GET /dashboard/api-keys
 * 获取 API Key 列表
 */
router.get('/api-keys', (req, res) => {
  const db = getDb();
  const { tenant_id } = req.query;

  const query = `
    SELECT 
      ak.id, ak.key, ak.name, ak.status, ak.rate_limit,
      ak.quota_monthly, ak.quota_used, ak.expires_at,
      ak.created_at, ak.last_used_at,
      t.name as tenant_name
    FROM api_keys ak
    JOIN tenants t ON ak.tenant_id = t.id
    ${tenant_id ? 'WHERE ak.tenant_id = ?' : ''}
    ORDER BY ak.created_at DESC
  `;

  const apiKeys = tenant_id 
    ? db.prepare(query).all(tenant_id)
    : db.prepare(query).all();

  res.json({ 
    data: apiKeys.map(k => ({
      ...k,
      quota_remaining: k.quota_monthly - k.quota_used,
      usage_percent: Math.round((k.quota_used / k.quota_monthly) * 100)
    }))
  });
});

/**
 * POST /dashboard/api-keys
 * 创建新的 API Key
 */
router.post('/api-keys', (req, res) => {
  const db = getDb();
  const { 
    tenant_id, 
    name, 
    quota_monthly = 10000,
    rate_limit = 100,
    expires_at 
  } = req.body;

  if (!tenant_id) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'tenant_id is required'
    });
  }

  // 验证租户存在
  const tenant = db.prepare('SELECT id FROM tenants WHERE id = ?').get(tenant_id);
  if (!tenant) {
    return res.status(404).json({
      error: 'Not Found',
      message: 'Tenant not found'
    });
  }

  // 生成 API Key
  const apiKey = `bridge_${uuidv4().replace(/-/g, '').substring(0, 24)}`;

  const result = db.prepare(`
    INSERT INTO api_keys (key, tenant_id, name, quota_monthly, rate_limit, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(apiKey, tenant_id, name || null, quota_monthly, rate_limit, expires_at || null);

  res.json({
    success: true,
    data: {
      id: result.lastInsertRowid,
      key: apiKey,
      tenant_id,
      name,
      quota_monthly,
      rate_limit,
      expires_at,
      created_at: new Date().toISOString()
    }
  });
});

/**
 * PATCH /dashboard/api-keys/:id
 * 更新 API Key
 */
router.patch('/api-keys/:id', (req, res) => {
  const db = getDb();
  const { id } = req.params;
  const { status, quota_monthly, rate_limit, expires_at } = req.body;

  const updates = [];
  const values = [];

  if (status !== undefined) {
    updates.push('status = ?');
    values.push(status);
  }
  if (quota_monthly !== undefined) {
    updates.push('quota_monthly = ?');
    values.push(quota_monthly);
  }
  if (rate_limit !== undefined) {
    updates.push('rate_limit = ?');
    values.push(rate_limit);
  }
  if (expires_at !== undefined) {
    updates.push('expires_at = ?');
    values.push(expires_at);
  }

  if (updates.length === 0) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'No fields to update'
    });
  }

  values.push(id);
  db.prepare(`UPDATE api_keys SET ${updates.join(', ')} WHERE id = ?`).run(...values);

  res.json({ success: true });
});

/**
 * DELETE /dashboard/api-keys/:id
 * 删除 API Key
 */
router.delete('/api-keys/:id', (req, res) => {
  const db = getDb();
  const { id } = req.params;

  db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);

  res.json({ success: true });
});

/**
 * GET /dashboard/billing
 * 获取账单统计
 */
router.get('/billing', (req, res) => {
  const db = getDb();
  const { tenant_id, start, end } = req.query;

  const dateFilter = start && end 
    ? `AND date BETWEEN '${start}' AND '${end}'`
    : '';

  const tenantFilter = tenant_id 
    ? `WHERE tenant_id = ${tenant_id} ${dateFilter ? 'AND' : ''} ${dateFilter}`
    : dateFilter;

  const billing = db.prepare(`
    SELECT 
      t.name as tenant_name,
      t.email as tenant_email,
      SUM(us.total_tokens) as total_tokens,
      SUM(us.total_cost) as total_cost,
      COUNT(DISTINCT us.date) as days_active
    FROM usage_stats us
    JOIN tenants t ON us.tenant_id = t.id
    ${tenantFilter || ''}
    GROUP BY us.tenant_id
    ORDER BY total_cost DESC
  `).all();

  res.json({ data: billing });
});

/**
 * GET /dashboard/models
 * 获取模型配置
 */
router.get('/models', (req, res) => {
  const db = getDb();
  const models = db.prepare(`
    SELECT id, name, provider, endpoint, status, price_per_1k_tokens, created_at
    FROM models
    ORDER BY provider, name
  `).all();

  res.json({ data: models });
});

module.exports = router;
