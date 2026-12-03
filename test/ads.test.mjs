import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';
import vm from 'node:vm';
import {test} from 'node:test';

const source = readFileSync(new URL('../assets/monetizacion.js', import.meta.url), 'utf8');
const config = {ads: {publisher: 'ca-pub-1234567890123456', slot: '1234'}, membership: true};

async function scriptsFor({cookie = '', paid, status = 200, enabled = true}) {
  const tags = [];
  let checks = 0;
  const slot = {hidden: true, append() {}};
  const document = {cookie, head: {append(tag) {tags.push(tag);}},
    getElementById(id) {return id === 'ad-slot' ? slot : null;},
    createElement() {return {style: {}, dataset: {}, addEventListener() {}};}};
  vm.runInNewContext(source, {document, AbortSignal, URLSearchParams, encodeURIComponent,
    window: {BIBLIOTECA_CONFIG: {...config, ads: enabled ? config.ads : null}, addEventListener() {}},
    async fetch() {
      checks++;
      return Response.json({paid}, {status});
    }});
  await setImmediate();
  return {tags, checks, hidden: slot.hidden};
}

test('no crea la etiqueta de Google hasta confirmar que la sesión no tiene un pago válido', async () => {
  const cookie = '__Host-bia-account=1';
  for (const input of [{cookie, paid: true}, {cookie, status: 503}, {cookie, status: 401}]) {
    assert.deepEqual(await scriptsFor(input), {tags: [], checks: 1, hidden: true});
  }
  const unpaid = await scriptsFor({cookie, paid: false});
  assert.equal(unpaid.tags.length, 1);
  assert.match(unpaid.tags[0].src, /^https:\/\/pagead2\.googlesyndication\.com\//);
  assert.equal(unpaid.checks, 1);
  assert.equal((await scriptsFor({})).checks, 0);
  assert.deepEqual(await scriptsFor({enabled: false}), {tags: [], checks: 0, hidden: true});
});
