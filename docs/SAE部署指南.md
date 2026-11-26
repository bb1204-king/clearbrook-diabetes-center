# Clearbrook 系统 · 阿里云 SAE（中国香港）+ 公网 CLB 部署指南

> 方案：**SAE 中国香港地域 + 公网 CLB + 自定义域名 + HTTPS + NAS 持久化**。
> 香港地域不涉及 ICP 备案，但**不提供「HTTP 流量全托管」和默认三级域名**。
> 公网入口必须通过**公网 CLB** 实现，不要继续在创建页里找 HTTP 入口。
> 定位：课程公网演示，**只放虚构数据**，演示账号共用密码 `demo1234`。

---

## 0. 架构与前提

```text
Internet ── HTTPS（你的域名，DNS 指向 CLB）──► 公网 CLB（443/80）
                                                    │
                                                    ▼
                                          SAE 应用实例 8080
                                                    │
                                                    ▼
                                          NAS：/mnt/clearbrook-data
                                                └── clearbrook.db
```

需要准备：

- 阿里云账号（已实名），开通 SAE、NAS、CLB、SSL 证书服务
- 一个域名（约 ¥50–100/年，无需备案，因为服务器和 CLB 都在中国香港）
- **所有资源选同一地域：中国香港（cn-hongkong）**
- 应用实例数固定为 **1**，不要开弹性伸缩（SQLite 单写者）

费用构成：SAE 实例 + NAS + 公网 CLB。CLB 是这次绕开香港地域限制必须加的一层。

---

## 1. 本地生成部署包

```bash
py scripts/build_deploy_zip.py
```

产物：`dist/clearbrook-sae.zip`。ZIP 根目录直接包含：

```text
server.py  api.py  db.py  seed.py  security.py  schema.sql
requirements.txt  static/...
```

启动命令：

```bash
python server.py --host 0.0.0.0 --port 8080
```

---

## 2. VPC、交换机与 SAE 命名空间

1. 专有网络 VPC 控制台 → 地域选**中国香港** → 创建专有网络：
   - `clearbrook-vpc`，IPv4 `192.168.0.0/16`
   - **IPv6：不分配**
   - 同时创建交换机 `clearbrook-vswitch`，可用区 B，`192.168.0.0/24`
   - 安全组没有现成的就新建 `clearbrook-sg`，默认规则
2. 记下 VPC ID 和 vSwitch ID（NAS 挂载点要用）
3. SAE 控制台 → 地域中国香港 → 命名空间 → 创建：
   - 名称 `Clearbrook糖尿病中心`，ID `clearbrook`（创建后不可改）
   - VPC 选 `clearbrook-vpc`

---

## 3. 创建 NAS

1. NAS 控制台 → 地域中国香港 → 创建文件系统：
   - 通用型 / 容量型 / 按量付费 / 协议 **NFS**
   - 名称 `clearbrook-nas`
2. 添加挂载点：
   - VPC `clearbrook-vpc`，vSwitch `clearbrook-vswitch`（与应用同一可用区）
   - 权限组允许 `192.168.0.0/16` 读写
3. 记下挂载点地址

> 数据目录在 NAS 上，容器重启/重新部署不会丢；但 NFS 上不要用 WAL，见第 4 节。

---

## 4. 创建应用

SAE 应用列表 → 创建应用。**应用版本选「轻量版」**（极简 Web 托管，最便宜）。

| 配置项 | 值 |
|---|---|
| 应用名称 | `clearbrook` |
| 命名空间 | `clearbrook` / 中国香港 |
| 部署方式 | 代码包部署 → 上传 `dist/clearbrook-sae.zip` |
| 技术栈 | Python 3.9 / 3.10+ |
| 启动命令 | `python server.py --host 0.0.0.0 --port 8080` |
| 单实例规格 | 0.5 vCPU / 1 GiB |
| 实例数 | **固定 1** |
| vSwitch / 可用区 | 与 NAS 挂载点同一可用区 |

### 4.1 高级设置

**持久化存储**：

```text
NAS 文件系统：clearbrook-nas
挂载源：<<你的挂载点>>
挂载目录：/
容器路径：/mnt/clearbrook-data
权限：读写
```

**环境变量**：

```text
CLEARBROOK_DATA_DIR=/mnt/clearbrook-data
CLEARBROOK_JOURNAL_MODE=DELETE
CLEARBROOK_COOKIE_SECURE=0
TZ=Asia/Shanghai
PYTHONUNBUFFERED=1
```

**健康检查**：HTTP GET `/`，端口 8080，期望 200。

**应用出/入公网访问设置**：保持关闭。**不要**勾选 NAT 网关或绑定弹性公网 IP；入口由 CLB 负责，出口我们不需要。

> 当前创建页没有「HTTP 流量全托管」是正常的：香港地域不提供该能力，默认域名也不存在。配置完上面的内容直接创建即可，下一步用 CLB 暴露公网。

创建后等待实例数变为 **1/1**，在日志里应能看到：

```text
Demo database seeded.
Clearbrook CDC is running at http://0.0.0.0:8080
```

---

## 5. 添加公网 CLB（关键步骤）

1. 进入应用 → 基础信息 → 应用访问设置 → **基于 CLB 访问**
2. 单击 **添加 CLB 访问**
3. 选择 **新建 CLB 实例**（公网），地域中国香港，按量付费
4. 协议配置：
   - 协议：**HTTP**
   - 监听端口：**80**
   - 容器端口：**8080**
5. 确定，等待 CLB 创建并绑定完成
6. 在「公网访问地址」区域拿到 **CLB 公网 IP**

测试：

```text
浏览器打开 http://<CLB 公网 IP>/
```

- 能打开首页、`admin / demo1234` 能登录 → 应用和 CLB 通了
- 新建患者、建预约 → 验证写操作
- 重启 SAE 实例后数据还在 → 验证 NAS

> 监听配置请尽量在 SAE 侧管理，不要直接去 CLB 控制台改监听器，避免被 SAE 覆盖。
> 如果 CLB 健康检查失败：确认应用监听 8080、安全组允许 VPC 网段访问 8080、健康检查路径为 `/`。

CLB 会产生额外费用（实例 + 公网带宽/流量），演示期间大约 ¥20–50/月，以控制台账单为准。

---

## 6. 绑定自己的域名并启用 HTTPS

前置：域名已注册（信息模板审核通过）。

1. **DNS 解析**：在域名解析里添加记录
   - 记录类型：`A`
   - 主机记录：`clearbrook`（或你想要的子域名）
   - 记录值：第 5 步的 **CLB 公网 IP**
   - TTL：600
2. **申请证书**：阿里云数字证书管理服务 → 申请免费 DV 证书（约 3 个月），域名验证选 DNS，验证通过后签发
3. **加 HTTPS 监听**：
   - 回到 SAE → 应用访问设置 → 基于 CLB 访问 → 编辑/添加监听
   - 协议 **HTTPS**，监听端口 **443**，容器端口 **8080**
   - SSL 证书选择刚签发的证书
   - 保留 HTTP 80 监听也可以，后续可做跳转
4. **改 Cookie**：环境变量 `CLEARBROOK_COOKIE_SECURE` 改为 `1`，重新部署
5. 验证：
   - `https://clearbrook.你的域名/` 证书有效
   - 登录、写操作正常
   - 开发者工具里 Cookie 带 `Secure`

> CLB 在中国香港，域名一般不需要 ICP。如果控制台对证书或域名提示备案要求，以实际提示为准，可能是该入口按大陆规则校验；遇到这种情况告诉我，再调整接入方式。
> 免费证书到期前记得重新申请并替换，否则 HTTPS 会报证书错误。

---

## 7. 验收清单

- [ ] `https://clearbrook.你的域名/` 能打开，证书有效
- [ ] `admin / demo1234` 等四个账号能登录
- [ ] 新建/编辑患者、创建预约正常
- [ ] Cookie 带 `Secure`、`HttpOnly`
- [ ] 手机 4G 网络访问正常
- [ ] SAE 重启实例后，登录和数据仍在
- [ ] 页面时间与北京时间一致

---

## 8. 运维

### 8.1 发布更新

本地改代码 → `py scripts/build_deploy_zip.py` → SAE 部署应用上传新 ZIP。NAS 数据不受影响。

### 8.2 备份

优先用 NAS 快照策略。也可以在 SAE Webshell 手动备份：

```bash
python -c "import sqlite3,os; os.makedirs('/mnt/clearbrook-data/backup', exist_ok=True); s=sqlite3.connect('/mnt/clearbrook-data/clearbrook.db'); d=sqlite3.connect('/mnt/clearbrook-data/backup/clearbrook-backup.db'); s.backup(d); d.close(); s.close(); print('backup ok')"
```

### 8.3 重置演示数据

把 `CLEARBROOK_DATA_DIR` 换成一个新目录（如 `/mnt/clearbrook-data/demo-2026-11`），重新部署，系统会自动重新灌演示数据。

### 8.4 日志

应用日志输出到实例日志；需要长期保留可开 SLS。

---

## 9. 成本估算

| 项目 | 估算 |
|---|---|
| SAE 实例（0.5C/1G，固定 1 台） | 约 ¥40–70/月 |
| NAS（用量很小） | 约 ¥1–5/月 |
| 公网 CLB（实例 + 流量） | 约 ¥20–50/月 |
| 域名 | 约 ¥50–100/年 |
| SSL 免费证书 | ¥0 |
| **合计** | **约 ¥80–130/月** |

---

## 10. 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 创建页找不到「HTTP 流量全托管」/ 默认域名 | 香港地域不提供该能力 | 正常，用第 5 节公网 CLB |
| CLB 返回 502/504 | 应用没在 8080 监听或启动失败 | 看实例日志，检查启动命令和环境变量 |
| CLB 健康检查失败 | 安全组/端口/路径不对 | 安全组放行 VPC 网段 8080，健康检查用 `/` |
| 登录成功又跳回登录页 | 用 HTTP 访问时 Secure Cookie 不生效；或浏览器缓存了旧 `app.js` | 使用 `https://` 并强制刷新；当前版本已改用 Bearer Token + 前端强制 HTTPS |
| 写操作 403「跨站请求被拒绝」 | Host/Origin 不一致 | 用域名访问；确认 CLB 透传 Host |
| 数据库 locked / disk I/O | NAS 上启用了 WAL | `CLEARBROOK_JOURNAL_MODE=DELETE` |
| 重启后数据丢失 | 没写到 NAS | 检查 `CLEARBROOK_DATA_DIR` 和挂载 |
| 时间差 8 小时 | 容器时区 UTC | `TZ=Asia/Shanghai` |
| 证书错误 | 证书域名不匹配或过期 | 重新申请并替换证书 |

---

## 11. 风险边界

- 这是课程演示原型：无审计、加密、等保措施；**只放虚构数据**，绝不录入真实患者信息。
- SQLite on NFS 不是生产级方案：单实例 + `DELETE` 日志模式 + 定期备份，够课程演示。
- 演示账号密码公开，任何人拿到网址都有 admin 权限。
- CLB、SAE、NAS 按量计费，演示结束后记得释放资源，避免持续扣费。
