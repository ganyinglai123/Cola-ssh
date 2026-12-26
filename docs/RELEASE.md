### 选择安装包

| 系统 | 文件名结尾 | 安装方式 |
| --- | --- | --- |
| macOS · Apple 芯片（M 系列） | `mac-arm64.dmg` | 打开镜像并拖入 Applications |
| macOS · Intel | `mac-x64.dmg` | 打开镜像并拖入 Applications |
| Windows · 64 位 Intel / AMD | `win-x64-setup.exe` | 安装向导，可选择安装位置 |
| Windows · 64 位免安装 | `win-x64-portable.exe` | 直接启动，仍会在用户目录保存数据 |

本次预览支持 SSH 多会话、本地命令提示、SFTP 批量上传进度和可选的 AI 选区排障。AI 需自行配置接口。提供 SHA256SUMS.txt 供核对文件完整性。

> [!WARNING]
> 开发预览，仅供隔离测试。SSH 密码、私钥和口令明文保存在本机，尚未校验 SSH 主机密钥。请勿使用生产账户或保存真实敏感凭据。macOS 仅使用临时签名，未经 Apple 公证。Windows 未使用发布者证书签名。系统可能会阻止启动。

**许可限制**　禁止 Anthropic 使用本项目，禁止将项目代码、文档或资源交给 Claude、Claude Code 等 Anthropic 服务处理。完整条款见随附 LICENSE。

Desktop preview for macOS (Apple silicon / Intel) and Windows x64 (installer / portable). Use disposable credentials on isolated hosts only. Saved SSH secrets are stored in plaintext and SSH host keys are not verified. No use by Anthropic or with Claude. See LICENSE.
