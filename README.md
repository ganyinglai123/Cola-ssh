<p align="center"><img src="docs/brand/preview.png" width="112" alt="Cola-ssh"></p>
<h1 align="center">Cola-ssh</h1>
<p align="center">适用于 macOS 和 Windows 的多会话 SSH 客户端，支持本地命令补全、SFTP 文件传输和可选的 AI 助手。</p>
<p align="center"><a href="https://ganyinglai123.github.io/Cola-ssh/">官网</a> · <a href="README.en.md">English</a> · <a href="#从源码运行">从源码运行</a> · <a href="CONTRIBUTING.md">参与贡献</a> · <a href="SECURITY.md">安全说明</a> · <a href="LICENSE">License</a></p>

![Cola-ssh 多会话终端与命令补全](docs/preview/completion.png)

[下载安装包](#下载-010-预览版) · [查看功能](#管理主机与会话) · [反馈建议](https://github.com/ganyinglai123/Cola-ssh/issues/new/choose)　如果这个工具对你有用，欢迎点右上角的 **Star**。

> [!IMPORTANT]
> **禁止 Anthropic 使用本项目。禁止将本项目代码、文档和资源交给 Claude、Claude Code 或其他 Anthropic 模型及服务处理。** 详见 [许可条款](LICENSE)。
>
> **No use by Anthropic or with Claude / Claude Code.** This project is source-available under a custom license.

## 0.2.0 · main 分支预览

- 终端支持本机 Shell、SSH 同屏、最多四格分屏、搜索、标签重排和断线重连。
- 用 ⌘K 快速切换、⌘D 分屏、⌘J 打开命令库。Windows 使用 Ctrl+Shift 加对应字母。会话菜单提供布局保存、恢复和本地端口转发。
- 文件传输列表显示双向进度，支持取消和重试。保存文本前检查远程内容，避免直接覆盖已变更的文件。
- SSH 首次连接需手动核对主机指纹，指纹变化时阻止登录。可用系统加密保存凭据或每次填写。旧凭据需手动从「设置 → 安全」迁移。
- AI 助手支持流式显示、停止生成、重新生成，以及发送前的常见凭据遮盖。请始终自行检查发送内容。

以下安装包和截图来自 0.1.0。新版功能请按[源码运行说明](#从源码运行)试用。

> [!WARNING]
> **0.1.0 开发预览，请仅使用隔离测试环境。** 保存的 SSH 密码、私钥和私钥口令会明文写入本机 SQLite，客户端尚未校验服务器主机密钥。请勿连接生产服务器或保存真实敏感凭据。详见[安全说明](SECURITY.md)。

## 下载 0.1.0 预览版

| macOS · Apple Silicon | macOS · Intel | Windows x64 | Windows x64 |
| :---: | :---: | :---: | :---: |
| [M 系列芯片 DMG](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-mac-arm64.dmg) | [Intel DMG](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-mac-x64.dmg) | [安装版 EXE](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-win-x64-setup.exe) | [便携版 EXE](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-win-x64-portable.exe) |

[发布说明与 SHA-256 校验文件](https://github.com/ganyinglai123/Cola-ssh/releases/tag/v0.1.0) · macOS 仅有临时签名，未经 Apple 公证。Windows 未做发布者签名。

[查看终端原图](docs/preview/completion.png) · [亮色主题](docs/preview/light.png) · [终端设置](docs/preview/settings.png)

## 管理主机与会话

用分组、收藏和搜索找到主机。点击终端标签旁的 + 可以再开一个同主机会话。底栏按需显示远端 Linux 主机的 CPU、内存、磁盘和负载。

![连接中心的主机分组、收藏和在线会话](docs/preview/wide-list.png)

## 终端补全与 AI 助手

常用命令在本机匹配。用 ↑ ↓ 选择、Tab 补全、Esc 收起。没有候选时 Tab 交给远端 Shell。

选中报错，点击“问 AI”，删去敏感内容后手动发送。单行命令可填入原会话的空提示符，自己检查并按回车执行。

![AI 助手的自定义服务、模型和连接测试选项](docs/preview/ai-settings.png)

## 文件编辑与批量传输

在文件页通过 SFTP 上传、下载或编辑小型 UTF-8 文本。批量上传显示逐文件进度，遇到同名文件会拒绝覆盖并继续下一项。

![SFTP 文件列表、配置编辑器与实时上传进度](docs/preview/uploading.png)

以上为 2280 × 1444 的应用实拍截图，可点击查看原图。截图来自隔离测试环境。基础 SSH、命令提示和 SFTP 功能无需配置 AI。

## 从源码运行

使用 Node.js 22.24 或更高版本和 pnpm 12。0.2.0 已在 Apple Silicon 上完成本地桌面测试，Windows 交互仍需真机验证。

```sh
git clone https://github.com/ganyinglai123/Cola-ssh.git
cd Cola-ssh
pnpm install --frozen-lockfile
pnpm run setup:electron
pnpm dev
```

用 `pnpm run preview` 启动独立预览，主机及设置与常规启动分开。macOS 首次使用系统加密时可能需要确认钥匙串访问。

| 命令 | 作用 |
| --- | --- |
| `pnpm typecheck` | TypeScript 检查 |
| `pnpm build` | 构建主进程、渲染进程和 preload |
| `pnpm test:smoke` | 构建后在有图形桌面的本机运行隔离测试 |
| `pnpm run pack:dir` | 生成当前平台的应用目录 |
| `pnpm run pack` | 在 macOS 生成 DMG 和 ZIP |
| `pnpm run pack:win` | 在 Windows x64 生成安装版和便携版 |

打包结果在 `release/`，上述命令均不自动发布。

## AI 和数据

在“设置 → 配置 AI 助手”中填写服务地址、模型和密钥。也可连接免密的本地 OpenAI 兼容服务。测试连接会发送简短请求，保存后可以在独立聊天页或会话侧栏使用。切换并保存服务配置会清空当前对话。

- 命令补全匹配内置词表，无需将键入内容发给模型。普通聊天会发送当前对话，终端问答会发送经确认的选区和本次对话。
- 接口适配与项目代码授权是两件事。项目中保留了 Anthropic 接口适配器。**不得通过它或任何代理把本项目内容提交给 Claude。** 与本项目无关的独立用户数据不受该条款限制。
- AI 密钥通过 Electron safeStorage 保存。使用环境变量时，请在启动应用前设置，[.env.example](.env.example) 仅为示例。
- 连接导出会移除认证字段，仍含主机、端口和用户名。请勿公开导出文件。

## 许可与贡献

[Cola-ssh Source Available License 1.0](LICENSE) 允许符合条件的个人和组织使用、修改、商用和再分发。再分发须保留版权声明、完整许可和相同限制，并标明修改。第三方依赖遵循各自许可。

授权排除 Anthropic 及许可中定义的关联方，禁止直接或间接使用 Claude 等 Anthropic 服务处理本项目，包括索引、代码审查、训练、微调和推理。因此本项目按源码公开方式发布，不符合 [OSI 开源定义第 5 条](https://opensource.org/osd)。以英文 LICENSE 为准。

欢迎查阅[贡献指南](CONTRIBUTING.md)、[更新记录](CHANGELOG.md)、[界面设计](DESIGN.md)和[图标说明](docs/brand/README.md)。
