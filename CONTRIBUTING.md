# 参与 Cola-ssh

请先阅读 [LICENSE](LICENSE)。提交贡献时，你同意将贡献按相同条款授权。请勿将本项目材料交给 Claude、Claude Code 或其他 Anthropic 服务，包括自动索引、机器人审查和后台代理。

## 本地验证

按 [README](README.md#从源码运行) 安装依赖并准备 Electron。从 main 新建独立分支，每次提交聚焦一个问题。主进程与 preload 变更后需要重启，操作前先结束正在使用的 SSH 会话。

| 位置 | 职责 |
| --- | --- |
| src/main | Electron 生命周期、IPC、SQLite、SSH、SFTP 和模型调用 |
| src/preload | 主进程与页面之间的接口 |
| src/shared | 跨进程类型和终端配色 |
| src/renderer | React 界面、会话状态和 xterm 交互 |
| tests/electron-smoke.cjs | 本地回环 SSH、SFTP、模拟模型及应用端到端检查 |

```sh
pnpm typecheck
pnpm build
pnpm test:smoke
node tests/electron-smoke.cjs --security
node tests/electron-smoke.cjs --workspace
```

测试需要有图形桌面，使用单独的临时目录和随机回环端口。测试命令会打印截图目录。测试界面时请覆盖 900 × 600 及 1280 × 800，确认切换页签不丢失会话、长文件名不遮挡操作按钮。

## 提交前

- 在 PR 中写明原始问题、复现步骤、测试平台和结果。涉及界面时附使用示例数据的截图。
- 涉及 AI 交互时检查实际发送范围，禁止后台自动发送终端内容或执行建议命令。
- 修改依赖时同时提交 pnpm-lock.yaml。修改图标时遵循[资源说明](docs/brand/README.md)。
- 公开讨论限脱敏信息。安全问题请遵循 [SECURITY.md](SECURITY.md)。

## 重拍文档截图

运行 `pnpm build` 后，在支持 2 倍像素密度的桌面上执行 `node tests/electron-smoke.cjs --gallery`。脚本在独立用户目录里创建回环连接，使用模拟 SSH 输出、测试文件和本地模型替身。截图保存到命令打印的临时目录，不会自动覆盖项目文件。请检查截图清晰度、窗口边缘和隐私信息，再把所需的 PNG 放入 docs/preview。
