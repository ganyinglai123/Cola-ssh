const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const filename = profile => path.join(profile, 'cola-ssh.db');

async function verify({ p, profile, btn, label, txt, nav, check, count, auths }) {
  const list = () => p.evaluate(() => window.cola.getConnections());
  await btn('旧版密码主机').waitFor();
  assert.equal((await list()).length, 2);
  const db = new DatabaseSync(filename(profile));
  try {
    const rows = () => db.prepare('SELECT * FROM connections ORDER BY id').all();
    const before = rows();
    assert.equal(before[0].password, 'demo-test');
    assert.equal(JSON.stringify(await list()).includes('demo-test'), false);
    assert.equal(JSON.stringify(await p.evaluate(() => window.cola.exportConnections())).includes('demo-test'), false);
    await assert.rejects(p.evaluate(() => window.cola.migratePasswords()), /过长/);
    assert.deepEqual(rows(), before, 'partial migration was committed');
    db.prepare('UPDATE connections SET password=? WHERE id=?').run('second-demo-test','legacy2');
    await btn('安全').click();
    await btn('迁移并加密').click();
    await btn('开始加密').click();
    await p.getByText(/已保护 2 条连接/).waitFor();
    await check('security');
    await btn('关闭').click();
    assert.ok(rows().every(row => row.password == null && row.credentials && !row.credentials.includes('demo-test')));
    const config = (await list()).find(c => c.id === 'legacy1');
    assert.equal(config.saved.legacy, false);
    assert.equal(config.saved.password, true);
    assert.equal(config.password, undefined);
    await btn('编辑 旧版密码主机').click();
    assert.equal(await label('密码').inputValue(), '');
    await label('连接名称').fill('已迁移');
    await btn('仅保存').click();
    await btn('已迁移').waitFor();
    await assert.rejects(p.evaluate(c => window.cola.updateConnection(c), config), /已被修改/);
    const migrated = (await list()).find(c => c.id === 'legacy1');
    const login = (config, id = randomUUID()) => p.evaluate(
      ({ id, c }) => window.cola.sshConnect({ sessionId:id, connectionId:c.id, revision:c.revision }), {id,c:config});
    const disconnect = id => p.evaluate(id => window.cola.sshDisconnect(id), id);
    const trusted = () => p.evaluate(() => window.cola.trustedHosts());
    const unknown = login(migrated);
    await txt('验证服务器身份').waitFor();
    assert.equal(auths(), 0, 'SSH authentication ran before host verification');
    await btn('取消').click();
    assert.match((await unknown).error, /取消|未信任/);
    assert.equal(auths(), 0);
    assert.deepEqual(await trusted(), []);
    const once = login(migrated);
    await btn('仅信任本次').click();
    const first = await once;
    assert.ok(first.sessionId);
    await disconnect(first.sessionId);
    assert.deepEqual(await trusted(), []);
    const second = login(migrated);
    await btn('信任并保存').click();
    await disconnect((await second).sessionId);
    assert.equal((await trusted()).length, 1);
    const goodKey = (await trusted())[0].fingerprint;
    const authBefore = auths();
    db.prepare("UPDATE trusted_hosts SET fingerprint='SHA256:replaced-in-test'").run();
    const changed = login(migrated);
    await txt('主机指纹已变更，已阻止连接').waitFor();
    assert.equal(await btn('信任并保存').count(), 0);
    assert.equal(await btn('仅信任本次').count(), 0);
    await check('changed-key');
    await btn('返回').click();
    assert.match((await changed).error, /指纹已变更/);
    assert.equal(auths(), authBefore, 'a different host received authentication');
    assert.equal(count(), 2);
    await nav('设置');
    await btn('安全').click();
    await btn('移除').click();
    await btn('移除指纹').click();
    await txt('已信任的主机 · 0').waitFor();
    await btn('关闭').click();
    const newLogin = login(migrated);
    await btn('信任并保存').click();
    await disconnect((await newLogin).sessionId);
    assert.equal((await trusted())[0].fingerprint, goodKey);
    const { saved, ...input } = migrated;
    const transient = await p.evaluate(c => window.cola.addConnection({ ...c, remember:false, password:'demo-test' }), input);
    assert.equal(transient.saved.password, false);
    const cancelId = randomUUID();
    const loginPrompt = login(transient, cancelId);
    await label('登录密码').waitFor();
    await disconnect(cancelId);
    await label('登录密码').waitFor({state:'detached'});
    assert.match((await loginPrompt).error, /取消/);
    const manual = login(transient);
    await label('登录密码').fill('demo-test');
    await btn('继续登录').click();
    await disconnect((await manual).sessionId);
    const interactive = await p.evaluate(c => window.cola.addConnection({ ...c, username:'two-step', password:'dummy-for-otp' }), input);
    const mfa = login(interactive);
    await label('动态验证码').fill('123456');
    await btn('继续登录').click();
    const mfaResult = await mfa;
    assert.ok(mfaResult.sessionId);
    await disconnect(mfaResult.sessionId);
    const moved = await p.evaluate(c => window.cola.updateConnection({ ...c, host:'changed.example.test' }), migrated);
    assert.equal(moved.saved.password, false, 'secret leaked across target change');
    const blob = rows().find(row => row.id === 'legacy2').credentials;
    db.prepare("UPDATE connections SET credentials=? WHERE id='legacy1'").run(blob);
    assert.match((await login(moved)).error, /不匹配/);
    assert.equal(await p.evaluate(() => window.cola.sshExec), undefined);
    assert.equal(await p.evaluate(() => typeof window.require), 'undefined');
    assert.equal(await p.evaluate(() => window.cola.answer({ id: 'unregistered', choice: 'trust' })), false);
    assert.match(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'), /default-src 'none'/);
    await assert.rejects(p.evaluate(() => window.cola.openUrl('file:///')), /网页链接/);
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    for (const suffix of ['', '-wal']) {
      if (fs.existsSync(filename(profile) + suffix)) assert.equal(fs.readFileSync(filename(profile)+suffix).includes('demo-test'),false);
    }
    console.log('0.1 migration rollback, credential redaction, first/changed keys, cancellation and OTP OK');
  } finally { db.close(); }
}

verify.before = (profile, port) => {
  const db = new DatabaseSync(filename(profile));
  db.exec('CREATE TABLE connections (id TEXT PRIMARY KEY, name TEXT NOT NULL, host TEXT NOT NULL,' +
    'port INTEGER NOT NULL, username TEXT NOT NULL, auth_method TEXT NOT NULL, password TEXT, private_key TEXT,' +
    'passphrase TEXT, proxy_host TEXT, proxy_port INTEGER, proxy_type TEXT, color TEXT, group_id TEXT,' +
    'sort INTEGER DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)');
  const add = db.prepare("INSERT INTO connections(id,name,host,port,username,auth_method,password,created_at,updated_at) VALUES (?,?,'127.0.0.1',?,'demo','password',?,1,?)");
  add.run('legacy1','旧版密码主机',port,'demo-test',4);
  add.run('legacy2','旧版第二台主机',port,'bad'.repeat(2300),2);
  db.close();
};
module.exports = verify;
