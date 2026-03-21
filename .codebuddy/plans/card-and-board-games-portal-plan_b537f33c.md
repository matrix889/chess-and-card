---
name: card-and-board-games-portal-plan
overview: 规划一个覆盖中式/欧式/日式经典卡牌与棋类游戏的Web合集站，支持PC+移动响应式，并分阶段实现人机、本地双人、在线多人及登录好友房间能力。
design:
  architecture:
    framework: react
    component: shadcn
  styleKeywords:
    - Glassmorphism
    - Competitive
    - Dynamic
    - Premium
  fontSystem:
    fontFamily: Noto Sans
    heading:
      size: 32px
      weight: 700
    subheading:
      size: 20px
      weight: 600
    body:
      size: 16px
      weight: 400
  colorSystem:
    primary:
      - "#4F46E5"
      - "#06B6D4"
      - "#F59E0B"
    background:
      - "#0B1020"
      - "#121A2B"
      - "#F8FAFC"
    text:
      - "#E5E7EB"
      - "#FFFFFF"
      - "#111827"
    functional:
      - "#22C55E"
      - "#EF4444"
      - "#F59E0B"
      - "#3B82F6"
todos:
  - id: define-catalog
    content: 使用[subagent:code-explorer]梳理经典游戏清单与分期
    status: completed
  - id: build-foundation
    content: 搭建前后端基础架构与统一路由导航
    status: completed
    dependencies:
      - define-catalog
  - id: implement-social-room
    content: 实现登录、好友、房间与实时通信链路
    status: completed
    dependencies:
      - build-foundation
  - id: implement-game-core
    content: 实现统一规则引擎接口与首批地区游戏适配
    status: completed
    dependencies:
      - build-foundation
  - id: launch-phases
    content: 上线战绩排行与分阶段开关并完成联调验收
    status: completed
    dependencies:
      - implement-social-room
      - implement-game-core
---

## User Requirements

- 规划一个“卡牌与棋类游戏合集网站”，覆盖中式、欧式、日式经典游戏。
- 首发为 Web，需同时支持 PC 与移动端响应式体验。
- 对战能力需包含：人机、本地双人/同屏、在线多人，并按阶段上线。
- 需要账号体系，支持登录、好友、房间功能。

## Product Overview

该产品是一个多游戏入口网站，用户可按地区和类型快速进入经典卡牌/棋类游戏，统一使用账号、社交关系和对战空间。界面上需有清晰的游戏分区、便捷的开局入口、统一的战绩与好友互动视图。

## Core Features

- 游戏合集大厅：按中式/欧式/日式与卡牌/棋类分类浏览、搜索、筛选。
- 多模式对战：人机、本地双人、在线多人统一入口，按游戏能力逐步开放。
- 账号与社交：登录注册、好友关系、创建/加入房间、房间内准备与开局。
- 游戏进度与战绩：个人战绩、排行榜、最近对局记录与基础成就展示。

## Tech Stack Selection

- 前端：React + TypeScript（Web 响应式）
- UI：Tailwind CSS + shadcn
- 后端：Node.js + Express（TypeScript）
- 实时通信：Socket.IO（房间、同步、对局事件）
- 数据层：PostgreSQL（核心数据）+ Redis（会话/房间态/匹配缓存）
- 部署形态：前后端分离，静态站点与 API 服务独立部署

## Implementation Approach

采用“平台先行 + 游戏插件化接入”策略：先搭建统一大厅、账号社交与对战框架，再分批接入各地区经典游戏。
通过统一游戏协议（规则引擎接口、状态快照、行动指令、胜负判定）兼容卡牌与棋类差异，降低后续新增游戏成本。
关键决策：在线多人优先事件驱动同步，状态快照做断线恢复；人机模式复用同一规则引擎。核心回合同步单局复杂度约 O(1)~O(log n)，排行榜聚合按批处理降低高峰写入压力。

## Implementation Notes

- 优先复用统一“游戏元数据 + 规则接口 + 对战会话”模型，避免每个游戏独立造轮子。
- 实时日志仅记录房间号、事件类型、耗时与错误码，避免输出用户隐私与完整对局数据。
- 分阶段开关控制：未上线游戏在大厅可展示“即将上线”，避免破坏主流程。
- 避免一次性接入过多游戏导致质量下降，首批按地区各选代表作验证框架稳定性。

## Architecture Design

- 表现层：大厅、游戏详情、房间、对局、个人中心
- 应用层：鉴权服务、好友服务、房间与匹配服务、战绩服务
- 领域层：统一游戏规则接口 + 各游戏适配器（中式/欧式/日式）
- 基础设施层：数据库、缓存、WebSocket 网关、对象存储（素材）

## Directory Structure

## Directory Structure Summary

当前仓库为空，本方案为新建项目结构，按“平台能力 + 游戏模块”拆分，支持后续持续扩展。

g:/self-projects/vibe-coding/chess-and-card/

- frontend/
- src/app/router.tsx  # [NEW] 路由总入口。定义大厅、房间、对局、个人中心页面路由与守卫。
- src/features/lobby/lobby-page.tsx  # [NEW] 游戏合集大厅。实现地区/类型筛选、搜索、分阶段入口。
- src/features/game-room/room-page.tsx  # [NEW] 房间页。实现邀请、准备、开局、基础聊天状态展示。
- src/features/match/game-session-page.tsx  # [NEW] 对局页。承载棋盘/牌桌组件与实时事件渲染。
- src/features/profile/profile-page.tsx  # [NEW] 个人中心。展示战绩、排行、近期对局。
- src/shared/components/responsive-shell.tsx  # [NEW] 响应式布局骨架。统一 PC/移动端导航与内容容器。
- backend/
- src/server.ts  # [NEW] 服务启动入口。挂载 HTTP 与 Socket 服务。
- src/modules/auth/auth.controller.ts  # [NEW] 账号接口。登录、注册、会话续期。
- src/modules/social/friend.controller.ts  # [NEW] 好友接口。好友申请、列表、状态管理。
- src/modules/room/room.gateway.ts  # [NEW] 房间网关。创建/加入房间、准备状态、房间广播。
- src/modules/match/match.service.ts  # [NEW] 匹配与对局编排。分配房间、开局、回合同步控制。
- src/modules/game-core/game-engine.interface.ts  # [NEW] 统一规则接口。定义合法行动、状态更新、胜负判定。
- src/modules/game-core/adapters/  # [NEW] 游戏适配器目录。按具体游戏实现统一接口。
- src/modules/stats/stats.service.ts  # [NEW] 战绩与排行榜服务。聚合统计与查询。
- src/config/feature-flags.ts  # [NEW] 分阶段发布开关。控制游戏与模式灰度上线。
- shared/
- game-catalog.json  # [NEW] 游戏元数据清单。地区、类型、规则简介、上线阶段、资源配置。

## Design Approach

采用“现代玻璃拟态 + 竞技感”风格，首页突出地区分区与快速开局。
PC 端使用多列卡片与侧边筛选，移动端转为底部导航 + 抽屉筛选。
对局页强调沉浸感：棋盘/牌桌区域居中，房间状态与聊天信息分层展示，交互动效轻量、流畅、可读。

## Agent Extensions

- **SubAgent: code-explorer**
- **Purpose**: 深度检索各游戏规则、资源文件与模块边界，持续校验目录与实现一致性。
- **Expected outcome**: 形成可执行的游戏接入清单、依赖关系与变更范围，降低遗漏与返工。