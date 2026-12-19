/*
 * 主页「状态摘要」的守卫。
 *
 * 需求：主页状态面板下面那 400px 空白要变成"状态摘要"，用真实数据，
 * 不再硬塞营销文案。这里钉住：容器存在、数据来自 state/接口、值要转义、
 * 摘要跟着状态面板一起刷新、有缓存不重复刷接口。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
const HTML = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'renderer', 'style.css'), 'utf8');

test('主页有状态摘要容器，样式走主题变量', () => {
  assert.match(HTML, /id="home-summary"/, 'index.html 里没有 #home-summary');
  assert.match(CSS, /\.home-summary\s*\{/, '缺少 .home-summary 样式');
  for (const cls of ['.hs-tile', '.hs-tile-label', '.hs-tile-value', '.hs-tile-sub']) {
    assert.ok(CSS.includes(cls), '缺少样式 ' + cls);
  }
  assert.match(CSS, /\.hs-tile\s*\{[^}]*var\(--surface-rgb\)/, '摘要卡片背景没用主题变量，浅色下会错');
});

test('摘要是真实数据：账号/房间/公开房间/好友/版本', () => {
  const i = APP.indexOf('function renderHomeSummary');
  assert.ok(i > 0, '找不到 renderHomeSummary');
  const body = APP.slice(i, APP.indexOf('\n}\n', i + 10));
  assert.match(body, /state\.user/, '没有读账号');
  assert.match(body, /state\.roomCode/, '没有读房间号');
  assert.match(body, /state\.appInfo/, '没有读客户端版本');
  assert.match(body, /escapeHtml\(/, '摘要值没有转义 —— 用户名含 HTML 会注入');

  /* 好友/房间计数在 refreshHomeSummary 里取 */
  const j = APP.indexOf('async function refreshHomeSummary');
  assert.ok(j > i, '找不到 refreshHomeSummary');
  const refresh = APP.slice(j, APP.indexOf('\n}\n', j + 10));
  assert.match(refresh, /api\('\/friends'\)/, '没有取好友数');
  assert.match(refresh, /api\('\/rooms\/public'\)/, '没有取公开房间数');
});

test('摘要跟着状态面板刷新，且 30 秒内不重复打接口', () => {
  const status = APP.slice(APP.indexOf('function renderHomeStatus'), APP.indexOf('function renderHomeStatus') + 200);
  assert.match(status, /renderHomeSummary\(\)/, '状态面板刷新时没有一起刷摘要');

  const refresh = APP.slice(APP.indexOf('async function refreshHomeSummary'), APP.indexOf('async function refreshHomeSummary') + 900);
  assert.match(refresh, /< 30000/, '没有做 30 秒缓存');
  assert.match(refresh, /pending/, '没有并发保护，容易重复请求');
});

test('摘要不写营销文案（欢迎语/广告词）', () => {
  const i = APP.indexOf('function renderHomeSummary');
  const body = APP.slice(i, APP.indexOf('\n}\n', i + 10));
  for (const banned of ['欢迎使用', '立即体验', '强大', '全新升级']) {
    assert.equal(body.includes(banned), false, '摘要里出现了营销文案：' + banned);
  }
});

test('旧欢迎语函数已删除，代码里不再调用（真实启动时踩到的 ReferenceError）', () => {
  /* 主页改成状态面板后 updateWelcomeText 被删，但 restorePersonalization 里还留着调用，
     真实 Electron 启动时会在 DOMContentLoaded 抛 ReferenceError。注释里的名字不算。 */
  const code = APP.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  assert.equal(code.includes('updateWelcomeText'), false,
    'app.js 还在调用 updateWelcomeText —— 该函数已经删除，会在启动时抛 ReferenceError');
});
