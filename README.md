# Clearbrook 糖尿病中心信息管理系统（Web + 小程序）

基于 Ivey 案例《Clearbrook 糖尿病中心：数据库设计》的情景与数据需求实现的一套可运行 Web 系统，并配套一个患者端微信小程序。系统把患者档案、CDE、预约、诊室资源、血糖、营养、胰岛素、并发症和跨中心共享放在同一个关系型数据模型中，覆盖原作业需求中的 UC-01 ～ UC-12。

- **技术栈**：Python 标准库 + SQLite + 原生 HTML/CSS/JavaScript；小程序为原生 + 微信云开发
- **依赖**：无第三方 Python/npm 依赖
- **运行方式**：本机启动；线上演示：<https://clearbrook.suishoufu.com/>
- **配套小程序**：患者端微信小程序，源码在 [miniprogram/](miniprogram/README.md)
- **界面语言**：中文，自适应桌面与手机，支持深色模式

![临床总览](docs/screenshots/02-dashboard.png)

## 线上演示

- **地址**：<https://clearbrook.suishoufu.com/>
- **部署**：阿里云 SAE 中国香港（轻量版，0.5C/1G 固定 1 实例）+ 公网 CLB + NAS 持久化 + 自定义域名 HTTPS
- **验收**：2026-11-25 完成四角色登录、Token/Cookie 会话、读写与权限隔离检查，线上冒烟测试 **61 passed, 0 failed**；详见 [docs/线上验收报告.md](docs/线上验收报告.md)

## 项目亮点

| 亮点 | 说明 |
|---|---|
| 用例全覆盖 | 覆盖作业要求的 UC-01～UC-12，包含临床数据、预约、诊室资源与跨中心共享 |
| 约束下沉数据库 | 15 张表，复合主键、复合外键、CHECK、唯一索引与触发器共同保证数据规则 |
| 预约自动分诊室 | 按中心、座位数、教育资源类型筛选，自动排除时段冲突，并防止 CDE/患者重复预约 |
| 四角色最小权限 | 管理员 / 接待员 / CDE / 患者，后端接口级校验，不只是隐藏菜单 |
| 零依赖、易复现 | Python 标准库 + SQLite + 原生前端，无第三方依赖、无构建步骤 |
| 双会话兼容 | Web 端 Bearer Token + Secure Cookie，兼顾浏览器限制与后续小程序扩展 |
| 真实验收 | 61 项端到端测试，本地与线上均全部通过；GitHub Actions 自动执行 |
| 可上线演示 | 阿里云 SAE 中国香港 + 公网 CLB + NAS + 自定义域名 HTTPS，香港免 ICP |
| 文档齐全 | 演示脚本、系统设计、UML、数据库、接口、答辩问答、部署与验收报告 |

## 文档导航

- [文档索引](docs/README.md)
- [现场演示脚本（8–10 分钟）](docs/演示脚本.md)
- [系统设计说明](docs/系统设计说明.md)
- [需求与设计图（UML）](docs/需求与设计图.md)
- [数据库设计](docs/数据库设计.md)
- [接口设计](docs/接口设计.md)
- [线上验收报告](docs/线上验收报告.md)
- [SAE 部署指南](docs/SAE部署指南.md)
- [答辩问答](docs/答辩问答.md)
- [全部界面截图](docs/screenshots/README.md)
- [微信小程序（患者端）](miniprogram/README.md)

## 系统架构

```mermaid
flowchart LR
    U[浏览器 / 手机] -->|HTTPS| CLB[公网 CLB]
    CLB --> SAE[SAE 中国香港<br/>Python 应用 :8080]
    SAE --> NAS[(NAS · SQLite)]
```

更完整的应用架构、部署架构与设计取舍见 [系统设计说明](docs/系统设计说明.md)。

## 微信小程序（患者端）

同一课程项目还包含一个患者端微信小程序，源码在 [miniprogram/](miniprogram/README.md)：

- 原生小程序 + 微信云开发云函数代理，不需要配置服务器域名或域名 ICP
- 体验版演示账号：`patient01 / demo1234`
- 体验版二维码有效期至 **2026-12-03**，过期后在小程序后台重新生成
- 定位为个人健康记录工具，只使用虚构数据，不提供诊断、治疗或用药建议

<img src="miniprogram/docs/体验版二维码.png" alt="小程序体验版二维码" width="280">

> 扫码后如提示无体验权限，请点「申请体验」，管理员在微信「服务通知」中通过后重新扫码。

```mermaid
flowchart LR
    MP[微信小程序] -->|wx.cloud.callFunction| CF[微信云开发云函数 api]
    CF -->|HTTPS| WEB[Clearbrook Web API]
```

---

## 1. 快速开始

要求：Python 3.10 或更高版本（已在 Python 3.14 / Windows 11 上验证）。

在包含 `server.py` 的目录（本仓库根目录）中运行：

```bash
py server.py
```

或直接双击 `run.bat`。然后打开：

```text
http://127.0.0.1:8000
```

首次启动会自动创建 `data/clearbrook.db`，并生成以**当前日期为基准**的演示数据，因此仪表盘打开后就有最近 30/90 天的趋势可看。

### 重置演示数据

```bash
py server.py --reset-demo
```

也可以在停止服务后删除 `data/clearbrook.db` 再启动。注意：`--reset-demo` 会删除全部演示期间新增的数据。

### 端口与监听地址

```bash
py server.py --host 127.0.0.1 --port 8000
```

本机默认只监听 `127.0.0.1`。公网演示的部署方式和安全边界见 `docs/SAE部署指南.md`；线上环境只使用虚构演示数据。

### 部署到公网（阿里云 SAE）

完整步骤见 [docs/SAE部署指南.md](docs/SAE部署指南.md)：SAE 中国香港地域 + 公网 CLB + 自定义域名（免备案）+ NAS 持久化 + 单实例。
部署包通过 `py scripts/build_deploy_zip.py` 生成到 `dist/clearbrook-sae.zip`。

---

## 2. 演示账号

所有演示账号密码均为 `demo1234`，登录页可点击演示账号按钮自动填入。

| 角色 | 用户名 | 能看到什么 |
|---|---|---|
| 系统管理员 | `admin` | 全部临床与运营视图、CDE/中心/诊室/资源基础数据 |
| 接待员 | `reception` | 前台概览、患者档案（不含临床数据）、预约管理 |
| 认证糖尿病教育师（CDE） | `cde01` | 患者临床档案、血糖/营养/胰岛素/并发症、血糖分析、本人预约 |
| 患者 | `patient01` | 本人概览、血糖分析、本人预约；可自助录入血糖/营养/胰岛素 |

---

## 3. 功能地图

| 用例 | 系统落点 | 关键能力 |
|---|---|---|
| UC-01 维护患者信息 | 「患者管理」→ 新增/编辑 | 全名、地址、电话、可选邮箱、出生/确诊日期、糖尿病类型；生成患者 ID |
| UC-02 维护 CDE 信息 | 「CDE 管理」 | 9 位员工编号、联系方式、至少一项专业资质；编号不可重复 |
| UC-03 安排预约 | 「预约管理」→ 新建预约 | 选择患者/CDE/中心/日期时间/就诊人数；自动匹配空闲且座位足够的诊室 |
| UC-04 录入血糖读数 | 患者详情「血糖」或「血糖分析」 | mmol/L、检测时间、目标范围提示；患者 ID + 时间唯一 |
| UC-05 录入营养记录 | 患者详情「营养」 | 进餐次数、总热量、脂肪/蛋白质/碳水比例，实时校验合计 100% |
| UC-06 录入胰岛素注射 | 患者详情「胰岛素」 | 必须关联一条血糖读数；同一读数最多关联一次；每天最多 6 次 |
| UC-07 录入并发症 | 患者详情「并发症」 | 常见并发症可选、可新增、可记录发病日期/备注；无记录即“无已知并发症” |
| UC-08 维护诊室与资源 | 「中心与诊室」「资源管理」 | 教育资源类型、座椅数、唯一资产标签、购置日期与备注 |
| UC-09 维护中心信息 | 「中心与诊室」 | 地址、电话、邮箱、主任；房间以“中心 + 房间号”标识 |
| UC-10 查询与分析血糖数据 | 「血糖分析」/ 个人「我的血糖」 | 7/30/90 天趋势、达标率、异常读数、区间构成、营养与胰岛素联动视图 |
| UC-11 添加异常读数备注 | 血糖列表中的「备注」 | 异常读数记录原因；也支持录入读数时直接备注 |
| UC-12 改期或取消预约 | 「预约管理」→ 改期/取消 | 改期重新检查 CDE/诊室占用并重新分配诊室；取消释放时段 |

此外还实现了：

- 角色化仪表盘：CDE/管理员的临床视图、接待员的运营视图、患者的个人视图
- 多中心数据结构、CDE 和诊室排班冲突防护
- 患者档案的 JSON 数据共享包导出（`GET /api/patients/:id/share`）
- 可交互图表：悬停/键盘查看每日数据、图表/表格双视图、深浅色主题
- 登录会话、PBKDF2 密码散列、同源校验与接口级权限控制

---

## 4. 角色权限

| 能力 | 管理员 | 接待员 | CDE | 患者 |
|---|:---:|:---:|:---:|:---:|
| 查看临床仪表盘/读数 | ✓ | — | ✓ | 仅本人 |
| 维护患者基础档案 | ✓ | ✓ | ✓ | — |
| 创建/改期/取消预约 | ✓ | ✓ | — | — |
| 查看预约 | 全部 | 全部 | 本人接诊 | 本人 |
| 新增血糖/营养/胰岛素 | ✓ | — | ✓ | 仅本人 |
| 异常读数备注 | ✓ | — | ✓ | — |
| 并发症 | ✓ | — | ✓ | 仅查看本人 |
| CDE/中心/诊室/资源维护 | ✓ | — | — | — |
| 数据共享包 | ✓ | — | ✓ | 仅本人 |

---

## 5. 项目结构

```text
项目根目录/
├── server.py                 # HTTP 服务、静态资源与安全响应头
├── api.py                    # REST API、鉴权、权限与业务规则
├── db.py                     # SQLite 连接与初始化
├── schema.sql                # 完整关系数据库模式
├── seed.py                   # 以当前日期为基准的演示数据
├── security.py               # PBKDF2 密码散列
├── requirements.txt          # 无第三方依赖（便于 SAE 代码包部署）
├── run.bat                   # Windows 启动脚本
├── static/
│   ├── index.html
│   ├── styles.css
│   ├── app.js                # 原生 SPA：路由、视图、图表、表单
│   ├── theme.js              # 防止主题闪烁
│   └── favicon.svg
├── scripts/
│   └── build_deploy_zip.py   # 生成 SAE 代码包
├── tests/
│   └── smoke_test.py         # 61 项端到端 API 冒烟检查
├── docs/
│   ├── README.md             # 文档索引
│   ├── 演示脚本.md
│   ├── 系统设计说明.md
│   ├── 需求与设计图.md
│   ├── 数据库设计.md
│   ├── 接口设计.md
│   ├── 线上验收报告.md
│   ├── SAE部署指南.md
│   ├── 答辩问答.md
│   ├── diagrams/             # UML 图与 PlantUML 源文件
│   └── screenshots/          # 18 张界面截图
├── miniprogram/              # 患者端微信小程序
│   ├── miniprogram/pages/    # 小程序页面
│   ├── cloudfunctions/api/   # 云函数代理
│   └── README.md             # 小程序运行与体验版说明
├── .github/workflows/
│   └── smoke-test.yml        # push/PR 自动运行冒烟测试
└── data/
    └── clearbrook.db         # 首次运行时自动生成（不入库）
```

---

## 6. 数据与业务规则摘要

- 患者与血糖读数以 `(patient_id, reading_datetime)` 复合主键唯一标识
- 预约同时关联中心与诊室，使用复合外键保证两者一致
- 同一诊室/同一 CDE/同一患者在同一时间不能有两条未取消的预约
- 预约自动分配诊室：先按中心、就诊人数（座椅数）和可选教育资源类型筛选，再排除该时段已占用的房间
- 胰岛素注射通过复合外键关联到同一患者的血糖读数，数据库触发器兜底“每日最多 6 次”
- 营养记录按患者 + 日期唯一，三项宏量营养素比例之和必须为 100%
- 患者未报告并发症时表中不存关联行，界面显示“目前无已知并发症”
- 演示阈值：目标血糖范围 `3.9 – 10.0 mmol/L`；低于 3.0 / 高于 13.9 标为“过低/过高”
- 演示密码与 JSON 共享包仅用于课程演示

完整 ER 图、表字典和约束说明见 [docs/数据库设计.md](docs/数据库设计.md)。

---

## 7. 界面预览

<table>
  <tr>
    <td><img src="docs/screenshots/02-dashboard.png" alt="临床总览"></td>
    <td><img src="docs/screenshots/04-patient-overview.png" alt="患者档案"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/06-analysis.png" alt="血糖分析"></td>
    <td><img src="docs/screenshots/15-appointments-manage.png" alt="预约管理"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/08-dashboard-dark.png" alt="深色模式"></td>
    <td><img src="docs/screenshots/30-mobile-dashboard.png" alt="手机端概览" width="320"></td>
  </tr>
</table>

全部 18 张截图与说明见 [docs/screenshots/](docs/screenshots/README.md)。

---

## 8. 测试

启动服务后，在另一个终端运行：

```bash
py tests/smoke_test.py
```

覆盖：登录与未认证访问、四类角色权限、患者字段校验、血糖唯一性与备注、营养比例校验、每日 6 次胰岛素上限、并发症、预约自动分诊室/改期/取消、CDE/中心/诊室/资源 CRUD、共享数据导出、删除级联与 404。

当前结果：本地与线上环境均为 **61 passed, 0 failed**；线上验收详情见 [`docs/线上验收报告.md`](docs/线上验收报告.md)，本地完整输出见 [`docs/smoke-test-output.txt`](docs/smoke-test-output.txt)。

仓库包含 GitHub Actions 工作流 [`.github/workflows/smoke-test.yml`](.github/workflows/smoke-test.yml)：push / pull request 时会自动启动服务并运行完整冒烟测试，可在仓库 Actions 页查看结果。

> 测试会创建临时数据并自行删除；若需彻底恢复初始演示数据，运行 `py server.py --reset-demo`。

---

## 9. 实现说明与边界

- **运行环境**：本机使用 Python 标准库 HTTP 服务；线上演示使用阿里云 SAE 中国香港 + 公网 CLB + NAS，已启用 HTTPS。仍是课程演示原型，未做审计日志、登录限频、自动备份、等保等生产级配置。
- **数据与隐私**：演示数据为虚构数据；密码散列为真实实现，但所有演示账号共用同一弱密码，仅适合课程演示，不应录入真实患者信息。
- **会话**：服务端保存 12 小时会话；Web 端优先使用 `sessionStorage` 中的 Bearer Token，同时兼容 `HttpOnly + SameSite=Strict` Cookie；HTTPS 下 Cookie 带 `Secure`；写操作会检查同源 Origin。
- **时间**：演示数据按启动当天生成，避免长期放置后仪表盘没有近期数据。
- **血糖范围**：案例没有给出正常血糖阈值，系统采用常见照护目标 `3.9–10.0 mmol/L` 作为演示配置，区间标注/统计均以此为准。
- **预约状态**：需求给出的状态为“到诊/改期/取消”，为支持正常建约流程，系统额外增加初始状态“已预约（scheduled）”；改期状态仍保留。
- **就诊人数**：为落实“按座椅数分配诊室”，预约新增 `party_size` 字段。
- **数据共享**：目前以结构化 JSON 导出实现跨中心共享的数据基础，未实现面向外部机构的实时接口。
- **登录账号**：账号管理不属于案例的数据需求，演示环境预置 `admin`、`reception`、`cde01` 和一位患者账号 `patient01`；新增的患者/CDE 档案不会自动生成登录账号。患者自助录入仅能由已绑定账号的患者操作，其他患者数据由 CDE 维护。

---

## 作者

- **黄健东** · 信管2401
- 课程：系统分析与设计
- 线上演示：<https://clearbrook.suishoufu.com/>
- 本项目为课程作业，演示数据均为虚构数据；代码与文档仅供学习参考。
