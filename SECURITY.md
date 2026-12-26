# 安全与隐私

当前 0.1.x 是开发预览，修复优先合入 main。请在隔离环境中使用临时测试账户。发布版本尚未完成独立安全审计。

## 需要了解的限制

- SSH 密码、私钥正文和口令以明文存入用户数据目录的 cola-ssh.db。使用 SSH Agent 可避免在客户端保存私钥正文。删除连接不保证擦除历史数据库页、备份和日志。
- 尚未根据已知主机记录核对 SSH 主机密钥。即使使用 Agent，也应避免访问生产主机或不可信网络。
- 导出的连接 JSON 包含主机、用户名、分组等信息。请勿上传用户数据目录、SSH 配置、日志或连接备份。
- AI 接口密钥与 SSH 凭据分开存储。保存的 API Key 由 Electron safeStorage 处理。AI 功能会把确认发送的内容及当前对话交给指定服务。请检查地址和模型，移除令牌、密钥、个人信息及内部地址。
- 远端输出和模型回复均可能包含不可信内容。请先完整阅读再执行命令。中断 SFTP 上传可能留下不完整文件。

## 报告问题

如果仓库的 Security 页面提供 “Report a vulnerability”，请私下提交受影响的版本、平台、最小复现步骤和影响范围。若入口不可用，请只在 Issues 请求维护者建立私密沟通渠道，切勿公开利用细节、可识别的数据或真实凭据。发现凭据泄露时请立即撤销并更换。

Please report security issues privately through GitHub if available. Otherwise request a private contact channel without posting technical details or secrets.
