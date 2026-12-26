const { Server, utils } = require('ssh2');
const { _electron } = require('playwright-core');
const path = require('node:path');
const os = require('node:os');
const gallery = process.argv.includes('--gallery');
const suite = ['security','workspace','files','assistant','profiles','reliability','showcase'].find(key => process.argv.includes('--' + key));
const checks = suite ? require('./' + suite + '.cjs') : undefined;
async function start() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cola-test-'));
  console.log('Test data and screenshots', profile);
  if (checks?.before) checks.before(profile, server.address().port);
  const app = await _electron.launch({
    executablePath: process.env.COLABIN || require('electron'),
    args: [
      ...(process.env.COLABIN ? [] : ['.']),
      ...(gallery ? ['--force-device-scale-factor=2'] : []),
      ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
      '--user-data-dir=' + profile,
    ],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      SHELL: process.platform === 'win32' ? undefined : '/bin/sh',
      ZDOTDIR: profile,
      HISTFILE: path.join(profile, 'history'),
      ENV: '', BASH_ENV: '',
      VITE_DEV_SERVER: '',
      ANTHROPIC_API_KEY: '',
      OPENAI_API_KEY: '',
    },
    timeout: 15000,
  });
  const p = await app.firstWindow({ timeout: 10000 });
  const userDir = await app.evaluate(({ app }) => app.getPath('userData'));
  if (fs.realpathSync(userDir) !== fs.realpathSync(profile)) {
    await app.close();
    throw new Error('Refusing to run without an isolated profile');
  }
  p.setDefaultTimeout(10500);
  return { app, p, profile };
}
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const files = new Map([
  ['/home/demo/readme.txt', Buffer.from('中文长内容\r\nsecond line here')],
  ['/home/demo/notes.txt', Buffer.from('第二个文件')],
  ['/home/demo/bin', Buffer.from([0, 1, 2])],
]);
const dirs = new Set(['/home/demo', '/home', '/', '/home/demo/work']);
let samples = 0,
  shell,
  connections = 0,
  received = '',
  windows = [];
function serve(s) {
  const attrs = (f) => ({
    mode: dirs.has(f) ? 0o40755 : 0o100644,
    size: files.get(f)?.length || 0,
    mtime: 1798350012,
    atime: 1798350012,
    uid: 1000,
    gid: 1000,
  });
  const sent = new Set();
  s.on('REALPATH', (i, path) =>
    s.name(i, [{ filename: path === '.' ? '/home/demo' : path, attrs: {}, longname: '' }]),
  );
  s.on('OPENDIR', (i, path) => {
    sent.delete(path);
    dirs.has(path) ? s.handle(i, Buffer.from(path)) : s.status(i, 2);
  });
  s.on('READDIR', (i, h) => {
    let dir = h.toString();
    if (sent.has(dir)) return s.status(i, 1);
    sent.add(dir);
    let entries = [...dirs, ...files.keys()]
      .filter((p) => p !== dir && require('path').dirname(p) === dir)
      .map((f) => ({ filename: f.split('/').at(-1), longname: '', attrs: attrs(f) }));
    if (entries.length) s.name(i, entries);
    else s.status(i, 1);
  });
  s.on('LSTAT',(i,f) => files.has(f) || dirs.has(f) ? s.attrs(i,attrs(f)) : s.status(i,2));
  s.on('RENAME',(i,from,to) => {
    if (!files.has(from) || files.has(to)) return s.status(i,4);
    files.set(to,files.get(from)); files.delete(from); s.status(i,0);
  });
  s.on('CLOSE', (i) => s.status(i, 0));
  s.on('OPEN', (i, f, flags) => {
    const m = utils.sftp.flagsToString(flags);
    if (m.includes('x') && files.has(f)) return s.status(i, 4);
    if (m.startsWith('w')) files.set(f, Buffer.alloc(0));
    if (!files.has(f)) return s.status(i, 2);
    s.handle(i, Buffer.from(f));
  });
  s.on('READ', (i, h, o, l) => {
    let b = files.get(String(h));
    o >= b.length ? s.status(i, 1) : s.data(i, b.subarray(o, o + l));
  });
  s.on('WRITE', (i, h, o, b) => {
    files.set(String(h), Buffer.concat([files.get(String(h)).subarray(0, o), b]));
    if (String(h).endsWith('.part')) setTimeout(() => s.status(i, 0), 65);
    else s.status(i, 0);
  });
  s.on('MKDIR', (i, f) => {
    dirs.add(f);
    s.status(i, 0);
  });
  s.on('RMDIR', (i, f) => {
    dirs.delete(f);
    s.status(i, 0);
  });
  s.on('REMOVE', (i, f) => {
    files.delete(f);
    s.status(i, 0);
  });
  s.on('FSTAT', (i, h) => s.attrs(i, attrs(String(h))));
}
let firstShell;
let auths = 0;
const hostKey = utils.generateKeyPairSync('ed25519');
const server = new Server({ hostKeys: [hostKey.private] }, (client) => {
  client
    .on('error', () => {})
    .on('authentication', (ctx) => {
      auths++;
      if (ctx.username === 'two-step' && ctx.method === 'keyboard-interactive') {
        ctx.prompt([{ prompt: '动态验证码', echo: false }], answers => answers[0] === '123456' ? ctx.accept() : ctx.reject());
      } else if (ctx.username !== 'two-step' && ctx.method === 'password' && ctx.password === 'demo-test') ctx.accept();
      else ctx.reject();
    })
    .on('ready', () => {
      client.on('tcpip', (accept, reject, info) => {
        if (info.destIP !== '127.0.0.1' || info.destPort !== 8808) return reject();
        const stream = accept();
        stream.on('data', data => stream.write(data));
        stream.on('error', () => {});
      });
      client.on('session', (accept) => {
        const se = accept();
        se.on('pty', (a, r, info) => {
          windows.push(info.cols);
          a?.();
        })
          .on('env', (a) => a?.())
          .on('window-change', (a, r, info) => {
            windows.push(info.cols);
            a?.();
          });
        se.on('shell', (accept) => {
          connections++;
          const stream = (shell = accept());
          firstShell ??= stream;
          stream.write(
            [
              'Welcome to Ubuntu 24.04 LTS (local test)',
              '',
              '  System load:          0.19              Processes:     172',
              '  Usage of /:           1.9% of 234.18GB',
              '  Memory usage:         6%',
              '  Swap usage:           0%',
              '  Temperature:          44.4 C',
              '  Users logged in:      0',
              '  IPv4 address for eth0: 192.0.2.10',
              '  IPv6 address for eth0: 2001:db8::42',
              '',
              'Documentation: https://ubuntu.com/server',
              '54 updates can be applied immediately.',
              '1 additional security update can be applied.',
              '*** System restart required ***',
              'Last login: Sat Dec 26 15:29:45 2026 from 192.0.2.1',
              'READY-' + connections + ' 中文登录 ' + '\x1b[35mERROR\x1b[0m',
              'root@demo:~# ',
            ].join('\r\n'),
          );
          stream.on('data', (d) => {
            received += String(d);
            stream.write(d);
          });
        });
        se.on('exec', (accept, reject, info) => {
          if (!info.command.includes('/proc/stat')) return reject();
          const chan = accept();
          samples++;
          chan.write(
            1000 +
              samples * 100 +
              ' ' +
              (500 + samples * 60) +
              '\n8192000 4096000\n104857600 10485760\n0.34\n',
          );
          chan.exit(0);
          chan.end();
        });
        se.on('sftp', (a) => serve(a()));
      });
    });
});
const requests = [];
const api = require('node:http').createServer((req, res) => {
  let data = '';
  req.on('data', (chunk) => {
    data += chunk;
  });
  req.on('end', () => {
    const messages = JSON.parse(data).messages;
    const answer =
      messages[0]?.role === 'system'
        ? 'Nginx 服务启动失败。先查看当前状态和最近几条日志。\n```bash\nsystemctl status nginx\n```\n如果状态里没有具体原因，再检查服务日志。\n```sh\njournalctl -u nginx -n 30\n```'
        : 'OpenAI mock';
    requests.push({
      messages,
      path: req.url,
      model: JSON.parse(data).model,
      auth: req.headers.authorization,
      key: req.headers['x-api-key'],
    });
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify(
        req.url === '/v1/messages'
          ? { content: [{ type: 'text', text: 'Anthropic mock' }] }
          : { choices: [{ message: { content: answer } }] },
      ),
    );
  });
});

async function test() {
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + api.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { app, p, profile } = await start();
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  const shot = (name) => p.screenshot({ path: profile + '/' + name + '.png', scale: 'css' });
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const nav = (name) => p.locator('nav').getByText(name, { exact: false }).click();
  const label = (name) => p.getByLabel(name, { exact: true });
  const txt = (name) => p.getByText(name, { exact: true });
  const check = async (name) => {
    await p.waitForTimeout(240);
    await shot(name);
  };
  try {
    if (checks) {
      await checks({
        app,p,profile,btn,nav,label,txt,base,files,dirs,port: server.address().port,check,
        shell: () => shell, firstShell: () => firstShell, received: () => received, windows, requests,
        count: () => connections, auths: () => auths,
      });
      assert.deepEqual(errors, []);
      console.log('PASS', suite);
      return;
    }
    if (gallery) {
      await require('./gallery.cjs')({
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
        port: server.address().port,
        output: (text) => shell.write(text),
        columns: () => windows.at(-1),
      });
      assert.deepEqual(errors, []);
      return;
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 600));
    await txt('连接你的第一台主机').waitFor();
    await check('empty');
    await btn('新建连接').click();
    await btn('私钥').click();
    await check('key');
    await btn('密码').click();
    await label('连接名称').fill('本地测试');
    await label('主机地址').fill('127.0.0.1');
    await label('端口').fill(String(server.address().port));
    await label('密码').fill('demo-test');
    await btn('保存并连接').click();
    await txt('验证服务器身份').waitFor();
    const fingerprint = 'SHA256:' + require('node:crypto').createHash('sha256')
      .update(utils.parseKey(hostKey.private).getPublicSSH()).digest('base64').replace(/=+$/, '');
    await txt(fingerprint).waitFor();
    assert.equal(connections, 0);
    await check('trust');
    await btn('信任并保存').click();
    await p.locator('.xterm').waitFor();
    await check('term');
    await p.keyboard.type('git ');
    const tips = p.getByRole('listbox', { name: '命令提示' });
    await tips.waitFor();
    await check('completion');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Tab');
    await p.waitForTimeout(200);
    assert.equal(received, 'git log');
    shell.write('\r\nroot@demo:~# ');
    await p.waitForTimeout(130);
    await p.keyboard.type('sys');
    await tips.waitFor();
    await p.keyboard.press('Escape');
    await tips.waitFor({ state: 'hidden' });
    await p.keyboard.press('Tab');
    await p.waitForTimeout(180);
    assert.ok(received.endsWith('sys\t'));
    shell.write('\r\nroot@demo:~# ');
    await p.keyboard.type('echo check');
    await p.waitForTimeout(200);
    console.log('terminal', received, windows);
    assert.match(received, /echo check/);
    assert.ok(windows.length > 1);
    await p.locator('.xterm-decoration').first().waitFor({ state: 'attached' });
    await btn('新建会话').click();
    await check('session-menu');
    await btn('新建 SSH 连接').click();
    await p.getByRole('dialog', { name: '新建 SSH 连接' }).waitFor();
    await btn('取消').click();
    await nav('终端');
    await btn('新建会话').click();
    await txt('新开同主机会话').click();
    await btn('关闭 本地测试 (2)').waitFor();
    assert.equal(connections, 2);
    await btn('关闭 本地测试 (2)').click();
    await btn('关闭会话').waitFor();
    await check('close-session');
    await p.keyboard.press('Escape');
    await btn('关闭 本地测试 (2)').click();
    await btn('关闭会话').click();
    await btn('关闭 本地测试 (2)').waitFor({ state: 'detached' });
    await nav('连接中心');
    await btn('编辑 本地测试').click();
    await label('主机分组').fill('测试');
    await btn('仅保存').click();
    await btn('进入终端').click();
    await nav('文件');
    shell = firstShell;
    shell.write('\r\nBACKLOG\r\n');
    await txt('readme.txt').dblclick();
    await label('文件内容').waitFor();
    assert.match(await label('文件内容').inputValue(), /中文长内容/);
    await check('files');
    const initialText=files.get('/home/demo/readme.txt');
    files.set('/home/demo/readme.txt',Buffer.from('changed on server'));
    await label('文件内容').fill('短\n行');
    await btn('保存').click();
    await p.getByText(/远端内容已变更/).waitFor();
    assert.equal(String(files.get('/home/demo/readme.txt')),'changed on server');
    files.set('/home/demo/readme.txt',initialText);
    await nav('连接中心');
    await check('list');
    await btn('进入终端').click();
    await check('back');
    assert.equal(connections, 2);
    await nav('文件');
    assert.equal(await label('文件内容').inputValue(), '短\n行');
    await btn('保存').click();
    await txt('已保存').waitFor();
    assert.equal(String(files.get('/home/demo/readme.txt')), '短\r\n行');
    await txt('bin').dblclick();
    await p.getByRole('alert').waitFor();
    await btn('新建目录').click();
    await label('目录名').fill('新文件夹');
    await btn('创建').click();
    await txt('新文件夹').dblclick();
    await txt('/home/demo/新文件夹').waitFor();
    await label('上级目录').click();
    await txt('notes.txt').waitFor();
    fs.writeFileSync(profile + '/upload.txt', 'test upload');
    fs.writeFileSync(profile + '/archive.bin', Buffer.alloc(1024 * 1024, 8));
    fs.writeFileSync(profile + '/empty.txt', '');
    fs.writeFileSync(profile + '/readme.txt', 'do not overwrite');
    await app.evaluate(({ dialog }, profile) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: ['archive.bin', 'readme.txt', 'upload.txt', 'empty.txt'].map(
          (name) => profile + '/' + name,
        ),
      });
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: profile + '/download.txt' });
    }, profile);
    await btn('上传').click();
    const uploads = p.locator('.uploads');
    await uploads.locator('progress[value]:not([value="0"]):not([value="100"])').first().waitFor();
    await check('uploading');
    await nav('终端');
    await btn('关闭 本地测试').click();
    await p.getByText(/传输会中断/).waitFor();
    await btn('取消').click();
    await nav('文件');
    await uploads.getByText('3 / 4 完成').waitFor();
    await uploads.getByText('1 失败').waitFor();
    assert.equal(files.get('/home/demo/archive.bin').length, 1024 * 1024);
    assert.equal(String(files.get('/home/demo/readme.txt')), '短\r\n行');
    assert.equal(files.get('/home/demo/empty.txt').length, 0);
    await check('uploaded');
    await uploads.getByText('清除已结束').click();
    await txt('upload.txt').click();
    await btn('下载').click();
    await txt('下载完成').waitFor();
    assert.equal(fs.readFileSync(profile + '/download.txt', 'utf8'), 'test upload');
    console.log('sftp OK');
    const existing = await p.evaluate(() => window.cola.getConnections());
    const exported = await p.evaluate(() => window.cola.exportConnections());
    assert.equal(exported.connections[0].password, undefined);
    assert.equal(existing[0].password, undefined);
    assert.equal(existing[0].saved.password, true);
    assert.equal((await p.evaluate(() => window.cola.trustedHosts()))[0].fingerprint, fingerprint);
    assert.equal(JSON.stringify(existing).includes('demo-test'), false);
    const data = Array.from({ length: 10 }, (_, i) => ({
      ...existing[0],
      password: i === 0 ? 'demo-test' : undefined,
      group: i % 3 === 1 ? '项目测试' : '实验室',
      name: i === 0 ? '开发环境' : '测试服务器' + i,
      host: i === 0 ? '127.0.0.1' : 'server-' + i + '.example.test',
    }));
    await p.locator('input[type=file]').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify([data[0], {}])),
    });
    await nav('连接中心');
    await p.getByRole('alert').waitFor();
    assert.equal((await p.evaluate(() => window.cola.getConnections())).length, 1);
    await p.locator('input[type=file]').setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await p.locator('li.host-row').nth(10).waitFor();
    await btn('收藏 开发环境').click();
    await p.locator('aside').getByText('我的收藏').click();
    assert.equal(await p.locator('li.host-row').count(), 1);
    await btn('隐藏地址').click();
    await p.locator('aside').getByText('全部主机').click();
    await btn('显示地址').click();
    await p.locator('aside').getByText('实验室').click();
    assert.equal(await p.locator('li.host-row').count(), 7);
    await p.locator('aside').getByText('全部主机').click();
    await check('many');
    await label('搜索连接').fill('开发');
    await btn('连接').click();
    await p.locator('.xterm:visible').waitFor();
    assert.equal(connections, 3);
    await check('two');
    await nav('连接中心');
    await btn('删除 开发环境').click();
    await btn('删除连接').click();
    await btn('删除 开发环境').waitFor({ state: 'detached' });
    await nav('终端');
    await btn('关闭 开发环境').waitFor();
    shell.end();
    await txt('会话已断开').waitFor();
    await btn('关闭 开发环境').click();
    await p.locator('.session-bar > div').nth(1).waitFor({ state: 'detached' });
    assert.equal(await p.locator('.session-bar > div').count(), 1);
    await nav('设置');
    await btn('Nord').click();
    await p.getByRole('switch', { name: 'WebGL 渲染加速' }).click();
    await check('settings');
    await nav('终端');
    await check('nord');
    const colors = await p
      .locator('.xterm:visible .xterm-rows span')
      .evaluateAll((nodes) => [...new Set(nodes.map((n) => getComputedStyle(n).color))]);
    assert.ok(colors.length >= 5, JSON.stringify(colors));
    await nav('设置');
    await p.getByRole('switch', { name: '终端文本高亮' }).click();
    await nav('终端');
    await p.locator('.xterm-decoration').first().waitFor({ state: 'detached' });
    await nav('设置');
    await p.getByRole('switch', { name: '终端文本高亮' }).click();
    await btn('亮色').click();
    await nav('终端');
    await check('light');
    await nav('设置');
    await btn('Nord').click();
    await nav('终端');
    await nav('设置');
    await p.getByRole('switch', { name: 'WebGL 渲染加速' }).click();
    await nav('终端');
    assert.equal(samples, 0);
    await btn('开启监控').click();
    await txt('40%').waitFor();
    await check('monitor');
    await btn('停止监控').click();
    await nav('AI 助手');
    await check('ai');
    await label('输入问题').fill('hello');
    await btn('发送').click();
    await p.getByText(/请先点击右上角/).waitFor();
    await btn('配置 AI 助手').click();
    await check('ai-settings');
    await p
      .getByRole('dialog')
      .getByLabel('接口地址（Base URL）')
      .fill(base + '/v1');
    await label('模型名称').fill('local-model');
    await label('自定义服务无需密钥').check();
    await btn('测试连接').click();
    await txt('模型已回复，连接正常。').waitFor();
    await btn('保存配置').click();
    await txt('local-model').waitFor();
    await btn('发送').click();
    await txt('OpenAI mock').waitFor();
    assert.equal(requests.length, 2);
    assert.equal(requests[0].path, '/v1/chat/completions');
    assert.equal(requests[0].auth, undefined);
    assert.equal(requests[1].model, 'local-model');
    await nav('终端');
    const output = 'Failed to start nginx.service';
    firstShell.write('\r\n' + output + '\r\nroot@demo:~# ');
    await p.waitForTimeout(270);
    const area = await p.locator('.xterm:visible .xterm-screen').boundingBox();
    const y = area.y + 22.5 * 18; // Row 23 at the default 13px font and 1.2 line height.
    await p.mouse.move(area.x + 1, y);
    await p.mouse.down();
    await p.mouse.move(area.x + (output.length * area.width) / windows.at(-1), y, { steps: 8 });
    await p.mouse.up();
    await btn('问 AI').click();
    assert.equal(await label('终端选区').inputValue(), output);
    assert.ok(
      await p.getByRole('textbox', { name: '输入问题' }).evaluate((node) => document.activeElement === node),
    );
    await check('ask');
    assert.equal(requests.length, 2);
    await btn('发送').click();
    const fill = btn('填入终端').first();
    await fill.waitFor();
    assert.equal(requests.at(-1).messages.length, 2);
    assert.ok(requests.at(-1).messages[1].content.endsWith(output));
    assert.doesNotMatch(JSON.stringify(requests.at(-1).messages), /hello|BACKLOG|192\.0\.2/);
    await check('reply');
    const beforeFill = received;
    await fill.click();
    await p.waitForTimeout(180);
    assert.equal(received, beforeFill + 'systemctl status nginx');
    await btn('继续提问').click();
    await fill.click();
    await p.getByText(/请回到空的 Shell/).waitFor();
    assert.equal(received, beforeFill + 'systemctl status nginx');
    await btn('收起助手').click();
    await nav('设置');
    const completeSwitch = p.getByRole('switch', { name: '终端命令提示' });
    await completeSwitch.click();
    await nav('终端');
    firstShell.write('\r\nroot@demo:~# ');
    await p.waitForTimeout(160);
    await p.keyboard.type('git ');
    await p.waitForTimeout(200);
    assert.ok(!(await tips.isVisible()));
    assert.ok(received.endsWith('git '));
    await nav('设置');
    await completeSwitch.click();
    await nav('设置');
    await btn('配置 AI 助手').click();
    await p.getByRole('dialog').getByRole('combobox').selectOption('anthropic');
    await p.getByRole('dialog').getByLabel('接口地址（Base URL）').fill(base);
    await p.getByRole('dialog').getByLabel('API Key').fill('test-local-only');
    await btn('测试连接').click();
    await txt('模型已回复，连接正常。').waitFor();
    assert.equal(requests.at(-1).path, '/v1/messages');
    assert.equal(requests.at(-1).key, 'test-local-only');
    await btn('保存配置').click();
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    const saved = await p.evaluate(() => window.cola.getAISettings());
    assert.equal(saved.source, 'saved');
    assert.ok(!JSON.stringify(saved).includes('test-local-only'));
    assert.ok(!fs.readFileSync(path.join(profile, 'ai-settings.json'), 'utf8').includes('test-local-only'));
    await btn('配置 AI 助手').click();
    await btn('测试连接').click();
    await txt('模型已回复，连接正常。').waitFor();
    await p
      .getByRole('dialog')
      .getByLabel('接口地址（Base URL）')
      .fill(base + '/different');
    await btn('测试连接').click();
    await p.getByText(/请为当前接口填写/).waitFor();
    assert.equal(requests.length, 5);
    await btn('重置').click();
    await btn('确认重置').click();
    await txt('已清除本机配置，恢复环境变量设置。').waitFor();
    await btn('关闭配置').click();
    console.log('AI OK');
    await nav('终端');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 800));
    await check('wide');
    await btn('关闭 本地测试').click();
    await btn('关闭会话').click();
    await txt('暂无终端会话').waitFor();
    await nav('连接中心');
    await label('搜索连接').fill('');
    await check('wide-list');
    await btn('编辑 本地测试').click();
    await label('主机分组').fill('手工分组');
    await label('连接名称').fill('改名');
    await label('密码').fill('wrong');
    await btn('保存并连接').click();
    await p.getByRole('alert').waitFor();
    await btn('删除 改名').click();
    await btn('删除连接').click();
    await btn('编辑 改名').waitFor({ state: 'detached' });
    assert.equal((await p.evaluate(() => window.cola.getConnections())).length, 9);
    assert.deepEqual(errors, []);
    console.log('PASS');
  } catch (e) {
    await shot('oops');
    console.error(e, errors);
    process.exitCode = 1;
  } finally {
    await app.close();
    server.close();
    api.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exit(1);
});
