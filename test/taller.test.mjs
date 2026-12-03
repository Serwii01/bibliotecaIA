import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prompt, sensitiveName, contextPackage, evaluate, markdownChecklist, skillDocument, parseJsonRules, inspectContextFiles, readContextFiles, evaluateComparisonSuite, parseComparisonSuite} from '../assets/taller-core.js';
import {readFilters, writeFilters} from '../contenido/snippets/filtros-url.mjs';
import {latestOnly} from '../contenido/snippets/ultima-peticion.mjs';
import {parseCents} from '../contenido/snippets/centimos.mjs';
import {recallAtK} from '../contenido/snippets/recall.mjs';

const flow = {title: 'Depurar', steps: ['Reproduce el caso', 'Verifica']};

test('construye un encargo acotado y protege los bloques de Markdown', () => {
  const result = prompt(flow, {goal: 'C++', mode: 'review', entry: 'app.js', acceptance: 'Conservar signos', context: 'Ejemplo con ```'});
  assert.match(result, /Revisa el cambio sin editar/);
  assert.match(result, /1\. Reproduce el caso/);
  assert.ok(result.includes('````\nEjemplo con ```\n````'));
  assert.ok(!result.includes('Stack y versiones'));
});

test('excluye archivos de credenciales y redacta formatos comunes sin modificar el original', () => {
  assert.equal(sensitiveName('.env.production.local'), true);
  assert.equal(sensitiveName('file.pem'), true);
  assert.equal(sensitiveName('.env.example'), false);
  const files = [{name: 'src/data.json', text: '{"password":"fake-only","total":0}'}];
  const result = contextPackage({task: 'Revisión password=ficticia', notes: 'API_KEY=sintetica', files, redact: true});
  assert.equal(result.masked, 3);
  assert.equal(result.task, 'Revisión password=[OCULTO]');
  assert.ok(!result.text.includes('sintetica') && !result.text.includes('fake-only'));
  assert.match(result.text, /Archivo: src\/data\.json/);
  assert.match(result.text, /"total":0/);
  assert.ok(files[0].text.includes('fake-only'));
});

test('distingue textos, tipos JSON y claves ausentes', () => {
  const result = evaluate(['{"id":"0017","total":0}', '{id:17}'], {
    must: ['"0017"'], mustNot: ['PIN'], json: true, keys: ['id','total'], caseSensitive:false,
  });
  assert.deepEqual(result.scores, [5, 1]);
  assert.deepEqual(evaluate(['{}','{"x":null}'], {must:[], mustNot:[], keys:['x']}).scores, [1,2]);
  assert.ok(markdownChecklist(flow, [0]).includes('- [x] Reproduce el caso\n- [ ] Verifica'));
});

test('ejemplos de URL, importes y recall reproducen sus casos publicados', () => {
  const next = writeFilters('https://catalogo.example/?r=2', {query:'C++',topic:'api'}, ['api']);
  assert.ok(next.includes('C%2B%2B') && next.includes('r=2'));
  assert.deepEqual(readFilters(next, ['api']), {query:'C++',topic:'api'});
  assert.equal(parseCents('12,30'), 1230);
  assert.equal(parseCents('0'), 0);
  assert.throws(() => parseCents('1.234,56'), RangeError);
  assert.equal(recallAtK(['D2','D1','D4'], ['D2','D4','D4'], 2), 0.5);
});

test('ignora una respuesta anterior cuando se completa al final', async () => {
  const pending = new Map();
  const controller = latestOnly(key => new Promise(resolve => pending.set(key, resolve)));
  const old = controller.run('old');
  const current = controller.run('current');
  pending.get('current')('nuevo');
  pending.get('old')('viejo');
  assert.deepEqual(await current, {current:true,data:'nuevo'});
  assert.deepEqual(await old, {current:false});
});

test('incluye los datos específicos y cambia la entrega según el modo', () => {
  const withDetail = {...flow, detail: {label: 'Reproducción, observado y esperado'}};
  const fields = {goal: 'Corregir el filtro', case: 'Pasos con un filtro vacío', mode: 'plan'};
  const plan = prompt(withDetail, fields);
  assert.match(plan, /## Reproducción, observado y esperado\nPasos con un filtro vacío/);
  assert.match(plan, /Enumera los pasos/);
  assert.match(prompt(withDetail, {...fields, mode: 'implement'}), /Resume los cambios/);
  assert.match(prompt(withDetail, {...fields, mode: 'review'}), /Ordena los hallazgos por impacto/);
});

test('exporta SKILL.md con YAML seguro y valida activación, nombre y pasos', () => {
  const form = {
    name: 'revisar-api', description: 'Contrasta: campos y tipos', trigger: 'Revisión de "total"\n y de estado',
    scope: '', steps: '1. Lee el diff\n\n- Comprueba consumidores', deliverable: 'Informe', example: '',
  };
  const doc = skillDocument(form);
  assert.match(doc, /^---\nname: "revisar-api"\ndescription: "Contrasta: campos y tipos/);
  const description = doc.split('\n')[2].slice('description: '.length);
  assert.equal(JSON.parse(description), 'Contrasta: campos y tipos. Revisión de "total" y de estado');
  assert.match(doc, /1\. Lee el diff\n2\. Comprueba consumidores/);
  assert.match(skillDocument({...form, name: '0123'}), /name: "0123"/);
  assert.throws(() => skillDocument({...form, name: '../api'}), /nombre/);
  assert.throws(() => skillDocument({...form, name: 'skill--api'}), /nombre/);
  assert.throws(() => skillDocument({...form, trigger: ' '}), /Completa/);
  assert.throws(() => skillDocument({...form, trigger: 'a'.repeat(1025)}), /1024/);
});

test('compara rutas anidadas distinguiendo tipos, valores y campos ausentes', () => {
  const rules = parseJsonRules([
    '/items/0/id = "0017"', '/total : integer', '/opcional = null', '/a~1b : boolean',
    '/meta = {"x":0,"y":[null,2]}', '$ : object',
  ].join('\n'));
  const config = {must: [], mustNot: [], json: false, keys: [], rules};
  const result = evaluate([
    '{"items":[{"id":"0017"}],"total":0,"opcional":null,"a/b":false,"meta":{"y":[null,2],"x":0}}',
    '{"items":[{"id":17}],"total":0.5,"a/b":0,"meta":{"x":0,"y":[2,null]}}',
  ], config);
  assert.deepEqual(result.scores, [7, 2]);
  assert.throws(() => parseJsonRules('\n/total : decimal'), /línea 2.*Tipo desconocido/);
  assert.throws(() => parseJsonRules('/id = 0017'), /valor JSON válido/);
  assert.throws(() => parseJsonRules('/a~b : string'), /Escapa/);
  const arrayRules = parseJsonRules('$ : array\n/01 : number\n/1 = 2');
  assert.deepEqual(evaluate(['[1,2]', 'no JSON'], {...config, rules: arrayRules}).scores, [3, 0]);
});

test('selecciona archivos útiles de un repo sin leer su contenido hasta que se marcan', async () => {
  const reads = [];
  function file(path, data, size = 10) {
    return {
      name: path.split('/').at(-1), webkitRelativePath: path, size,
      arrayBuffer: async () => {
        reads.push(path);
        return new TextEncoder().encode(data);
      },
    };
  }
  const input = [
    file('repo/src/app.js', 'export const count = 0;'),
    file('repo/test/app.js', 'assert.ok(true);'),
    file('repo/.env.example', 'PUBLIC_URL='),
    file('repo/.env.local', ''),
    file('repo/node_modules/a/index.js', ''),
    file('repo/dist/index.html', ''),
    file('repo/assets/logo.png', ''),
    file('repo/src/large.js', '', 129 * 1024),
    file('.aws/credentials', ''),
    file('repo/bin/unknown', '\0'),
  ];
  const manifest = inspectContextFiles(input);
  assert.deepEqual(reads, []);
  assert.equal(manifest.omitted, 6);
  assert.deepEqual(manifest.files.map(item => item.name), [
    'repo/src/app.js', 'repo/test/app.js', 'repo/.env.example', 'repo/bin/unknown',
  ]);
  const result = await readContextFiles([manifest.files[0], manifest.files[3]]);
  assert.deepEqual(reads, ['repo/src/app.js', 'repo/bin/unknown']);
  assert.deepEqual(result, {
    files: [{name: 'repo/src/app.js', text: 'export const count = 0;'}],
    skipped: ['repo/bin/unknown'],
  });
});

test('importa una batería repetible y aplica las mismas reglas a cada pareja', () => {
  const document = {version: 1, cases: [
    {name: 'Total cero', a: '{"total":0}', b: '{"total":"0"}'},
    {name: '', a: '{"total":null}', b: '{"total":10}'},
  ], settings: {must: '', mustNot: '', keys: 'total', rules: '/total : integer', json: false, caseSensitive: true}};
  const suite = parseComparisonSuite(JSON.stringify(document));
  assert.deepEqual(suite, document);
  const result = evaluateComparisonSuite(suite.cases, {
    ...suite.settings, must: [], mustNot: [], keys: ['total'], rules: parseJsonRules(suite.settings.rules),
  });
  assert.equal(result.total, 6);
  assert.deepEqual(result.scores, [5, 5]);
  assert.deepEqual(result.complete, [1, 1]);
  assert.equal(result.cases[1].name, 'Caso 2');
  assert.deepEqual(result.cases[1].scores, [2, 3]);
});

test('rechaza versiones incompatibles, campos inesperados como entrada y paquetes demasiado grandes', () => {
  const settings = {must: '', mustNot: '', keys: '', rules: '', json: true, caseSensitive: true};
  const item = {name: 'A', a: '{}', b: '{}'};
  assert.throws(() => parseComparisonSuite('no JSON'), /JSON válido/);
  assert.throws(() => parseComparisonSuite(JSON.stringify({version: 3, cases: [item], settings})), /versión 1/);
  assert.throws(() => parseComparisonSuite(JSON.stringify({version: 1, cases: Array(21).fill(item), settings})), /20 casos/);
  assert.throws(() => parseComparisonSuite(JSON.stringify({version: 1, cases: [{...item, a: {}}], settings})), /caso 1/);
  assert.throws(() => parseComparisonSuite(JSON.stringify({version: 1, cases: [item], settings: {...settings, rules: '/total : invalid'}})), /Tipo desconocido/);
  assert.throws(() => parseComparisonSuite('á'.repeat(600000)), /1 MiB/);
});

test('las reglas propias detectan valores erróneos aunque ambas variantes pasen el tipo común', () => {
  const cases = [
    {name: 'Cero', a: '{"total":0}', b: '{"total":1}', rules: '/total = 0'},
    {name: 'Decimal', a: '{"total":12.3}', b: '{"total":12.3}', rules: '/total = 12.3'},
  ];
  const settings = {must: '', mustNot: '', keys: '', rules: '/total : number', json: false, caseSensitive: true};
  const suite = parseComparisonSuite(JSON.stringify({version: 2, cases, settings}));
  assert.deepEqual(suite.cases, cases);
  const result = evaluateComparisonSuite(suite.cases, {must: [], mustNot: [], keys: [], rules: parseJsonRules(settings.rules)});
  assert.equal(result.total, 6);
  assert.deepEqual(result.scores, [6, 5]);
  assert.deepEqual(result.complete, [2, 1]);
  assert.deepEqual(result.cases[0].criteria.at(-1).passes, [true, false]);
  assert.throws(() => parseComparisonSuite(JSON.stringify({version: 2, cases: [
    cases[0], {...cases[1], rules: '/total = 12,3'},
  ], settings})), /Caso 2.*valor JSON válido/);
});
