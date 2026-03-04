#!/bin/bash
# Bridge AI API 测试脚本

API_URL="${API_URL:-http://localhost:3000}"
API_KEY="${API_KEY:-bridge_test_key}"

echo "🌉 Bridge AI API 测试"
echo "======================"
echo "API URL: $API_URL"
echo ""

# 健康检查
echo "🏥 健康检查..."
curl -s "$API_URL/health" | jq .
echo ""

# 获取模型列表
echo "🤖 获取模型列表..."
curl -s "$API_URL/api/v1/models" \
  -H "Authorization: Bearer $API_KEY" | jq .
echo ""

# 测试 Kimi 聊天
echo "💬 测试 Kimi 聊天..."
curl -s "$API_URL/api/v1/chat/completions" \
  -X POST \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "kimi-chat",
    "messages": [
      {"role": "user", "content": "你好，请介绍一下你自己"}
    ]
  }' | jq '.choices[0].message.content'
echo ""

# 测试 GLM 聊天
echo "🧠 测试 GLM 聊天..."
curl -s "$API_URL/api/v1/chat/completions" \
  -X POST \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "glm-4",
    "messages": [
      {"role": "user", "content": "Hello!"}
    ]
  }' | jq '.choices[0].message.content'
echo ""

# 查询用量
echo "📊 查询用量..."
curl -s "$API_URL/api/v1/usage" \
  -H "Authorization: Bearer $API_KEY" | jq .
echo ""

echo "✅ 测试完成!"
