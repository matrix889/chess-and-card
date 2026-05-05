# 飞行棋 UI 优化计划

## Summary

- 将当前“方形外圈数字格”重做为成熟飞行棋/Ludo 风格的 15×15 十字棋盘：四角彩色机场、中央终点区、四条彩色归巢跑道、外圈主航道、起飞点/安全点/跳格/飞越提示。
- 视觉方向采用 QQ 游戏大厅式卡通翻新 + 现代 Ludo 清晰棋盘。
- 只优化飞行棋 UI/交互表现，不改变服务端核心规则。

## Key Changes

- 用独立 `flight-chess-board.tsx` 承载飞行棋 UI，避免继续膨胀 `game-session-page.tsx`。
- 重建 15×15 棋盘布局，包含四角机场、中心 HOME、四色归巢跑道、主航道、起飞点标识。
- 飞机棋子改为 CSS 小飞机样式，可移动飞机添加光圈、浮起和 hover 反馈。
- 右侧面板改为玩家信息、骰子控制、状态和事件广播组合。
- 保持服务端状态协议不变，继续使用 `planes`、`playerColors`、`legalMoves`、`dice`、`phase`、`events`。

## Test Plan

- `cd frontend; npm.cmd run build`
- `cd backend; npm.cmd run build`
- 手动验证飞行棋棋盘为标准十字布局，四色机场、飞机状态、掷骰按钮、可移动飞机和事件日志正常。
- 回归验证五子棋、斗地主对局页仍正常渲染。

## Assumptions

- 不新增图片素材；飞机、骰子、机场、终点、星标全部用 CSS/HTML 绘制。
- 首版不增加道具系统，只保留事件区和玩家状态区。
- 服务端规则暂不重构；如后续需要更精准动画，再补充 public 展示字段。
