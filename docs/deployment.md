# Bridge AI - 阿里云部署指南

## 架构概览

```
海外开发者 → 阿里云 API 网关 → 函数计算 (Bridge AI) → 国内 AI 服务
                                    ↓
                              RDS PostgreSQL
```

## 前置准备

### 1. 阿里云账号准备

- 注册阿里云国际站 (alibabacloud.com)
- 完成企业认证（如需更高配额）
- 开通以下服务：
  - API 网关
  - 函数计算 FC
  - RDS PostgreSQL（或 Serverless 版）

### 2. 国内 AI 服务账号

- **月之暗面 (Kimi)**: https://platform.moonshot.cn/
- **智谱 AI (GLM)**: https://open.bigmodel.cn/
- **阿里云 (Qwen)**: https://dashscope.console.aliyun.com/

## 部署步骤

### 步骤 1: 数据库部署

#### 方案 A: RDS PostgreSQL（推荐生产环境）

```bash
# 创建 RDS 实例
- 选择 PostgreSQL 14+
- 实例规格：2 核 4GB 起步
- 存储：50GB SSD
- 网络：VPC 内网

# 创建数据库
CREATE DATABASE bridge_ai;
CREATE USER bridge_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE bridge_ai TO bridge_user;
```

#### 方案 B: SQLite（原型/测试）

```bash
# 使用内置 SQLite，无需额外配置
# 数据文件存储在 ./data/bridge-ai.db
```

### 步骤 2: 函数计算部署

#### 2.1 准备部署包

```bash
cd bridge-ai

# 安装依赖
npm install --production

# 创建部署包
zip -r bridge-ai.zip . \
  -x "*.git*" \
  -x "*.md" \
  -x "node_modules/.cache/*"
```

#### 2.2 配置环境变量

在函数计算控制台配置：

```
NODE_ENV=production
DATABASE_URL=postgresql://bridge_user:password@host:5432/bridge_ai

# AI 服务配置
KIMI_API_KEY=your_kimi_key
GLM_API_KEY=your_glm_key
QWEN_API_KEY=your_qwen_key

# 管理员配置
ADMIN_EMAIL=admin@bridge.ai
ADMIN_PASSWORD=secure_password_here
```

#### 2.3 创建函数

```bash
# 使用阿里云 CLI
aliyun fc function create \
  --service-name bridge-ai \
  --function-name api-server \
  --runtime nodejs18 \
  --handler src/server.handler \
  --code-dir . \
  --environment-variables '{"NODE_ENV":"production"}'
```

### 步骤 3: API 网关配置

#### 3.1 创建 API 组

```bash
aliyun apigateway CreateApiGroup \
  --GroupName "Bridge AI API" \
  --Description "AI 算力出海平台"
```

#### 3.2 创建 API

创建以下 API 路径：

| 路径 | 方法 | 后端 |
|------|------|------|
| /v1/chat/completions | POST | 函数计算 |
| /v1/models | GET | 函数计算 |
| /v1/usage | GET | 函数计算 |
| /health | GET | 函数计算 |

#### 3.3 配置域名和 SSL

```bash
# 绑定自定义域名
aliyun apigateway CreateDomain \
  --DomainName "api.bridge.ai" \
  --CertificateId "your_cert_id"

# 配置 CNAME
# api.bridge.ai CNAME <gateway-endpoint>.apigateway.cn-hangzhou.aliyuncs.com
```

### 步骤 4: 前端部署

#### 方案 A: OSS 静态托管

```bash
# 创建 OSS Bucket
aliyun oss mb oss://bridge-ai-web

# 上传文件
aliyun oss cp public/ oss://bridge-ai-web/ -r

# 配置静态网站托管
aliyun oss website oss://bridge-ai-web --index index.html
```

#### 方案 B: 函数计算 + Express

使用现有的 Express 静态文件服务即可。

## 监控与告警

### CloudMonitor 配置

```bash
# 创建监控项
- API 调用次数
- 错误率
- 平均延迟
- 函数执行时间

# 配置告警
- 错误率 > 5% → 发送邮件/短信
- 延迟 > 5s → 发送通知
- 配额使用 > 80% → 提醒扩容
```

### 日志服务 SLS

```bash
# 开启函数计算日志
aliyun fc service update \
  --service-name bridge-ai \
  --log-project bridge-ai-logs \
  --log-store api-logs
```

## 成本估算

| 服务 | 规格 | 月费用 (USD) |
|------|------|--------------|
| API 网关 | 按量付费 | ~$50 |
| 函数计算 | 2GB, 100 万次调用 | ~$100 |
| RDS PostgreSQL | 2 核 4GB | ~$80 |
| OSS | 10GB 存储 | ~$5 |
| **总计** | | **~$235/月** |

## 安全建议

1. **API 认证**: 强制 API Key 认证
2. **速率限制**: 每个 Key 限制 100 请求/分钟
3. **IP 白名单**: 可选配置可信 IP
4. **HTTPS**: 强制 SSL 加密
5. **数据加密**: 敏感数据加密存储
6. **定期轮换**: API Key 和管理员密码定期更换

## 故障排查

### 常见问题

**Q: API 调用超时**
- 检查国内 AI 服务状态
- 增加函数计算超时时间（默认 60s）
- 配置重试机制

**Q: 数据库连接失败**
- 检查 RDS 白名单（允许函数计算 VPC）
- 验证连接字符串
- 检查数据库负载

**Q: 海外访问慢**
- 启用阿里云全球加速 GA
- 配置 CDN 缓存静态资源
- 考虑多区域部署

## 下一步

- [ ] 配置自动扩缩容
- [ ] 添加多区域冗余
- [ ] 集成支付系统
- [ ] 完善监控告警
- [ ] 编写 SDK 和文档

---

有问题？联系 support@bridge.ai 🌉
