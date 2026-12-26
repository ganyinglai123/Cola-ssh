// Capture real app views with the smoke test's isolated profile and loopback fixtures.
// After building, run node tests/electron-smoke.cjs --gallery on a Retina desktop.
const fs = require('node:fs');
const assert = require('node:assert/strict');

module.exports = async function gallery({
  app,
  p,
  profile,
  btn,
  nav,
  label,
  txt,
  base,
  files,
  dirs,
  port,
  output,
  columns,
}) {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setSize(1140, 722);
    win.webContents.setZoomFactor(1);
  });
  const shot = async (name) => {
    await p.mouse.move(12, 10);
    await p.waitForTimeout(350);
    const bytes = await p.screenshot({ path: profile + '/' + name + '.png', scale: 'device' });
    const width = bytes.readUInt32BE(16),
      height = bytes.readUInt32BE(20);
    console.log(name, width, height);
    assert.ok(width >= 2200, 'A high DPI display is required for the documentation gallery');
  };
  await txt('连接你的第一台主机').waitFor();
  const hosts = [
    ['Web 网关', '127.0.0.1', 'demo', '开发环境'],
    ['应用服务', '127.0.0.1', 'deploy', '开发环境'],
    ['构建节点', '127.0.0.1', 'runner', '开发环境'],
    ['数据分析', 'analytics.example.test', 'data', '数据服务', 'key'],
    ['PostgreSQL', 'db.example.test', 'postgres', '数据服务', 'agent'],
    ['Redis 缓存', 'cache.example.test', 'ops', '数据服务', 'key'],
    ['预览站点', 'preview.example.test', 'deploy', '测试环境', 'agent'],
    ['集成测试', 'ci.example.test', 'runner', '测试环境', 'key'],
    ['日志中心', 'logs.example.test', 'ops', '基础设施', 'agent'],
    ['备份节点', 'backup.example.test', 'backup', '基础设施', 'key'],
  ].map(([name, host, username, group, authMethod = 'password']) => ({
    name,
    host,
    username,
    group,
    authMethod,
    port: host === '127.0.0.1' ? port : 22,
    password: authMethod === 'password' ? 'demo-test' : undefined,
  }));
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'demo.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(hosts)),
    });
  await btn('收藏 Web 网关').click();
  await btn('收藏 应用服务').click();
  await btn('收藏 PostgreSQL').click();
  await btn('编辑 Web 网关').click();
  await btn('私钥').click();
  await shot('key');
  await btn('取消').click();
  await nav('设置');
  await btn('Tokyo Night').click();
  const size = label('字号');
  await size.press('Home');
  for (let i = 0; i < 6; i++) await size.press('ArrowRight');
  await shot('settings');
  await btn('配置 AI 助手').click();
  await shot('ai-settings');
  await p
    .getByRole('dialog')
    .getByLabel('接口地址（Base URL）')
    .fill(base + '/v1');
  await p.getByRole('dialog').getByLabel('模型名称').fill('local-demo');
  await p.getByRole('dialog').getByLabel('自定义服务无需密钥').check();
  await btn('保存配置').click();
  await p.getByRole('dialog').waitFor({ state: 'hidden' });
  for (const name of ['构建节点', '应用服务', 'Web 网关']) {
    await nav('连接中心');
    await btn(name).click();
    if (name === '构建节点') await btn('信任并保存').click();
    await btn('关闭 ' + name).waitFor();
    await p.locator('.xterm:visible').waitFor();
  }
  await nav('连接中心');
  await shot('wide-list');
  await nav('终端');
  await btn('开启监控').click();
  await txt('40%').waitFor();
  const prompt = 'demo@web-gateway:~/workspace$ ';
  const render = async (lines) => {
    output('\x1b[2J\x1b[H' + lines.join('\r\n'));
    await p.waitForTimeout(300);
  };
  const welcome = [
    'Welcome to Ubuntu 24.04 LTS (GNU/Linux 6.8.0 x86_64)',
    '',
    '  System load:           0.19               Processes:       172',
    '  Usage of /:            32.4% of 128 GB    Users logged in: 1',
    '  Memory usage:          48%                Temperature:     42.2 C',
    '  Swap usage:            0%                 IPv4 address for eth0: 192.0.2.10',
    '',
    prompt + 'docker compose ps',
    '\x1b[1;34mNAME               IMAGE                 STATUS                  PORTS\x1b[0m',
    'gateway            nginx:alpine          \x1b[32mUp 3 hours\x1b[0m              80/tcp',
    'api                node:22-alpine        \x1b[32mUp 3 hours\x1b[0m              3000/tcp',
    'cache              redis:7-alpine        \x1b[32mUp 3 hours\x1b[0m              6379/tcp',
    '',
    prompt + 'git status --short --branch',
    '## \x1b[32mmain\x1b[0m...\x1b[36morigin/main\x1b[0m',
    ' \x1b[33mM\x1b[0m config/nginx.conf',
    '',
    prompt,
  ];
  await render(welcome);
  await shot('term');
  await render([...welcome.slice(0, 13), prompt]);
  await p.locator('.xterm:visible .xterm-helpers textarea').focus();
  await p.keyboard.type('git ');
  await p.getByRole('listbox', { name: '命令提示' }).waitFor();
  await shot('completion');
  await p.keyboard.press('Escape');
  await btn('新建会话').click();
  await shot('session-menu');
  await p.keyboard.press('Escape');
  await btn('关闭 Web 网关').click();
  await shot('close-session');
  await btn('取消').click();
  const problem = 'Failed to start nginx.service';
  const logs = [
    prompt + 'systemctl status nginx',
    '\x1b[31m●\x1b[0m nginx.service - A high performance web server',
    '     Loaded: loaded (/lib/systemd/system/nginx.service)',
    '     Active: \x1b[31mfailed\x1b[0m (Result: exit-code)',
    '    Process: 1824 ExecStartPre=/usr/sbin/nginx -t',
    '        CPU: 14ms',
    '',
    'Dec 26 10:18:07 web-gateway systemd[1]: Starting nginx...',
    'Dec 26 10:18:08 web-gateway nginx[1824]: configuration test failed',
    'Dec 26 10:18:08 web-gateway systemd[1]: Exit status 1',
    '',
    problem,
    '',
    prompt,
  ];
  await render(logs);
  const area = await p.locator('.xterm:visible .xterm-screen').boundingBox();
  const lineHeight =
    (await p
      .locator('.xterm:visible .xterm-helpers textarea')
      .evaluate((el) => parseFloat(el.style.height))) || 21;
  console.log('lineHeight', lineHeight);
  const y = area.y + (logs.indexOf(problem) + 0.5) * lineHeight;
  await p.mouse.move(area.x + 1, y);
  await p.mouse.down();
  await p.mouse.move(area.x + (problem.length * area.width) / columns(), y, { steps: 8 });
  await p.mouse.up();
  await btn('问 AI').click();
  assert.equal(await label('终端选区').inputValue(), problem);
  await shot('ask');
  await btn('发送').click();
  await btn('填入终端').first().waitFor();
  await shot('reply');
  await btn('收起助手').click();
  await render(welcome);
  await nav('设置');
  await btn('亮色').click();
  await nav('终端');
  await shot('light');
  await render([
    ...welcome.slice(0, -1),
    prompt + 'df -h /',
    'Filesystem      Size  Used Avail Use% Mounted on',
    '/dev/vda1       128G   41G   87G  32% /',
    '',
    prompt,
  ]);
  await shot('monitor');
  files.clear();
  dirs.delete('/home/demo/work');
  for (const d of ['config', 'logs', 'public', 'releases']) dirs.add('/home/demo/' + d);
  files.set(
    '/home/demo/nginx.conf',
    Buffer.from(
      [
        '# Web gateway · preview.example.test',
        '',
        'upstream application {',
        '    server 127.0.0.1:3000;',
        '    keepalive 16;',
        '}',
        '',
        'server {',
        '    listen 80;',
        '    server_name preview.example.test;',
        '',
        '    root /srv/web/public;',
        '    index index.html;',
        '',
        '    location / {',
        '        try_files $uri $uri/ /index.html;',
        '    }',
        '',
        '    location /api/ {',
        '        proxy_pass http://application;',
        '        proxy_set_header Host $host;',
        '    }',
        '}',
      ].join('\n'),
    ),
  );
  for (const [f, len] of [
    ['compose.yaml', 1275],
    ['Makefile', 622],
    ['README.md', 4281],
    ['deploy.sh', 842],
    ['package.json', 1310],
    ['server.js', 3545],
  ])
    files.set('/home/demo/' + f, Buffer.alloc(len, 32));
  await nav('文件');
  await txt('nginx.conf').dblclick();
  await label('文件内容').waitFor();
  await shot('files');
  const batch = ['index.html', 'styles.css', 'archive.bin', 'manifest.json'];
  for (const [i, f] of batch.entries())
    fs.writeFileSync(profile + '/' + f, Buffer.alloc([4200, 22624, 1572864, 1234][i], 32));
  await app.evaluate(
    ({ dialog }, paths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
    },
    batch.map((f) => profile + '/' + f),
  );
  await btn('上传').click();
  await p.waitForFunction(() => document.querySelectorAll('.uploads progress')[2]?.value >= 40);
  await shot('uploading');
  await txt('上传完成').waitFor();
  await shot('uploaded');
};
