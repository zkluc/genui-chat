# genui-chat

基于 Vue 3 + OpenTiny GenUI 的对话式 UI 生成器。用户通过自然语言描述界面需求，AI 流式返回 OpenTiny 组件 schema，前端实时渲染可交互的 UI 组件。

## 功能

- 自然语言生成 UI（表单、卡片、按钮、下拉框等 OpenTiny 组件）
- SSE 流式输出，schema 边生成边渲染
- 交互式组件（输入框、下拉、开关等）双向绑定本地 `state`
- 通过 `callAction('continueChat', { message })` 把当前表单状态回传给 AI 继续对话

## 技术栈

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + TypeScript
- [OpenTiny GenUI SDK](https://github.com/opentiny/genui-sdk-vue) — schema 渲染
- [Tiny Robot](https://github.com/opentiny/tiny-robot) — 聊天 UI 与 AI 客户端
- [Playwright](https://playwright.dev/) — E2E 测试

## 快速开始

```bash
pnpm install
pnpm dev
```

## 环境变量

复制 `.env.example` 为 `.env.local` 并填写配置：

| 变量            | 说明                                  |
| --------------- | ------------------------------------- |
| `VITE_API_URL`  | OpenAI 兼容的 Chat Completions 端点   |
| `VITE_API_KEY`  | API Key（不要提交真实密钥到仓库）     |
| `VITE_MODEL`    | 使用的模型名                          |

`.env.local` 已被 `.gitignore` 忽略，不会提交。

## 常用命令

```bash
pnpm dev        # 启动开发服务器
pnpm build      # 类型检查 + 构建
pnpm preview    # 预览构建产物
pnpm lint       # 代码检查
pnpm test:e2e   # 运行 Playwright 端到端测试
```

## 工作原理

1. `src/App.vue` 通过 `AIClient` 调用 `CustomModelProvider`（OpenAI 兼容 SSE 接口）
2. `src/CustomModelProvider.ts` 注入系统提示词，要求 AI 只输出固定结构的组件 schema
3. 流式响应中解析 ` ```json ` 代码块，更新 `latestSchema`
4. `GenuiRenderer` 将 schema 实时渲染为可交互的 OpenTiny 组件

### Schema 结构

```json
{
  "componentName": "Page",
  "state": { "name": "" },
  "children": [
    {
      "componentName": "TinyInput",
      "props": {
        "modelValue": { "type": "JSExpression", "value": "state.name", "model": true }
      }
    }
  ]
}
```
