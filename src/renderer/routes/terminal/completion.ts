import { atomWithStorage } from 'jotai/utils';
import type { Terminal } from '@xterm/xterm';

export const completionEnabled = atomWithStorage('cola-command-completion', true, undefined, { getOnInit: true });

// Only inspect the echoed line at a shell prompt. Never capture keystrokes or query the host.
export function commandLine(term: Terminal) {
  const b = term.buffer.active;
  if (b.type !== 'normal' || term.options.disableStdin) return;
  const line = b.getLine(b.baseY + b.cursorY);
  if (!line || line.isWrapped || line.translateToString(true, b.cursorX)) return;
  const text = line.translateToString(false, 0, b.cursorX);
  const match = /^(?:(?:[\w.-]+@[\w.-]+(?::[^#$%]*)?|\[[^\]]+\]|[\w./~-]+(?: [\w./~-]+)?)?[#$%]|❯|➜ [\w./~-]+) (.*)$/.exec(text);
  return match?.[1];
}

const dictionary: Record<string, Record<string, string>> = {
  '': {
    ls: '列出目录内容', cd: '切换目录', pwd: '显示当前目录', cat: '查看文件内容', less: '分页阅读',
    tail: '查看文件末尾', head: '查看文件开头', grep: '搜索文本', find: '查找文件', mkdir: '创建目录',
    cp: '复制文件', mv: '移动或改名', chmod: '修改权限', chown: '修改所有者', ln: '创建链接',
    tar: '打包或解压', unzip: '解压 ZIP 文件', touch: '创建文件或更新时间', vim: '编辑文件', nano: '编辑文件',
    df: '查看磁盘空间', du: '统计目录大小', free: '查看内存占用', top: '实时查看进程', htop: '交互式进程列表',
    ps: '查看进程', uptime: '运行时间与负载', uname: '查看系统信息', whoami: '查看当前用户', history: '查看命令历史',
    systemctl: '管理系统服务', journalctl: '查看系统日志', sudo: '以其他用户身份运行', service: '管理服务',
    ssh: '连接远程主机', scp: '复制远程文件', rsync: '同步文件', ss: '查看套接字', ip: '查看网络配置',
    curl: '发送网络请求', wget: '下载文件', ping: '测试网络连通性', lsof: '查看打开的文件', netstat: '网络状态',
    git: '版本管理', docker: '管理容器', kubectl: '管理 Kubernetes', nginx: 'Web 服务器', tmux: '终端复用',
    apt: '管理软件包', yum: '管理软件包', npm: '管理 Node.js 依赖', pnpm: '管理 Node.js 依赖',
    python3: '启动 Python', pip: '管理 Python 包', node: '运行 JavaScript', pm2: '管理进程',
  },
  ls: { '-la': '列出全部文件及详情', '-lh': '显示易读的文件大小', '-lah': '含隐藏文件与大小', '-lt': '按修改时间排序' },
  df: { '-h': '显示易读的磁盘容量', '-i': '显示 inode 用量', '-Th': '包括文件系统类型' },
  du: { '-sh': '汇总目录大小', '-h': '逐目录显示大小' },
  ps: { aux: '查看所有进程及资源占用', '-ef': '查看完整进程列表' },
  free: { '-h': '以易读单位查看内存', '-m': '以 MiB 为单位' },
  tail: { '-f': '持续跟踪日志', '-n': '指定末尾行数', '-F': '跟踪轮转日志' },
  grep: { '-n': '显示行号', '-i': '忽略大小写', '-r': '递归查找' },
  mkdir: { '-p': '同时创建上级目录' }, uname: { '-a': '显示全部系统信息' },
  curl: { '-I': '获取响应头', '-L': '跟随重定向', '-v': '显示详细请求过程' },
  ss: { '-lntp': '查看 TCP 监听端口和进程', '-tulpn': '查看 TCP 和 UDP 监听端口' },
  ip: { addr: '查看 IP 地址', route: '查看路由表', link: '查看网卡' },
  systemctl: { status: '查看服务状态', restart: '重启服务', start: '启动服务', stop: '停止服务', enable: '设置开机启动', 'list-units': '列出单元', 'daemon-reload': '重载单元配置' },
  journalctl: { '-u': '按服务查询日志', '-f': '跟踪新日志', '-xe': '查看末尾和解释', '-b': '查看本次启动日志' },
  docker: { ps: '查看运行中的容器', logs: '查看容器日志', exec: '在容器内运行命令', compose: '管理多容器应用', images: '列出镜像', stats: '查看资源占用', inspect: '查看详细配置', restart: '重启容器', pull: '拉取镜像' },
  'docker ps': { '-a': '包括已停止的容器' }, 'docker logs': { '-f': '跟踪日志', '--tail': '限制行数' },
  'docker compose': { ps: '查看容器状态', logs: '查看服务日志', 'up -d': '后台启动', restart: '重启服务' },
  git: { status: '查看工作区状态', log: '查看提交记录', diff: '查看改动', branch: '列出分支', checkout: '检出分支或文件', switch: '切换分支', pull: '拉取更新', push: '推送提交', clone: '克隆仓库', add: '暂存改动', commit: '提交改动', fetch: '获取远端更新', stash: '暂存工作进度' },
  'git log': { '--oneline': '每个提交显示一行', '--stat': '查看变更统计' },
  apt: { update: '更新软件包索引', install: '安装软件包', search: '搜索软件包', list: '列出软件包', upgrade: '升级软件包' },
  kubectl: { get: '列出资源', describe: '查看资源详情', logs: '查看容器日志', exec: '运行容器命令' },
  'kubectl get': { pods: '查看 Pod', nodes: '查看节点', services: '查看服务' },
  nginx: { '-t': '检查配置语法', '-s reload': '重新载入配置' },
  npm: { install: '安装依赖', run: '运行脚本', 'run dev': '启动开发服务', 'run build': '构建项目', test: '运行测试' },
  pnpm: { install: '安装依赖', dev: '启动开发服务', build: '构建项目', add: '添加依赖' },
  pm2: { list: '查看进程', logs: '查看日志', restart: '重启进程' },
};

export function candidates(line: string) {
  const input = line.trimStart().replace(/^sudo +/, '');
  if (!input || !/^[\w -]+$/.test(input)) return [];
  const split = input.lastIndexOf(' ') + 1;
  const group = input.slice(0, split).trim().replace(/ +/g, ' ');
  if (!Object.hasOwn(dictionary, group)) return [];
  const prefix = input.slice(split);
  return Object.entries(dictionary[group])
    .filter(([word]) => word.startsWith(prefix) && word !== prefix)
    .map(([word, description]) => ({ word, description, suffix: word.slice(prefix.length) }));
}
