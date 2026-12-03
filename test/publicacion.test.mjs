import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const launchSettings = {
  PUBLIC_SITE_URL: 'https://biblioteca.example.com',
  PUBLIC_SEARCH_INDEXING: '1',
  PUBLIC_OPERATOR_NAME: 'Proyecto ficticio',
  PUBLIC_CONTACT_EMAIL: 'prueba@example.com',
  PUBLIC_ADSENSE_PUBLISHER: 'ca-pub-0000000000000000',
  PUBLIC_ADSENSE_SLOT: '12345',
  PUBLIC_ADSENSE_CONSENT_READY: '1',
  PUBLIC_ADSENSE_ENABLED: '1',
  PUBLIC_MEMBERSHIP_ENABLED: '1',
  VERCEL_ENV: '',
  SITE_PREVIEW: '0',
  STRIPE_SECRET_KEY: 'CLAVE_FICTICIA_SOLO_DE_SERVIDOR',
};

function build(t, settings) {
  const root = mkdtempSync(join(tmpdir(), 'biblioteca-publicacion-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  for (const name of ['generar.py', 'seo.py', 'taller.py', 'aprendizaje.py', 'proyectos.py', 'assets', 'contenido']) {
    cpSync(new URL('../' + name, import.meta.url), join(root, name), {recursive: true});
  }
  const result = spawnSync('python3', ['generar.py'], {
    cwd: root, env: {...process.env, ...launchSettings, ...settings}, encoding: 'utf-8',
  });
  const dir = join(root, 'dist');
  return {result, dir, read: path => readFileSync(join(dir, path), 'utf-8')};
}

test('producción publica canónicas y admite anuncios, dejando el taller libre de etiquetas', t => {
  const {result, dir, read} = build(t, {});
  assert.equal(result.status, 0, result.stderr);
  const indexed = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  const fichas = readdirSync(join(dir, 'fichas')).filter(name => name.endsWith('.html'));
  assert.ok(fichas.length > 200);
  assert.equal(new Set(indexed).size, indexed.length);
  for (const page of ['empezar.html', 'desarrollo.html', 'taller/proyectos.html', 'taller/evaluar.html']) {
    assert.ok(indexed.includes(launchSettings.PUBLIC_SITE_URL + '/' + page));
    assert.match(read(page), /rel="canonical"/);
    assert.doesNotMatch(read(page), /monetizacion\.js|id="ad-slot"/);
  }
  assert.match(read('ads.txt'), /google\.com, pub-0000000000000000, DIRECT/);
  assert.match(read('index.html'), /name="google-adsense-account"/);
  assert.match(read('fichas/' + fichas[0]), /id="ad-slot"/);
  assert.doesNotMatch(read('site-config.js'), /CLAVE_FICTICIA_SOLO_DE_SERVIDOR/);
});

test('la vista previa compila aislada de la indexación, el pago y los anuncios', t => {
  const {result, dir, read} = build(t, {SITE_PREVIEW: '1'});
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(join(dir, 'ads.txt')), false);
  assert.equal(existsSync(join(dir, 'sitemap.xml')), false);
  assert.match(read('empezar.html'), /noindex, follow/);
  assert.match(read('site-config.js'), /"ads":null,"membership":false/);
});

test('el lanzamiento bloquea anuncios mientras falta confirmar el consentimiento', t => {
  const {result} = build(t, {PUBLIC_ADSENSE_CONSENT_READY: '0'});
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /confirma el mensaje europeo/);
});
