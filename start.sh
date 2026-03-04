#!/bin/bash
# Bridge AI 快速启动脚本

set -e

echo "🌉 Bridge AI - 快速启动"
echo "========================"

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 需要安装 Node.js (v18+)"
    exit 1
fi

echo "✅ Node.js: $(node -v)"

# 安装依赖
echo "📦 安装依赖..."
npm install

# 创建数据目录
mkdir -p data

# 复制环境配置
if [ ! -f .env ]; then
    echo "📝 创建环境配置..."
    cp .env.example .env
    echo "⚠️  请编辑 .env 文件配置 API 密钥"
fi

# 启动服务
echo "🚀 启动服务..."
npm run dev
