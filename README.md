# 棋牌会馆 Chess and Card

一个基于 Web 的棋牌类游戏大厅，当前支持账号登录、房间码邀请、机器人补位、实时对局、战绩排行，以及五子棋和斗地主两款首发游戏。

## 功能概览

- 账号体系：注册、登录、Token 会话。
- 游戏大厅：展示五子棋、斗地主，并支持创建房间。
- 房间系统：房间码加入、准备、房主开局、房主添加机器人、再来一局。
- 实时对局：Socket.IO 同步房间状态与对局状态。
- 五子棋：15x15 棋盘、胜负判定、机器人落子。
- 斗地主：三人围坐牌桌、叫地主、抢地主、明牌、加倍、出牌倒计时、超时托管、机器人延迟出牌、倍率和春天/反春天。
- 数据持久化：SQLite + Drizzle ORM，保存用户、会话、房间、对局、战绩和最近对局。

## 技术栈

- Frontend: React 18, Vite, TypeScript, Tailwind CSS, Socket.IO Client
- Backend: Node.js, Express, TypeScript, Socket.IO
- Database: SQLite, Drizzle ORM, better-sqlite3
- Container: Docker, Docker Compose, Nginx

## 目录结构

```text
backend/                 后端 API、Socket.IO、游戏引擎、数据库 schema
frontend/                前端 React 应用
backend/drizzle/         Drizzle 迁移文件
backend/src/db/          SQLite 连接与表结构
backend/src/modules/     Auth、Room、Match、Stats、Game Core 等模块
docker-compose.yml       本地容器编排
```

## 本地开发

### 1. 安装依赖

```powershell
cd G:\self-projects\vibe-coding\chess-and-card\backend
npm install

cd G:\self-projects\vibe-coding\chess-and-card\frontend
npm install
```

### 2. 初始化数据库

```powershell
cd G:\self-projects\vibe-coding\chess-and-card\backend
npm run db:migrate
```

默认 SQLite 文件位置：

```text
backend/data/app.sqlite
```

### 3. 启动后端

```powershell
cd G:\self-projects\vibe-coding\chess-and-card\backend
npm run dev
```

后端默认地址：

```text
http://localhost:4100
```

健康检查：

```text
http://localhost:4100/health
```

### 4. 启动前端

```powershell
cd G:\self-projects\vibe-coding\chess-and-card\frontend
npm run dev
```

前端默认地址通常是：

```text
http://localhost:5173
```

如果 5173 被占用，Vite 会在终端显示实际端口。

## Docker 运行

确保已安装 Docker Desktop，然后在项目根目录运行：

```powershell
docker compose up --build
```

服务地址：

- Frontend: http://localhost:5173
- Backend: http://localhost:4100

Docker Compose 会：

- 构建后端镜像并在容器启动时执行 `drizzle-kit migrate`
- 使用 Docker volume `backend-data` 保存 SQLite 数据
- 构建前端静态资源并通过 Nginx 暴露到 5173 端口

停止服务：

```powershell
docker compose down
```

如需同时删除数据库 volume：

```powershell
docker compose down -v
```

## 常用脚本

### Backend

```powershell
npm run dev          # 开发模式启动后端
npm run build        # TypeScript 编译
npm run start        # 运行 dist/server.js
npm run db:generate  # 根据 schema 生成 Drizzle 迁移
npm run db:migrate   # 执行数据库迁移
npm run db:studio    # 打开 Drizzle Studio
```

### Frontend

```powershell
npm run dev      # 开发模式启动前端
npm run build    # TypeScript + Vite 构建
npm run preview  # 预览生产构建
```

## 环境变量

### Backend

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `4100` | 后端 HTTP 和 Socket.IO 端口 |
| `DATABASE_URL` | `file:./backend/data/app.sqlite` | SQLite 数据库地址；Docker 中为 `file:/app/data/app.sqlite` |

### Frontend

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:4100` | 后端 API 地址 |
| `VITE_SOCKET_URL` | 同 `VITE_API_BASE_URL` | Socket.IO 地址 |

> 注意：Vite 环境变量在构建时注入。Docker Compose 中默认按本机访问配置为 `http://localhost:4100`。

## 数据库说明

Drizzle schema 位于：

```text
backend/src/db/schema.ts
```

迁移文件位于：

```text
backend/drizzle/
```

当前持久化表：

- `users`: 用户账号
- `sessions`: 登录会话
- `rooms`: 房间状态和玩家列表
- `matches`: 对局状态快照
- `player_stats`: 玩家累计战绩
- `match_records`: 最近对局记录

机器人延迟行动队列 `pendingBotActions` 是运行时调度状态，不持久化；后端重启后会重新安排机器人行动。

## 基本玩法验证

1. 打开前端页面并注册/登录。
2. 在大厅创建五子棋或斗地主房间。
3. 可以使用房间码邀请另一个账号，也可以由房主添加机器人补位。
4. 所有人准备后房主开局。
5. 对局结束后可在弹窗中选择“再来一局”。

## 开发注意事项

- `backend/data/` 中的 SQLite 文件已被 `.gitignore` 忽略，不应提交。
- 修改数据库表结构后，先运行：

```powershell
cd backend
npm run db:generate
npm run db:migrate
```

- 如果 `package.json` 被 PowerShell 重新写入，请确保是 UTF-8 无 BOM，否则 `tsx` 可能解析失败。
