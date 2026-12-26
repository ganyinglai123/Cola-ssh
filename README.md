<p align="center"><img src="docs/brand/preview.png" width="112" alt="Cola-ssh"></p>
<h1 align="center">Cola-ssh</h1>
<p align="center">macOS 和 Windows 的 SSH / SFTP 客户端。选中报错问 AI，命令填回原会话，按回车才执行。</p>
<p align="center"><a href="https://ganyinglai123.github.io/Cola-ssh/">官网</a> · <a href="README.en.md">English</a> · <a href="#从源码运行">从源码运行</a> · <a href="CONTRIBUTING.md">参与贡献</a> · <a href="SECURITY.md">安全说明</a> · <a href="LICENSE">License</a></p>

<p align="center"><a href="https://ganyinglai123.github.io/Cola-ssh/?lang=zh#demo"><img src="docs/demo/nginx.gif" width="880" alt="选中 Nginx 启动报错，确认发送，填回 nginx -t，手动回车后定位到配置第 42 行"></a></p>

**[看 18 秒高清演示](https://ganyinglai123.github.io/Cola-ssh/?lang=zh#demo)** · 演示使用模拟主机和模型回复。喜欢这个操作方式，欢迎点右上角的 **Star**，也欢迎[告诉我你最想解决的终端问题](https://github.com/ganyinglai123/Cola-ssh/issues/new/choose)。

> [!IMPORTANT]
> **禁止 Anthropic 使用本项目。禁止将本项目代码、文档和资源交给 Claude、Claude Code 或其他 Anthropic 模型及服务处理。** 详见 [许可条款](LICENSE)。
>
> **No use by Anthropic or with Claude / Claude Code.** This project is source-available under a custom license.

> [!WARNING]
> **0.1.0 开发预览，请仅使用隔离测试环境。** 保存的 SSH 密码、私钥和私钥口令会明文写入本机 SQLite，客户端尚未校验服务器主机密钥。请勿连接生产服务器或保存真实敏感凭据。详见[安全说明](SECURITY.md)。

## 下载 0.1.0 预览版

| macOS · Apple Silicon | macOS · Intel | Windows x64 | Windows x64 |
| :---: | :---: | :---: | :---: |
| [M 系列芯片 DMG](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-mac-arm64.dmg) | [Intel DMG](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-mac-x64.dmg) | [安装版 EXE](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-win-x64-setup.exe) | [便携版 EXE](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-win-x64-portable.exe) |

[发布说明与 SHA-256 校验文件](https://github.com/ganyinglai123/Cola-ssh/releases/tag/v0.1.0) · macOS 仅有临时签名，未经 Apple 公证。Windows 未做发布者签名。

![终端中的本地 Git 命令提示和登录信息高亮](docs/preview/completion.png)

[查看终端原图](docs/preview/completion.png) · [亮色主题](docs/preview/light.png) · [终端设置](docs/preview/settings.png)

## 管理主机与会话

用分组、收藏和搜索找到主机。点击终端标签旁的 + 可以再开一个同主机会话。底栏按需显示远端 Linux 主机的 CPU、内存、磁盘和负载。

![连接中心的主机分组、收藏和在线会话](docs/preview/wide-list.png)

## 终端补全与 AI 排障

输入 `git ` 或 `systemctl ` 后，用 ↑ ↓ 选择、Tab 补全、Esc 收起。没有候选时 Tab 交给远端 Shell。

选中报错，点击“问 AI”，删去敏感内容后手动发送。单行命令可填入原会话的空提示符，自己检查并按回车执行。

![终端与 AI 助手并排分析 Nginx 启动失败](docs/preview/reply.png)

## 文件编辑与批量传输

在文件页通过 SFTP 上传、下载或编辑小型 UTF-8 文本。批量上传显示逐文件进度，遇到同名文件会拒绝覆盖并继续下一项。

![SFTP 文件列表、配置编辑器与实时上传进度](docs/preview/uploading.png)

以上为 2280 × 1444 的应用实拍截图，可点击查看原图。演示使用回环测试服务、示例主机与模拟回复。基础 SSH、命令提示和 SFTP 功能无需配置 AI。

## 从源码运行

本地验证环境为 macOS Apple Silicon、Node.js 22.24、pnpm 12。Windows x64 已在构建环境验证原生模块，尚未完成真机交互验证。建议在目标操作系统中安装依赖。编译原生扩展时可能需要 Python 和系统 C++ 构建工具。

```sh
git clone https://github.com/ganyinglai123/Cola-ssh.git
cd Cola-ssh
pnpm install --frozen-lockfile
pnpm run rebuild:native
pnpm dev
```

如果遇到 `NODE_MODULE_VERSION` 不匹配，请关闭开发窗口后重新运行 `pnpm run rebuild:native`。升级 Electron 或切换 CPU 架构后也需要重新构建原生模块。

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
