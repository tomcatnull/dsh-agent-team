# 参与贡献

感谢你参与 dsh-agent-team。提交 issue 或 pull request 前，请先确认改动范围与可复现步骤。

## 开发环境

- Node.js 22（含 npm）。
- 支持 `engines.dsh` 声明版本的 DeepSeek Harness。
- 插件无需额外构建步骤。

克隆仓库后，在插件目录执行：

```sh
npm test
npm run check
```

`npm test` 运行 `test/*.test.js` 中的 Node 测试；`npm run check` 对 `index.js` 与
`client.js` 执行语法检查。提交前应确保两条命令均通过，并在需要时补充回归测试。

## 分支与提交

- 功能分支：`feature/GwO/时间_功能简述`，例如 `feature/GwO/20261215_task-filter`。
- 修复分支：`bugfix/GwO/时间_问题简述`，例如 `bugfix/GwO/20261215_import-retry`。
- 保持提交聚焦，说明改动原因、影响范围与验证方式。
- 提交前更新 `package.json` 的 `version`；发布版本同时更新 `CHANGELOG.md`。

## 提交内容

- 不要提交 API key、令牌、Cookie、会话日志、数据库、`.env` 或其他凭据。
- 不要提交本机绝对路径、用户目录或仅适用于单台机器的配置。
- 不要提交与改动无关的生成文件；变更第三方数据时须同步检查 NOTICE 与许可声明。
- 涉及任务验收、自动推进或权限边界时，应说明测试证据，不得编造执行结果。
