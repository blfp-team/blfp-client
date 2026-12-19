/*
 * 客户端安全基线（Electron）守卫。
 *
 * 这些开关都"改一行就没了"，所以用源码断言钉住：
 *   - 渲染进程隔离：contextIsolation true / nodeIntegration false / sandbox true
 *   - 导航锁：不允许窗口跳去远程页面、不允许 window.open、不允许 <webview>
 *   - 外链只走 https
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const MAIN = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');

function stripComments(code) {
  /* 不把正则字面量里的 \/\/ 当注释（https:\/\/ 会被截断） */
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

test('两个窗口都开了隔离与沙箱', () => {
  const code = stripComments(MAIN);
  const prefs = [...code.matchAll(/webPreferences:\s*\{([\s\S]*?)\}/g)].map((m) => m[1]);
  assert.ok(prefs.length >= 2, 'webPreferences 少于 2 处，窗口结构变了？');
  for (const p of prefs) {
    assert.match(p, /contextIsolation:\s*true/, '缺少 contextIsolation: true');
    assert.match(p, /nodeIntegration:\s*false/, '缺少 nodeIntegration: false');
    assert.match(p, /sandbox:\s*true/, '缺少 sandbox: true');
  }
});

test('每个窗口都套了导航锁', () => {
  const code = stripComments(MAIN);
  assert.match(code, /function hardenWebContents/);
  assert.match(code, /setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/);
  assert.match(code, /will-navigate/);
  assert.match(code, /startsWith\('file:\/\/'\)/);
  assert.match(code, /will-attach-webview/);
  const guards = (code.match(/hardenWebContents\(/g) || []).length;
  assert.ok(guards >= 3, 'hardenWebContents 定义 + 两处调用，应有至少 3 次出现，实际 ' + guards);
});

test('外链只允许 https', () => {
  const code = stripComments(MAIN);
  const m = code.match(/ipcMain\.handle\('open-external'[\s\S]*?\}\);/);
  assert.ok(m, '找不到 open-external 处理');
  assert.match(m[0], /https:/, 'open-external 没有限制 https');
  assert.match(m[0], /return \{ ok: false/);
});
