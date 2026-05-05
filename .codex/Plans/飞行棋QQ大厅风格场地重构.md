# 飞行棋 QQ 大厅风格场地重构计划

## Summary

- 将飞行棋棋盘重构为更接近 QQ 游戏大厅飞行棋的传统正方形场地：四角正方形机场、十字主航道、四色归航跑道、中心终点区、厚描边与卡通高光。
- 采用自制 SVG 资源，避免直接复制 QQ 原始素材或商标。
- 保持后端规则和状态协议不变。

## Key Changes

- 新增 `frontend/src/assets/flight-chess/board.svg`，绘制正方形机场、主航道、归航跑道、中心终点和飞行线。
- 新增四色飞机 SVG：`plane-red.svg`、`plane-yellow.svg`、`plane-blue.svg`、`plane-green.svg`。
- 前端以棋盘 SVG 为底图，用百分比坐标叠加飞机，分别映射机场、主航道、归航道、终点位。
- 保留并强化 CSS 3D 骰子：白色立方体、红色点数、摇骰旋转动画、按钮禁用状态。
- 可移动飞机显示金色光效，飞机编号角标保留。

## Test Plan

- `cd frontend; npm.cmd run build`
- `cd backend; npm.cmd run build`
- `git diff --check`
- 手动验证四角正方形机场、飞机叠加位置、骰子动画、移动高亮、2/3/4 人局布局。

## Assumptions

- 对齐 QQ 游戏大厅按结构和视觉质感对齐，不复制 QQ 版权素材。
- 棋盘、飞机、骰子资源由项目内自制 SVG/CSS 实现。
- 本次不修改后端规则和状态协议。
