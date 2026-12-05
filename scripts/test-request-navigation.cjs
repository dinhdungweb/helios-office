const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

// Run the real URL helpers without a browser or Next runtime.
const cache = new Map();
function load(relative) {
  const filename = path.resolve(__dirname, '../apps/web', relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  new Function('require', 'module', 'exports', code)((name) => {
    if (name.startsWith('@/')) return load(`${name.slice(2)}.ts`);
    return require(name);
  }, module, module.exports);
  return module.exports;
}
const { requestUrl, requestBackUrl, requestDetailUrl, requestCreateUrl, isPersonalRequestUrl, personalRequestsPath } = load('lib/request-workspace.ts');

test('personal filters, pagination and embedded workflow keep the personal entry', () => {
  const url = new URL(requestUrl({ context: 'personal', box: 'mine', year: '2026', q: 'QA hồ sơ', type: 'leave', page: '2', view: 'split', request: 'qa-id', tab: 'workflow' }), 'https://office.test');
  assert.equal(url.pathname, '/user');
  assert.equal(url.searchParams.get('customMenu'), 'approval-approval');
  for (const [key, value] of Object.entries({ box: 'mine', year: '2026', q: 'QA hồ sơ', type: 'leave', page: '2', view: 'split', request: 'qa-id', tab: 'workflow' })) assert.equal(url.searchParams.get(key), value);
  assert.equal(url.searchParams.has('context'), false);
});

test('detail → edit → detail → close retain the original personal filters', () => {
  const back = requestUrl({ context: 'personal', box: 'mine', type: 'checkin_out', year: '2026', q: 'QA', page: '2', request: 'old', tab: 'workflow' });
  const detail = new URL(requestDetailUrl('qa-id', 'workflow', back), 'https://office.test');
  const clean = requestBackUrl(detail.searchParams.get('back'));
  const edit = new URL(requestCreateUrl('checkin-out', 'qa-id', clean), 'https://office.test');
  assert.equal(edit.searchParams.get('id'), 'qa-id');
  assert.equal(edit.searchParams.get('type'), 'checkin-out');
  assert.equal(edit.searchParams.get('back'), clean);
  assert.equal(isPersonalRequestUrl(clean), true);
  assert.equal(new URL(clean, 'https://office.test').searchParams.has('request'), false);
  assert.equal(new URL(clean, 'https://office.test').searchParams.has('tab'), false);
  assert.equal(new URL(clean, 'https://office.test').searchParams.get('page'), '2');
});

test('all ten form slugs and proposal retain their personal return location', () => {
  for (const type of ['leave', 'absence', 'overtime', 'checkin-out', 'shift-change', 'shift-extension', 'shift-registration', 'business-trip', 'work-regime', 'resignation', 'proposal']) {
    const url = new URL(requestCreateUrl(type, undefined, personalRequestsPath), 'https://office.test');
    assert.equal(url.searchParams.get('type'), type);
    assert.equal(url.searchParams.get('back'), personalRequestsPath);
    assert.equal(url.searchParams.has('id'), false);
  }
});

test('module navigation stays separate and keeps its approval queue', () => {
  const back = requestUrl({ box: 'to_approve', year: '2026', view: 'slide', q: 'QA' });
  assert.equal(new URL(back, 'https://office.test').pathname, '/user/requests');
  assert.equal(isPersonalRequestUrl(back), false);
  assert.equal(requestBackUrl(back), back);
  assert.equal(new URL(requestCreateUrl('leave', undefined, back), 'https://office.test').searchParams.get('back'), back);
});

test('return URLs cannot escape to another origin, route or arbitrary user screen', () => {
  for (const back of ['https://evil.test/user?customMenu=approval-approval', '//evil.test/user?customMenu=approval-approval', '/user?customMenu=employee-profile', '/user/requests/../admin?x=1', '/user/requests/detail?id=other', '/admin/settings', '/user?customMenu=approval-approval-fake']) {
    assert.equal(requestBackUrl(back), '/user/requests');
    assert.equal(isPersonalRequestUrl(back), false);
  }
  assert.equal(requestBackUrl('/user?customMenu=approval-approval&redirect=https://evil.test&employeeId=other'), personalRequestsPath);
});
