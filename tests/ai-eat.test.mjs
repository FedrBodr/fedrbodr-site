import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('ai-eat quiz page is a complete document', () => {
  const html = read('ai-eat/index.html');
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>Съест ли ИИ твою идею\?<\/title>/);
  assert.match(html, /const QUESTIONS = \[/);
});

test('ai-eat quiz loads no analytics without consent', () => {
  assert.doesNotMatch(read('ai-eat/index.html'), /mc\.yandex\.ru/);
});

test('deploy uploads the ai-eat page', () => {
  assert.match(read('deploy.sh'), /"ai-eat\/index\.html"/);
});

test('sitemap lists the ai-eat page', () => {
  assert.match(read('sitemap.xml'), /https:\/\/fedrbodr\.com\/ai-eat\//);
});
