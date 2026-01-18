# Social Media Agent 架构分析

## 项目概述

Social Media Agent 是一个基于 **LangGraph** 构建的智能社交媒体内容生成系统。它能够从 URL 提取内容，生成适合 Twitter 和 LinkedIn 的帖子，并通过人机交互循环（Human-in-the-Loop, HITL）机制确保内容质量。

## 核心架构模式

### 1. 基于 LangGraph 的状态图架构

项目采用 **LangGraph** 框架，使用状态图（StateGraph）模式来组织工作流。每个图（Graph）由多个节点（Node）组成，通过条件边（Conditional Edges）和普通边（Edges）连接，形成有向无环图（DAG）。

### 2. 多图协作架构

项目包含多个独立的图，每个图负责特定的功能：

```
主图层次结构：
├── supervisor (监督者图) - 协调多个数据源
├── generate_post (生成帖子图) - 核心帖子生成流程
├── verify_links (验证链接图) - 验证和提取不同平台内容
├── curate_data (数据策展图) - 从多个来源收集数据
├── generate_thread (生成线程图) - 生成 Twitter 线程
├── repurposer (内容再利用图) - 将内容重新包装
└── 其他辅助图...
```

## 核心组件详解

### 1. Generate Post Graph（生成帖子图）

**位置**: `src/agents/generate-post/generate-post-graph.ts`

**工作流程**:
```
START 
  → authSocialsPassthrough (认证社交平台)
  → verifyLinksSubGraph (验证链接)
  → generateContentReport (生成内容报告)
  → generatePost (生成帖子)
  → condensePost (压缩帖子，如果过长)
  → findAndGenerateImagesSubGraph (查找和生成图片)
  → humanNode (人机交互节点 - 中断点)
  → schedulePost (安排发布)
  → END
```

**关键特性**:
- **URL 去重检查**: 检查 URL 是否已被使用，避免重复内容
- **内容相关性验证**: 验证内容是否与业务相关
- **自动压缩**: 如果帖子超过 280 字符，自动压缩（最多 3 次）
- **图片处理**: 查找、验证和上传图片
- **人机交互**: 在发布前中断，允许用户审核和修改

**状态管理** (`generate-post-state.ts`):
- `links`: 输入链接数组
- `report`: 生成的内容报告
- `post`: 生成的帖子文本
- `complexPost`: 复杂帖子结构（分离 URL 和正文）
- `scheduleDate`: 计划发布日期
- `userResponse`: 用户响应
- `image`: 帖子图片
- `condenseCount`: 压缩次数

### 2. Verify Links Graph（验证链接图）

**位置**: `src/agents/verify-links/verify-links-graph.ts`

**功能**: 根据 URL 类型路由到不同的验证节点

**支持的平台**:
- Twitter/X
- YouTube
- GitHub
- Reddit
- Luma (活动平台)
- 通用网页内容

**架构模式**: 使用 `Send` 节点实现并行处理多个链接

```typescript
function routeLinkTypes(state) {
  return state.links.map((link) => {
    const type = getUrlType(link);
    // 根据类型路由到不同的验证节点
    if (type === "twitter") return new Send("verifyTweetSubGraph", {...});
    if (type === "youtube") return new Send("verifyYouTubeContent", {...});
    // ...
  });
}
```

### 3. Supervisor Graph（监督者图）

**位置**: `src/agents/supervisor/supervisor-graph.ts`

**功能**: 协调多个数据源，批量生成帖子

**工作流程**:
```
START
  → ingestData (调用 curateDataGraph 收集数据)
  → generateReport (并行生成多个内容报告)
  → groupReports (分组报告)
  → determinePostType (确定帖子类型)
  → generatePosts (生成帖子)
  → END
```

**特点**: 使用 `Send` 节点实现并行处理，可以同时处理多个内容源

### 4. Curate Data Graph（数据策展图）

**位置**: `src/agents/curate-data/index.ts`

**功能**: 从多个来源收集和验证数据

**数据源**:
- Slack 频道
- Twitter/X
- GitHub 趋势仓库
- Reddit 帖子
- AI 新闻博客
- Latent Space 等

**处理流程**:
1. `ingestData`: 从各种来源获取原始数据
2. `verifyBulkTweets`: 批量验证推文
3. `extractAINewsletterContent`: 提取 AI 新闻内容
4. `verifyGeneralContent` / `verifyGitHubContent` / `verifyRedditPost`: 验证不同类型内容
5. `groupTweetsByContent`: 按内容分组推文
6. `reflectOnTweetGroups`: 反思推文分组
7. `formatData`: 格式化最终数据

## 人机交互循环（HITL）机制

### 中断节点（Interrupt Nodes）

项目使用 LangGraph 的 `interrupt()` 函数实现人机交互：

**位置**: `src/agents/shared/nodes/generate-post/human-node.ts`

**工作流程**:
1. 节点执行到 `humanNode` 时调用 `interrupt()`
2. 创建 `HumanInterrupt` 对象，包含：
   - `action_request`: 请求的操作和参数
   - `config`: 允许的操作（accept, edit, ignore, respond）
   - `description`: 描述信息
3. 等待用户响应（通过 Agent Inbox 或 LangGraph Studio）
4. 根据用户响应路由到不同节点：
   - `accept` → `schedulePost`
   - `edit` → `rewritePost`
   - `response` → 解析自然语言响应，路由到相应节点
   - `ignore` → `END`

**响应路由** (`route-response.ts`):
- 解析用户的自然语言响应
- 判断是重写帖子、更新日期，还是其他操作
- 使用 LLM 进行意图识别

### 认证中断

**位置**: `src/agents/shared/auth/`

**功能**: 在需要认证时中断流程，引导用户完成 OAuth 认证

**支持的认证方式**:
1. **Arcade**: 第三方认证服务（推荐，快速设置）
2. **直接 OAuth**: Twitter 和 LinkedIn 的直接 OAuth 集成

## 客户端集成层

**位置**: `src/clients/`

### 1. Twitter Client
- 支持 Arcade 和直接 API 两种方式
- 功能：发布推文、上传媒体、获取推文内容

### 2. LinkedIn Client
- 支持个人和组织账号发布
- OAuth 2.0 认证

### 3. Slack Client
- 从 Slack 频道获取消息
- 发送更新通知

### 4. GitHub Client
- 获取仓库信息
- 读取仓库内容

### 5. Reddit Client
- 使用 snoowrap 库
- 获取 Reddit 帖子内容

## 状态管理架构

### 状态注解（State Annotations）

使用 LangGraph 的 `Annotation` API 定义状态：

```typescript
export const GeneratePostAnnotation = Annotation.Root({
  links: Annotation<string[]>({
    reducer: (_state, update) => update,
    default: () => [],
  }),
  post: Annotation<string>({
    reducer: (_state, update) => update,
    default: () => "",
  }),
  // ...
});
```

**特点**:
- **类型安全**: TypeScript 类型推断
- **状态合并**: 使用 reducer 函数合并状态更新
- **默认值**: 为每个字段提供默认值

### 可配置注解（Configurable Annotations）

允许在运行时配置图的行为：

```typescript
export const GeneratePostConfigurableAnnotation = Annotation.Root({
  [POST_TO_LINKEDIN_ORGANIZATION]: Annotation<boolean | undefined>,
  [TEXT_ONLY_MODE]: Annotation<boolean | undefined>,
  origin: Annotation<string | undefined>,
  // ...
});
```

## 数据存储

### 1. LangGraph Store
- **用途**: 存储已使用的 URL，防止重复生成
- **位置**: `src/agents/shared/stores/post-subject-urls.ts`
- **实现**: 使用 LangGraph 的内置存储机制

### 2. Supabase
- **用途**: 存储图片
- **位置**: `src/utils/supabase.ts`
- **功能**: 上传、获取图片 URL

## 图片处理流程

**位置**: `src/agents/find-and-generate-images/`

**工作流程**:
1. `find-images`: 从内容中查找图片
2. `generate-images`: 使用 AI 生成图片（如果需要）
3. `re-rank-images`: 重新排序图片
4. `validate-images`: 验证图片是否适合帖子内容

## 内容生成流程

### 1. 内容报告生成

**位置**: `src/agents/generate-report/`

**功能**: 分析 URL 内容，生成结构化报告

**步骤**:
1. `extract-key-details`: 提取关键信息
2. `generate-report`: 使用 LLM 生成报告

### 2. 帖子生成

**位置**: `src/agents/generate-post/nodes/generate-post/`

**特点**:
- 使用 few-shot examples 指导生成风格
- 支持自定义业务上下文
- 可配置帖子结构

### 3. 帖子压缩

**位置**: `src/agents/generate-post/nodes/condense-post.ts`

**功能**: 如果帖子超过字符限制，自动压缩（最多 3 次）

## 调度系统

**位置**: `src/utils/schedule-date/`

**功能**: 解析自然语言日期，转换为具体时间

**支持格式**:
- 具体日期时间: "MM/dd/yyyy hh:mm a z"
- 优先级: "p1", "p2", "p3"
- 自然语言: "next Saturday", "tomorrow" 等

## 测试架构

**位置**: `src/tests/`, `src/evals/`

**测试类型**:
1. **单元测试**: `.test.ts`
2. **集成测试**: `.int.test.ts`
3. **端到端测试**: `e2e/`

**测试工具**:
- Jest
- LangSmith (用于追踪和评估)

## 部署架构

### 1. LangGraph CLI

**配置**: `langgraph.json`

```json
{
  "graphs": {
    "generate_post": "./src/agents/generate-post/generate-post-graph.ts:generatePostGraph",
    "supervisor": "./src/agents/supervisor/supervisor-graph.ts:supervisorGraph",
    // ...
  }
}
```

**运行方式**:
- 本地开发: `yarn langgraph:in_mem:up`
- 生产部署: LangGraph Cloud

### 2. Agent Inbox 集成

**功能**: 提供 Web UI 查看和管理中断事件

**使用方式**:
- 部署版本: dev.agentinbox.ai
- 本地版本: 克隆 agent-inbox 仓库

## 技术栈

### 核心框架
- **LangGraph**: 状态图工作流引擎
- **LangChain**: LLM 集成框架
- **TypeScript**: 主要编程语言

### LLM 提供商
- **Anthropic Claude**: 主要 LLM（内容生成）
- **Google Vertex AI**: YouTube 视频处理
- **OpenAI**: 可选 LLM

### 外部服务
- **FireCrawl**: 网页抓取
- **Arcade**: 社交媒体认证
- **Supabase**: 图片存储
- **LangSmith**: 追踪和评估

### 社交媒体平台
- Twitter/X
- LinkedIn
- Slack
- GitHub
- Reddit
- YouTube

## 关键设计模式

### 1. 子图模式（Subgraph Pattern）
- 将复杂功能封装为独立的图
- 通过 `Send` 节点实现并行处理
- 提高代码复用性和可维护性

### 2. 条件路由模式（Conditional Routing）
- 根据状态动态决定下一步
- 实现灵活的工作流控制

### 3. 状态合并模式（State Merging）
- 使用 reducer 函数合并状态更新
- 支持部分状态更新

### 4. 中断模式（Interrupt Pattern）
- 在关键节点中断，等待人工输入
- 支持异步人机协作

### 5. 客户端抽象模式
- 统一的客户端接口
- 支持多种认证方式
- 易于扩展新平台

## 扩展点

### 1. 添加新的内容源
- 在 `curate-data/loaders/` 添加新的 loader
- 在 `verify-links` 添加新的验证节点

### 2. 添加新的社交媒体平台
- 在 `clients/` 添加新的客户端
- 在 `shared/auth/` 添加认证逻辑
- 更新 `schedule-post` 节点

### 3. 自定义生成风格
- 修改 `prompts/examples.ts` 中的示例
- 更新 `prompts/index.ts` 中的提示词

### 4. 添加新的验证规则
- 在 `should-exclude.ts` 添加排除逻辑
- 在相应的验证节点中添加规则

## 性能优化

### 1. 并行处理
- 使用 `Send` 节点并行处理多个链接
- 批量验证和生成

### 2. 缓存机制
- URL 去重检查避免重复处理
- 内容报告缓存（如果适用）

### 3. 异步操作
- 所有外部 API 调用都是异步的
- 使用 Promise.all 并行执行独立操作

## 安全考虑

### 1. 认证管理
- OAuth 2.0 流程
- 环境变量存储敏感信息
- 支持 Arcade 统一认证

### 2. 内容验证
- URL 白名单/黑名单
- 内容相关性检查
- 防止重复发布

### 3. 错误处理
- 优雅的错误处理
- 认证失败时的中断机制
- 超时和重试逻辑

## 总结

Social Media Agent 采用现代化的状态图架构，通过 LangGraph 实现了灵活、可扩展的社交媒体内容生成系统。其核心优势包括：

1. **模块化设计**: 每个功能都是独立的图，易于维护和扩展
2. **人机协作**: 通过 HITL 机制确保内容质量
3. **多平台支持**: 统一的客户端抽象，易于添加新平台
4. **类型安全**: 完整的 TypeScript 类型系统
5. **可配置性**: 通过配置注解实现运行时配置
6. **可观测性**: 集成 LangSmith 进行追踪和评估

这个架构非常适合需要复杂工作流、人机协作和多平台集成的 AI 应用场景。
