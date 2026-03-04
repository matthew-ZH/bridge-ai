/**
 * API 路由 - OpenAI 兼容接口
 */

const express = require('express');
const axios = require('axios');
const router = express.Router();
const { authenticateApiKey } = require('../middleware/auth');
const { getDb } = require('../models/database');

/**
 * POST /api/v1/chat/completions
 * 统一聊天接口（OpenAI 兼容）
 */
router.post('/chat/completions', authenticateApiKey, async (req, res) => {
  const startTime = Date.now();
  const db = getDb();
  
  try {
    const { model, messages, temperature = 0.7, max_tokens = 2048 } = req.body;
    
    if (!model || !messages) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required fields: model, messages'
      });
    }

    // 查询模型配置
    const modelConfig = db.prepare(`
      SELECT * FROM models WHERE name = ? AND status = 'active'
    `).get(model);

    if (!modelConfig) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Model '${model}' not found or inactive`
      });
    }

    // 根据 provider 路由到不同服务
    let response;
    const requestBody = {
      model: getProviderModelName(modelConfig),
      messages,
      temperature,
      max_tokens
    };

    switch (modelConfig.provider) {
      case 'kimi':
        response = await callKimiAPI(modelConfig, requestBody);
        break;
      case 'glm':
        response = await callGLMAPI(modelConfig, requestBody);
        break;
      default:
        throw new Error(`Unknown provider: ${modelConfig.provider}`);
    }

    // 计算 token 使用量
    const usage = response.usage || {
      prompt_tokens: estimateTokens(messages),
      completion_tokens: estimateTokens([response.choices?.[0]?.message]),
      total_tokens: 0
    };
    usage.total_tokens = usage.prompt_tokens + usage.completion_tokens;

    // 记录请求日志
    const latency = Date.now() - startTime;
    db.prepare(`
      INSERT INTO request_logs (api_key_id, model, request_tokens, response_tokens, total_tokens, status, latency_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.apiKey.id,
      model,
      usage.prompt_tokens,
      usage.completion_tokens,
      usage.total_tokens,
      'success',
      latency
    );

    // 更新用量
    db.prepare(`
      UPDATE api_keys SET quota_used = quota_used + ? WHERE id = ?
    `).run(usage.total_tokens, req.apiKey.id);

    // 更新日用量统计
    const today = new Date().toISOString().split('T')[0];
    const cost = (usage.total_tokens / 1000) * modelConfig.price_per_1k_tokens;
    
    db.prepare(`
      INSERT INTO usage_stats (tenant_id, api_key_id, model, date, request_count, total_tokens, total_cost)
      VALUES (?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(tenant_id, api_key_id, model, date) 
      DO UPDATE SET 
        request_count = request_count + 1,
        total_tokens = total_tokens + ?,
        total_cost = total_cost + ?
    `).run(
      req.apiKey.tenant_id,
      req.apiKey.id,
      model,
      today,
      usage.total_tokens,
      cost,
      usage.total_tokens,
      cost
    );

    // 返回响应（添加 Bridge AI 标识）
    res.json({
      ...response,
      bridge_ai: {
        model: model,
        provider: modelConfig.provider,
        latency_ms: latency
      }
    });

  } catch (error) {
    console.error('API Error:', error);
    
    // 记录失败日志
    db.prepare(`
      INSERT INTO request_logs (api_key_id, model, status, latency_ms)
      VALUES (?, ?, ?, ?)
    `).run(req.apiKey.id, req.body.model, 'error', Date.now() - startTime);

    res.status(error.response?.status || 500).json({
      error: error.response?.data?.error?.type || 'API Error',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/models
 * 获取可用模型列表
 */
router.get('/models', authenticateApiKey, (req, res) => {
  const db = getDb();
  
  const models = db.prepare(`
    SELECT name, provider, price_per_1k_tokens, status
    FROM models
    WHERE status = 'active'
  `).all();

  res.json({
    data: models.map(m => ({
      id: m.name,
      object: 'model',
      created: Date.now(),
      owned_by: m.provider,
      pricing: {
        per_1k_tokens: m.price_per_1k_tokens
      }
    }))
  });
});

/**
 * GET /api/v1/usage
 * 查询用量统计
 */
router.get('/usage', authenticateApiKey, (req, res) => {
  const db = getDb();
  const { start, end } = req.query;
  
  const dateFilter = start && end 
    ? `AND date BETWEEN '${start}' AND '${end}'`
    : '';

  const usage = db.prepare(`
    SELECT 
      model,
      SUM(request_count) as total_requests,
      SUM(total_tokens) as total_tokens,
      SUM(total_cost) as total_cost
    FROM usage_stats
    WHERE api_key_id = ? ${dateFilter}
    GROUP BY model
  `).all(req.apiKey.id);

  const quota = {
    monthly_limit: req.apiKey.quota_monthly,
    used: req.apiKey.quota_used,
    remaining: req.apiKey.quota_monthly - req.apiKey.quota_used
  };

  res.json({
    usage,
    quota,
    period: { start, end }
  });
});

// 辅助函数
function getProviderModelName(modelConfig) {
  // 根据实际模型名映射到 provider 的模型名
  const mappings = {
    'kimi-chat': 'moonshot-v1-8k',
    'glm-4': 'glm-4',
    'glm-3-turbo': 'glm-3-turbo'
  };
  return mappings[modelConfig.name] || modelConfig.name;
}

async function callKimiAPI(modelConfig, body) {
  const response = await axios.post(modelConfig.endpoint, body, {
    headers: {
      'Authorization': `Bearer ${modelConfig.api_key}`,
      'Content-Type': 'application/json'
    },
    timeout: 60000
  });
  return response.data;
}

async function callGLMAPI(modelConfig, body) {
  const response = await axios.post(modelConfig.endpoint, body, {
    headers: {
      'Authorization': `Bearer ${modelConfig.api_key}`,
      'Content-Type': 'application/json'
    },
    timeout: 60000
  });
  return response.data;
}

function estimateTokens(messages) {
  // 简化的 token 估算（实际应该用 tiktoken）
  const text = JSON.stringify(messages);
  return Math.ceil(text.length / 4);
}

module.exports = router;
