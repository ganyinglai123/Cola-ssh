# Cola-ssh 应用图标

![Cola-ssh](preview.png)

薄荷绿 C 的下端延伸为命令行光标，白色尖括号表示终端提示符。使用内置 imagegen 生成[透明 PNG 原图](../../build/icon.png)，[原始提示词](prompt.txt)随项目保存。构建及运行应用无需图像服务。

## 维护

在项目根目录运行 `pnpm install --frozen-lockfile`。如果替换原图，请提供至少 1024 像素的方形透明 PNG，然后运行 `pnpm icons`。脚本使用 Electron 的 nativeImage 生成以下文件，需要桌面环境。原图与导出文件一起保留，常规构建直接使用现有文件。

| 文件 | 用途 |
| --- | --- |
| build/icon.png | 源文件、开发版 Dock 和窗口 |
| build/icon.icns | macOS 应用包，含 Retina 尺寸 |
| build/icon.ico | Windows 应用、快捷方式、安装和卸载程序，含 16、20、24、32、40、48、64、96、128、256 像素 |
| src/renderer/brand.png | 64 像素标题栏图标 |
| docs/brand/preview.png | 256 像素预览 |

## 本地构建

- 运行 `pnpm dev` 预览。Dock 和任务栏图标在主进程启动时加载，请先结束需要保留的 SSH 会话再重启。
- 在 macOS 运行 `pnpm run pack:dir` 生成本机架构的应用目录。
- 在 Windows x64 运行 `pnpm run pack:win` 生成 NSIS 安装版和便携版。请在目标平台安装依赖，使 better-sqlite3 等原生模块与 Electron 平台和架构匹配。

构建产物位于 release 目录。这两个打包命令都禁用自动发布。
