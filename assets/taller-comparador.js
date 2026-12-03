import {evaluateComparisonSuite, maxComparisonCases, maxSuiteBytes, parseComparisonSuite, parseJsonRules} from './taller-core.js';

export function evaluator(download) {
  const get = id => document.getElementById(id);
  const form = get('evaluator');
  const status = get('eval-status');
  const suiteStatus = get('suite-status');
  const result = get('eval-result');
  const rows = get('results');
  const cases = get('cases');
  const importInput = get('import-suite');
  const settingIds = {must: 'must', mustNot: 'must-not', keys: 'keys', rules: 'json-rules',
    json: 'json', caseSensitive: 'case-sensitive'};
  let report = '';
  let groups = [];
  let pending = null;
  let importVersion = 0;

  const unique = (value, delimiter) => [...new Set(value.split(delimiter).map(term => term.trim()).filter(Boolean))];
  const controls = panel => Array.from(panel.querySelectorAll('[data-case-field]'));
  function readSuite() {
    return {
      version: 2,
      cases: Array.from(cases.children, panel =>
        Object.fromEntries(controls(panel).map(input => [input.dataset.caseField, input.value]))),
      settings: Object.fromEntries(Object.entries(settingIds).map(([key, id]) => {
        const input = get(id);
        return [key, input.type === 'checkbox' ? input.checked : input.value];
      })),
    };
  }

  function clearResult(message = '') {
    report = '';
    result.hidden = true;
    get('export').disabled = true;
    status.textContent = message;
  }

  function updateCaseNames() {
    Array.from(cases.children).forEach((panel, index) => {
      const title = 'Caso ' + (index + 1);
      panel.querySelector('legend').textContent = title;
      panel.querySelector('[data-remove-case]')?.setAttribute('aria-label', 'Quitar ' + title);
    });
    get('add-case').disabled = cases.children.length >= maxComparisonCases;
  }

  function addCase(values = {name: '', a: '', b: ''}) {
    const panel = get('case-template').content.firstElementChild.cloneNode(true);
    for (const input of controls(panel)) input.value = values[input.dataset.caseField] ?? '';
    panel.querySelector('[data-remove-case]').addEventListener('click', () => {
      const destination = panel.nextElementSibling || panel.previousElementSibling;
      panel.remove();
      updateCaseNames();
      clearResult('Vuelve a comparar para aplicar los cambios.');
      controls(destination)[0].focus();
    });
    cases.append(panel);
    return panel;
  }

  function applySuite(suite) {
    for (const input of controls(cases.firstElementChild)) input.value = suite.cases[0][input.dataset.caseField] ?? '';
    while (cases.children.length > 1) cases.lastElementChild.remove();
    for (const entry of suite.cases.slice(1)) addCase(entry);
    for (const [key, id] of Object.entries(settingIds)) {
      const input = get(id);
      if (input.type === 'checkbox') input.checked = suite.settings[key];
      else input.value = suite.settings[key];
    }
    updateCaseNames();
    clearResult();
  }

  function renderComparison(suite) {
    const raw = suite.settings;
    let rules;
    try {
      rules = parseJsonRules(raw.rules);
    } catch (error) {
      clearResult(error.message);
      get('json-rules').focus();
      return;
    }
    const settings = {...raw, must: unique(raw.must, /\r?\n/), mustNot: unique(raw.mustNot, /\r?\n/),
      keys: unique(raw.keys, ','), rules};
    let data;
    try {
      data = evaluateComparisonSuite(suite.cases, settings);
    } catch (error) {
      clearResult(error.message);
      return;
    }
    if (data.cases.some(item => !item.criteria.length) || suite.cases.some(item => !item.a.trim() || !item.b.trim())) {
      clearResult('Incluye ambas salidas y al menos una regla general o propia por caso.');
      return;
    }

    rows.replaceChildren();
    groups = [];
    const count = data.cases.length;
    const summary = ['A', 'B'].map((label, index) => label + ': ' + data.scores[index] + '/' + data.total +
      ' criterios · ' + data.complete[index] + '/' + count + ' casos completos').join(' | ');
    const markdown = ['# Comparación A/B', summary];
    for (const item of data.cases) {
      const group = document.createElement('tr');
      group.className = 'eval-case-heading';
      const label = document.createElement('th');
      label.colSpan = 3;
      label.textContent = item.name + ' · A ' + item.scores[0] + '/' + item.criteria.length +
        ' · B ' + item.scores[1] + '/' + item.criteria.length;
      group.append(label);
      rows.append(group);
      const entries = [];
      groups.push({group, entries});
      const lines = [];
      for (const {label, passes} of item.criteria) {
        const row = document.createElement('tr');
        const heading = document.createElement('th');
        heading.scope = 'row';
        heading.textContent = label;
        row.append(heading);
        for (const pass of passes) {
          const cell = document.createElement('td');
          cell.textContent = pass ? '✓ Pasa' : '✕ Falla';
          cell.className = pass ? 'test-pass' : 'test-fail';
          row.append(cell);
        }
        rows.append(row);
        entries.push({row, passes});
        lines.push('- ' + label + ' · A ' + (passes[0] ? 'pasa' : 'falla') + ', B ' + (passes[1] ? 'pasa' : 'falla'));
      }
      markdown.push('## ' + item.name.replace(/[\r\n]/g, ' '), lines.join('\n'));
    }
    report = markdown.join('\n\n') + '\n';
    result.hidden = false;
    get('export').disabled = false;
    status.textContent = summary;
    updateResultView();
  }

  function updateResultView() {
    const filter = get('result-filter').value;
    let visible = 0;
    for (const {group, entries} of groups) {
      let any = false;
      for (const {row, passes} of entries) {
        const show = filter === 'all' || (filter === 'failures' && !passes.every(Boolean)) ||
          (filter === 'differences' && passes[0] !== passes[1]);
        row.hidden = !show;
        if (show) {
          visible++;
          any = true;
        }
      }
      group.hidden = !any;
    }
    get('filtered-results').textContent = visible ? visible + ' criterios visibles.' : 'No hay criterios que coincidan.';
  }

  get('result-filter').addEventListener('change', updateResultView);
  form.addEventListener('submit', event => { event.preventDefault(); renderComparison(readSuite()); });
  form.addEventListener('input', event => {
    if (event.target !== importInput && (report || status.textContent)) {
      clearResult(report ? 'Vuelve a comparar para aplicar los cambios.' : '');
    }
  });
  get('add-case').addEventListener('click', () => {
    if (cases.children.length >= maxComparisonCases) return;
    const panel = addCase();
    updateCaseNames();
    clearResult('Completa las dos salidas del nuevo caso.');
    controls(panel)[0].focus();
  });
  get('sample').addEventListener('click', () => {
    const empty = cases.children.length === 1 && !get('variant-a').value.trim() && !get('variant-b').value.trim() &&
      Object.values(settingIds).every(id => {
        const input = get(id);
        return input.type === 'checkbox' ? !input.checked : !input.value.trim();
      });
    const sample = {
      'case-name': 'Factura con total cero',
      'variant-a': '{"items":[{"id":"0017"}],"estado":"pendiente","total":0}',
      'variant-b': '{"items":[{"id":17}],"estado":"pendiente","total":null}',
      'json-rules': '/items/0/id : string\n/total : number\n/estado = "pendiente"',
    };
    for (const [id, value] of Object.entries(sample)) if (!get(id).value.trim()) get(id).value = value;
    if (empty) {
      get('case-rules').value = '/total = 0';
      addCase({name: 'Factura con decimales', rules: '/total = 12.3',
        a: '{"items":[{"id":"0021"}],"estado":"pendiente","total":12.3}',
        b: '{"items":[{"id":"0021"}],"estado":"pendiente","total":"12,30"}'});
      updateCaseNames();
    }
    renderComparison(readSuite());
  });
  get('export').addEventListener('click', () => download(report, 'comparacion-ia.md'));
  get('save-suite').addEventListener('click', () => {
    const text = JSON.stringify(readSuite(), null, 2) + '\n';
    try {
      parseComparisonSuite(text);
      download(text, 'bateria-ia.json', 'application/json;charset=utf-8');
      suiteStatus.textContent = 'Batería exportada con las salidas y reglas.';
    } catch (error) {
      suiteStatus.textContent = error.message;
    }
  });
  get('open-suite').addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    importInput.value = '';
    if (!file) return;
    const version = ++importVersion;
    pending = null;
    get('apply-suite').hidden = true;
    try {
      if (file.size > maxSuiteBytes) throw new Error('La batería supera 1 MiB.');
      const bytes = await file.arrayBuffer();
      if (version !== importVersion) return;
      let text;
      try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
      catch { throw new Error('Selecciona un archivo JSON codificado en UTF-8.'); }
      pending = parseComparisonSuite(text);
      get('apply-suite').hidden = false;
      suiteStatus.textContent = pending.cases.length + ' casos listos. Cargar la batería sustituye los casos y las reglas del formulario.';
    } catch (error) {
      if (version === importVersion) suiteStatus.textContent = error.message;
    }
  });
  get('apply-suite').addEventListener('click', () => {
    if (!pending) return;
    const count = pending.cases.length;
    applySuite(pending);
    pending = null;
    get('apply-suite').hidden = true;
    suiteStatus.textContent = 'Batería cargada · ' + count + ' casos.';
    controls(cases.firstElementChild)[0].focus();
  });
}
