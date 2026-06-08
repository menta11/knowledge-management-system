# Knowledge Management System - 项目指南

## 项目概述

全能型知识管理系统，集个人知识库、团队协作、知识图谱、AI 智能助手于一体。小规模使用场景（非 SaaS），前后端分离架构。

## 技术栈

- **前端：** React 18 + TypeScript + Vite + Ant Design
- **后端：** Python 3.11+ / FastAPI
- **数据库：** PostgreSQL（含 pgvector 扩展、全文搜索）
- **���存：** Redis
- **ORM：** SQLAlchemy 2.0 + Alembic 迁移
- **AI：** 多模型支持（OpenAI / Claude / 本地模型统一接口）
- **认证：** JWT

## 架构决策

- **模块化单体**（Monolithic Modular），非微服务
- 四层架构：表现层 → 接口层 → 业务逻辑层 → 数据层
- API 版本化（`/api/v1/`）
- Service 层与路由分离，业务逻辑集中
- Pydantic Schema 与 ORM Model 分离

## 目录结构

```
knowledge-management-system/
├── frontend/                  # React SPA
│   └── src/
│       ├── api/               # API 请求封装
│       ├── components/        # 通用组件
│       ├── hooks/             # 自定义 Hooks
│       ├── layouts/           # 布局组件
│       ├── pages/             # 页面组件
│       ├── store/             # 状态��理
│       ├── styles/            # 全局样式
│       ├── types/             # TypeScript 类型定义
│       └── utils/             # 工具函数
├── backend/
│   └── app/
│       ├── core/              # 核心配置（DB、安全、依赖注入）
│       ├── models/            # SQLAlchemy ORM 模型
│       ├── schemas/           # Pydantic 请求/响应模型
│       ├── api/v1/            # API 路由（按模块）
│       ├── services/          # 业务逻辑层
│       └── main.py            # FastAPI 入口
├── migrations/                # Alembic 数据库迁移
├── docs/                      # 设计文档
├── docker-compose.yml         # 本地开发环境
└── README.md
```

## 五大核心模块

| 模块 | 职责 | API 前缀 |
|------|------|----------|
| 文档模块 | CRUD、版本管理、富文本存储 | `/api/v1/documents` |
| AI 模块 | 多模型对话、文档总结/标签生成 | `/api/v1/ai` |
| 图谱模块 | 知识关联、图谱可视化数据 | `/api/v1/graph` |
| 协作模块 | 分享、权限、评论 | `/api/v1/collaboration` |
| 搜索模块 | 全文搜索、语义搜索 | `/api/v1/search` |

## UI 设计基准

参考模板：三栏布局（左侧图标导航 + 中间内容区 + 右侧 AI 助手面板）

- 左侧导航：知识库、AI 对话、标签、收藏、最近、设置
- 中间区域：文档卡片列表 + 分类筛选 + 搜索
- 右侧面板：AI 助手（快捷提示 + 对话窗口）
- 设计风格：简洁现代、蓝白灰主调、卡片式、线性图标

## 开发约定

- Git 用户：menta11 <2696390864@qq.com>
- 目标仓库：GitHub

---

> 此文件随设计进度同步更新，最后更新：架构与目录结构设计确认
