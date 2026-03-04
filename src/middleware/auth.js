/**
 * API Key 认证中间件
 */

const { getDb } = require('../models/database');

/**
 * 验证 API Key
 */
function authenticateApiKey(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing or invalid Authorization header. Use: Bearer <api_key>'
    });
  }

  const apiKey = authHeader.substring(7); // 移除 'Bearer ' 前缀
  const db = getDb();

  // 查询 API Key
  const keyRecord = db.prepare(`
    SELECT 
      ak.*,
      t.name as tenant_name,
      t.email as tenant_email
    FROM api_keys ak
    JOIN tenants t ON ak.tenant_id = t.id
    WHERE ak.key = ? AND ak.status = 'active'
  `).get(apiKey);

  if (!keyRecord) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid or inactive API key'
    });
  }

  // 检查过期
  if (keyRecord.expires_at && new Date(keyRecord.expires_at) < new Date()) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'API key has expired'
    });
  }

  // 检查配额
  if (keyRecord.quota_used >= keyRecord.quota_monthly) {
    return res.status(429).json({
      error: 'Quota Exceeded',
      message: 'Monthly quota exceeded. Please upgrade your plan.'
    });
  }

  // 附加到请求对象
  req.apiKey = keyRecord;
  
  // 更新最后使用时间
  db.prepare('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(keyRecord.id);

  next();
}

/**
 * 可选的 API Key 认证（不强制）
 */
function optionalApiKeyAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const apiKey = authHeader.substring(7);
    const db = getDb();

    const keyRecord = db.prepare(`
      SELECT ak.*, t.name as tenant_name
      FROM api_keys ak
      JOIN tenants t ON ak.tenant_id = t.id
      WHERE ak.key = ? AND ak.status = 'active'
    `).get(apiKey);

    if (keyRecord) {
      req.apiKey = keyRecord;
    }
  }

  next();
}

module.exports = {
  authenticateApiKey,
  optionalApiKeyAuth
};
