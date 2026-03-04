# Bridge AI - AI 算力出海平台

## 项目概述

Bridge AI 是一个面向海外开发者的 AI 算力托管平台，通过阿里云 AI 网关托管国内主流 AI 模型（Kimi、GLM 等），提供多租户 API 服务。

## 核心功能

- ✅ 多租户管理
- ✅ API Key 申请与管理
- ✅ 模型路由（Kimi、GLM、Qwen 等）
- ✅ 用量统计与计费
- ✅ 速率限制与配额管理

## 技术栈

- **后端**: Node.js + Express
- **数据库**: SQLite (原型) / PostgreSQL (生产)
- **前端**: HTML + TailwindCSS (原型)
- **部署**: 阿里云 API 网关 + 函数计算

## 快速开始

```bash
# 安装依赖
npm install

# 启动服务
npm run dev
```

访问 http://localhost:3000

## 项目结构

```
bridge-ai/
├── src/
│   ├── server.js          # 主服务器
│   ├── routes/
│   │   ├── api.js         # API 路由
│   │   ├── dashboard.js   # 管理后台
│   │   └── gateway.js     # AI 网关代理
│   ├── middleware/
│   │   ├── auth.js        # API Key 认证
│   │   └── rateLimit.js   # 速率限制
│   ├── models/
│   │   └── database.js    # 数据库操作
│   └── services/
│       ├── kimi.js        # Kimi 模型适配
│       ├── glm.js         # GLM 模型适配
│       └── billing.js     # 计费服务
├── public/                # 前端静态文件
├── config/                # 配置文件
└── package.json
```

## API 端点

| 端点 | 方法 | 描述 |
|------|------|------|
| `/api/v1/chat/completions` | POST | 统一聊天接口 |
| `/api/v1/models` | GET | 获取可用模型列表 |
| `/api/v1/usage` | GET | 查询用量统计 |
| `/dashboard/api-keys` | GET/POST | API Key 管理 |
| `/dashboard/billing` | GET | 账单查询 |

## 阿里云部署

详见 `docs/deployment.md`
