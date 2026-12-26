<p align="center"><img src="docs/brand/preview.png" width="100" alt="Cola-ssh"></p>

# Cola-ssh

[Website](https://ganyinglai123.github.io/Cola-ssh/?lang=en) · [简体中文](README.md) · [License](LICENSE) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

A desktop SSH and SFTP client for managing multiple shells, moving files and troubleshooting terminal output. The current interface is in Simplified Chinese.

![SSH tabs and local command suggestions](docs/preview/completion.png)

[Downloads](#download-the-010-preview) · [Feedback](https://github.com/ganyinglai123/Cola-ssh/issues/new/choose) · If Cola-ssh helps you, consider giving it a **Star**.

> [!IMPORTANT]
> **No use by Anthropic or with Claude, Claude Code or other Anthropic models and AI services.** Do not submit this project's code, assets or documentation to those services, even indirectly. The [custom source-available license](LICENSE) permits other users to use, modify, sell and redistribute the software subject to its conditions. The exclusion is incompatible with the [Open Source Definition](https://opensource.org/osd).

## 0.2.0 source preview on main

Open a local shell next to SSH, arrange up to four panes, search scrollback and reconnect in place. Use Cmd+K for quick switching, Cmd+D to split and Cmd+J for parameterized snippets. On Windows use Ctrl+Shift with the same letters. The session menu also offers saved layouts and loopback-only port forwarding. SFTP checks for conflicting edits and reports transfers in both directions.

Verify the fingerprint on first use. Changed host keys block login. New credentials use OS-backed storage or a one-time prompt. Migrate legacy credentials explicitly under Settings → Security. The downloads and screenshots below are for **0.1.0**.

> [!WARNING]
> 0.1.0 downloads only. Saved SSH passwords, private keys and passphrases are stored in plaintext locally. SSH host keys are not verified. Use isolated test hosts and disposable credentials only.

## Download the 0.1.0 preview

| macOS · Apple Silicon | macOS · Intel | Windows x64 | Windows x64 |
| :---: | :---: | :---: | :---: |
| [DMG for M-series](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-mac-arm64.dmg) | [Intel DMG](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-mac-x64.dmg) | [Installer EXE](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-win-x64-setup.exe) | [Portable EXE](https://github.com/ganyinglai123/Cola-ssh/releases/download/v0.1.0/Cola-ssh-0.1.0-win-x64-portable.exe) |

[Release notes and SHA-256 checksums](https://github.com/ganyinglai123/Cola-ssh/releases/tag/v0.1.0). The Mac builds are ad hoc signed and unnotarized. The Windows builds are unsigned.

- Organize hosts, open parallel SSH sessions and view opt-in Linux resource metrics.
- Use arrow keys and Tab to complete common commands locally. Escape dismisses the menu.
- Upload multiple files with individual progress, download files and edit small UTF-8 text files.
- Optionally send a reviewed selection and the current conversation to a configured model. Insert a single-line suggestion at an empty shell prompt and review it before pressing Enter.

### Configure your AI assistant

![AI provider, model and connection settings](docs/preview/ai-settings.png)

### Edit a file while monitoring uploads

![SFTP upload queue](docs/preview/uploading.png)

[Host library](docs/preview/wide-list.png) · [Light theme](docs/preview/light.png) · [Settings](docs/preview/settings.png)

Screenshots use isolated test data.

## Build locally

Tested with Node.js 22.24 and pnpm 12 on macOS arm64. Windows x64 packages are built in CI. End-user installation on Windows is unverified. Install native build tools for your operating system if needed.

```sh
git clone https://github.com/ganyinglai123/Cola-ssh.git
cd Cola-ssh
pnpm install --frozen-lockfile
pnpm run setup:electron
pnpm dev
```

Run `pnpm typecheck`, `pnpm build` and then `pnpm test:smoke` on a desktop with a display. The test uses a temporary profile and loopback SSH, SFTP and AI fixtures. Use `pnpm run pack:dir` for an unpacked app or `pnpm run pack:win` on Windows x64 for NSIS and portable builds.

AI is optional. Configure a compatible endpoint in Settings. The existing Anthropic adapter does not authorize sending project materials to Anthropic. Independent user data is outside the scope of the exclusion. Never share live credentials or private terminal output.
