import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('vezde-fashion/index.html');

function loadData() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read('vezde-fashion/data.js'), ctx);
  return ctx.window.VF;
}

test('vezde-fashion page is a complete document that loads its scripts', () => {
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<script src="data\.js\?v=\d+"><\/script>/);
  assert.match(html, /<script src="app\.js\?v=\d+"><\/script>/);
});

test('vezde-fashion says it is a prototype with fictional brands and stays out of search', () => {
  assert.match(html, /Это прототип\. Бренды, владельцы, инвесторы и оценки на странице вымышлены/);
  assert.match(html, /<meta name="robots" content="noindex">/);
});

test('vezde-fashion sends nothing anywhere', () => {
  for (const f of ['vezde-fashion/index.html', 'vezde-fashion/app.js']) {
    assert.doesNotMatch(read(f), /fetch\(|XMLHttpRequest|mc\.yandex\.ru|<form/);
  }
});

test('vezde-fashion ignores politics in the method', () => {
  assert.match(html, /Политические взгляды владельцев не учитываем/);
});

test('vezde-fashion data is consistent', () => {
  const VF = loadData();
  const ids = new Set(VF.PRODUCTS.map((p) => p.id));
  assert.equal(ids.size, VF.PRODUCTS.length);
  for (const f of VF.FEED) assert.ok(ids.has(f.p), `feed references unknown product ${f.p}`);
  for (const p of VF.PRODUCTS) {
    for (const k of ['prod', 'ethics', 'money']) assert.ok(p[k] >= 0 && p[k] <= 100);
    assert.ok(['yes', 'no', 'unknown'].includes(p.animal));
  }
});

test('deploy uploads the vezde-fashion files', () => {
  for (const f of ['index.html', 'style.css', 'data.js', 'app.js', 'boot.js']) {
    assert.ok(read('deploy.sh').includes(`"vezde-fashion/${f}"`));
  }
});
