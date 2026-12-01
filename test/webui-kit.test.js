import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');
const html = await read('index.html');
const sprite = await read('public/kit/icons.js');
const components = await Promise.all((await readdir(new URL('src/components/', root))).filter(f => f.endsWith('.svelte')).map(f => read(`src/components/${f}`)));
const sources = [await read('src/App.svelte'), ...components];

test("the page loads Snille's WebUI Kit before the app's own styles", async () => {
  assert.match(html, /<html lang="en" data-skin="snille">/);
  assert.match(html, /<script src="\/kit\/snille-theme\.js"><\/script>\s*<link rel="stylesheet" href="\/kit\/snille\.css">\s*<\/head>/);
  assert.match(html, /<body>\s*<script src="\/kit\/icons\.js"><\/script>/);
  assert.match(await read('public/kit/VERSION'), /^\d+\.\d+\.\d+\s*$/);
});

test("the favicons are the kit's tag on the accent plate", async () => {
  assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="48x48">/);
  assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/);
  assert.match(await read('public/favicon.svg'), /<svg [^>]*viewBox="0 0 32 32"/);
});

// A missing icon draws nothing and raises no error, so check every name used.
test('every icon the app uses is in the kit sprite', () => {
  const used = new Set();
  for (const text of sources) {
    for (const m of text.matchAll(/<Icon name="([a-z0-9-]+)"/g)) used.add(m[1]);
    for (const m of text.matchAll(/#lucide-([a-z0-9-]+)/g)) used.add(m[1]);
  }
  // The editor's tools name their icons in a list.
  for (const m of sources.join('\n').match(/const tools = \[(.*)\];/)[1].matchAll(/\['[a-z]+', '[^']+', '([a-z0-9-]+)'\]/g)) used.add(m[1]);
  assert.ok(used.has('mouse-pointer-2') && used.has('tag'));
  assert.deepEqual([...used].filter(name => !sprite.includes(`id=\\"lucide-${name}\\"`)), []);
});

test('the app keeps no theme colours of its own', async () => {
  const css = await read('src/app.css');
  assert.doesNotMatch(css, /--bg:|--panel:|--accent:|prefers-color-scheme/);
  for (const text of sources) assert.doesNotMatch(text, /var\(--text\)|class="primary"/);
});
