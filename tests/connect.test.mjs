import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GoogleSheets, MESSAGES, requirePrivateFile, sessionStore } from '../src/index.mjs';

const id = 'sheet-1234567890', sheet = { mimeType: 'application/vnd.google-apps.spreadsheet', trashed: false, capabilities: { canEdit: true } };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const connect = (fetcher, Type = GoogleSheets) => new Type({ token: 'token', expiresAt: Date.now() + 60000, fetcher });

test('only private, editable Sheets are accepted', () => {
  const owner = { type: 'user', role: 'owner' };
  assert.equal(requirePrivateFile(sheet, [owner]), sheet);
  assert.throws(() => requirePrivateFile({ ...sheet, mimeType: 'application/pdf' }, [owner]), { code: 'file' });
  assert.throws(() => requirePrivateFile({ ...sheet, trashed: true }, [owner]), { code: 'file' });
  assert.throws(() => requirePrivateFile({ ...sheet, capabilities: {} }, [owner]), { code: 'permission' });
  for (const permissions of [[], undefined, [owner, { type: 'anyone', role: 'reader' }], [owner, { type: 'domain' }], [owner, { type: 'group' }], [owner, { type: 'user', view: 'published' }]]) {
    assert.throws(() => requirePrivateFile(sheet, permissions), { code: 'privacy' });
  }
});

test('sharing is checked on every page of permissions', async () => {
  const sheets = connect(async href => {
    const url = new URL(href);
    if (!url.pathname.endsWith('/permissions')) return json(sheet);
    return json(url.searchParams.get('pageToken') ? { permissions: [{ type: 'anyone', role: 'reader' }] } : { permissions: [{ type: 'user', role: 'owner' }], nextPageToken: 'next' });
  });
  await assert.rejects(sheets.privateFile(id), { code: 'privacy' });
});

test('the token goes to Google only', async () => {
  const seen = [];
  const sheets = connect(async (href, options) => { seen.push([new URL(href).host, options]); return json({}); });
  for (const url of ['https://example.com/', 'http://www.googleapis.com/', 'https://www.googleapis.com.example.com/']) await assert.rejects(sheets.request(url), { code: 'validation' });
  await assert.rejects(sheets.privateFile('../bad'), { code: 'validation' });
  assert.equal(seen.length, 0);
  await sheets.request('https://www.googleapis.com/drive/v3/files');
  assert.equal(seen[0][1].headers.Authorization, 'Bearer token');
  assert.deepEqual([seen[0][1].redirect, seen[0][1].credentials, seen[0][1].referrerPolicy], ['error', 'omit', 'no-referrer']);
});

test('failures have a code, and an app can change the wording', async () => {
  class Mine extends GoogleSheets { static messages = { busy: 'Mine is busy.' }; }
  const url = 'https://www.googleapis.com/drive/v3/files';
  for (const [status, code] of [[401, 'expired'], [403, 'permission'], [404, 'permission'], [429, 'busy'], [500, 'google']]) await assert.rejects(connect(async () => json({}, status)).request(url), { code });
  await assert.rejects(connect(async () => json({}, 429), Mine).request(url), { message: 'Mine is busy.' });
  await assert.rejects(connect(async () => json({}, 500), Mine).request(url), { message: MESSAGES.failed });
  await assert.rejects(connect(async () => { throw new TypeError(); }).request(url), { code: 'network' });
  const expired = connect(async () => json({}, 401));
  await assert.rejects(expired.request(url)); assert.equal(expired.token, null);
  const closed = connect((_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))));
  const waiting = closed.request(url); closed.disconnect();
  await assert.rejects(waiting, { code: 'disconnected' });
});

test('marked Sheets are listed across pages', async () => {
  const queries = [];
  const sheets = connect(async href => { const query = new URL(href).searchParams; queries.push(query.get('q')); return json(query.get('pageToken') ? { files: [{ id: 'b' }] } : { files: [{ id: 'a' }], nextPageToken: 'next' }); });
  assert.deepEqual(await sheets.marked({ one: 'v1', two: 'v2' }), [{ id: 'a' }, { id: 'b' }]);
  assert.match(queries[0], /\(appProperties has \{ key='one' and value='v1' \} or appProperties has \{ key='two' and value='v2' \}\)$/);
});

test('a session is kept for one client, marker and at most an hour', () => {
  const items = new Map(), storage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
  const store = sessionStore('app-tab'), session = { token: 'abc.def', expiresAt: Date.now() + 9e6, accountId: '123' };
  assert.equal(store.save(session, 'client', { storage }), true);
  const loaded = store.load('client', { storage });
  assert.equal(loaded.token, 'abc.def'); assert.ok(loaded.expiresAt <= Date.now() + 36e5);
  assert.equal(store.load('other', { storage }), null); assert.equal(items.size, 0);
  store.save(session, 'client', { marker: 'a', storage });
  assert.equal(store.load('client', { marker: 'b', storage }), null); assert.equal(items.size, 0);
  assert.equal(store.save({ ...session, expiresAt: Date.now() - 1 }, 'client', { storage }), false);
  items.set('app-tab', '{bad'); assert.equal(store.load('client', { storage }), null); assert.equal(items.size, 0);
  assert.equal(store.load('client', { storage: { getItem() { throw new Error('blocked'); } } }), null);
});

test('every part the menu, choices and pop-up use is drawn', () => {
  const read = name => readFileSync(new URL(`../src/ui/${name}`, import.meta.url), 'utf8');
  const drawn = read('SheetMenu.astro') + read('SheetConnection.astro');
  const used = [...(read('menu.mjs') + read('choices.mjs') + read('details.mjs')).matchAll(/\$\('([\w-]+)'\)/g)].map(match => match[1]);
  assert.ok(used.length > 10);
  for (const id of used) assert.equal(drawn.split(`id="${id}"`).length, 2, id);
});

test('the details pop-up offers Disconnect only when the app does, and closes before asking', async () => {
  const { sheetDetails } = await import('../src/index.mjs');
  const log = [], nodes = {};
  const node = id => nodes[id] ??= Object.assign(new EventTarget(), { id, hidden: false, disabled: false, open: false,
    close() { this.open = false; log.push('closed'); }, showModal() { this.open = true; }, click() { log.push(`${id} pressed`); } });
  const details = sheetDetails({ getElementById: node });
  node('disconnect-google').hidden = true; details.open();
  assert.equal(node('sheet-about').open, true);
  assert.equal(node('sheet-about-disconnect').hidden, true);
  node('disconnect-google').hidden = false; details.open();
  assert.equal(node('sheet-about-disconnect').hidden, false);
  node('sheet-about-disconnect').dispatchEvent(new Event('click'));
  assert.deepEqual(log, ['closed', 'disconnect-google pressed']);
});

test('the menu shows the account until a Sheet is open, then the Sheet', async () => {
  const { sheetMenu } = await import('../src/index.mjs');
  const nodes = {}, node = id => nodes[id] ??= Object.assign(new EventTarget(), { id, dataset: {}, attributes: {}, disabled: false,
    setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; }, querySelectorAll: () => [] });
  const menu = sheetMenu({ getElementById: node, addEventListener() {} });
  menu.update({ shown: true, account: 'me@example.com', choosing: true });
  assert.equal(node('sheet-menu-name').textContent, 'me@example.com');
  assert.equal(node('sheet-menu').dataset.choosing, 'true');
  assert.equal(node('sheet-menu-button').disabled, false); assert.equal(node('sheet-menu-disconnect').disabled, false);
  menu.update({ shown: true, account: 'me@example.com', choosing: true, busy: true });
  assert.equal(node('sheet-menu-disconnect').disabled, true);
  menu.update({ shown: true, account: 'me@example.com', sheet: { id: 'abc', name: 'My Sheet' } });
  assert.equal(node('sheet-menu-name').textContent, 'My Sheet'); assert.equal(node('sheet-menu').dataset.choosing, 'false');
  menu.update({ shown: true });
  assert.equal(node('sheet-menu-name').textContent, 'Working…'); assert.equal(node('sheet-menu-button').disabled, true);
});
