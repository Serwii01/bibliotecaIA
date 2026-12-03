import {flows} from './flujos.js';
import {prompt, sensitiveName, contextPackage, evaluate, markdownChecklist, skillDocument, parseJsonRules} from './taller-core.js';

const get = id => document.getElementById(id);
const tool = get('principal').dataset.tool;
const transferKey = 'bia:taller:contexto-temporal:v2';
const promptSessionKey = 'bia:taller:prompt-temporal';
const requested = new URLSearchParams(location.search).get('flujo');
const getFlow = id => flows.find(flow => flow.id === id) || flows[0];
const on = (id, method, handler) => get(id).addEventListener(method, handler);

function localRead(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function localWrite(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], {type: 'text/markdown;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function outputPanel(filename) {
  const output = get('output');
  const status = get('out-status');
  on('copy', 'click', async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = 'Copiado al portapapeles.';
    } catch {
      output.focus();
      output.select();
      status.textContent = 'Texto seleccionado. Cópialo con el teclado.';
    }
  });
  on('export', 'click', () => download(output.value, filename));
  return (value, message = '') => {
    output.value = value;
    get('copy').disabled = get('export').disabled = !value;
    if (get('transfer')) get('transfer').disabled = !value;
    status.textContent = message;
  };
}

function builder() {
  const form = get('prompt');
  const select = get('flow');
  const status = get('form-status');
  const setOutput = outputPanel('prompt-biblioteca-ia.md');
  const key = 'bia:taller:borrador:v1';
  const draft = localRead(key, null);
  const fields = ['goal', 'case', 'stack', 'entry', 'constraints', 'acceptance', 'context', 'mode'];
  const values = () => Object.fromEntries(new FormData(form));
  let temporary, incoming;
  try {
    temporary = JSON.parse(sessionStorage.getItem(promptSessionKey));
    sessionStorage.removeItem(promptSessionKey);
    incoming = JSON.parse(sessionStorage.getItem(transferKey));
  } catch { /* El formulario también funciona sin almacenamiento. */ }

  const restored = temporary || draft;
  if (restored && typeof restored === 'object') {
    for (const field of fields) if (typeof restored[field] === 'string') get(field).value = restored[field];
    status.textContent = temporary ? 'Formulario recuperado de esta pestaña.' : 'Borrador recuperado.';
  }
  get('forget').hidden = !draft;
  select.value = getFlow(requested || restored?.flow).id;

  function clearIncoming() {
    try { sessionStorage.removeItem(transferKey); }
    catch { /* El formulario también funciona sin almacenamiento. */ }
    get('incoming-panel').hidden = true;
  }
  function applyIncoming() {
    const context = get('context');
    context.value = [context.value.trim(), incoming.text].filter(Boolean).join('\n\n');
    if (!get('goal').value.trim()) get('goal').value = incoming.task;
    clearIncoming();
    invalidate();
    status.textContent = 'Paquete añadido a Contexto adicional.';
  }
  if (incoming?.text) {
    if (get('context').value.trim()) get('incoming-panel').hidden = false;
    else applyIncoming();
  }
  on('append-context', 'click', applyIncoming);
  on('discard-context', 'click', clearIncoming);

  function describe() {
    const flow = getFlow(select.value);
    get('flow-description').textContent = flow.description;
    get('case-label').textContent = flow.detail.label;
    get('case').placeholder = flow.detail.hint;
    get('open-context').href = 'contexto.html?flujo=' + encodeURIComponent(flow.id);
    get('open-recipe').href = '../fichas/' + flow.recipe + '.html';
  }
  function invalidate() {
    if (get('output').value) setOutput('', 'Genera el prompt para incluir tus cambios.');
  }
  function generate() {
    const data = values();
    if (!data.goal.trim()) {
      status.textContent = 'Escribe un objetivo.';
      get('goal').focus();
      return;
    }
    const result = prompt(getFlow(select.value), data);
    setOutput(result, 'Prompt listo · ' + result.length.toLocaleString('es') + ' caracteres.');
  }
  form.addEventListener('input', invalidate);
  on('flow', 'change', describe);
  on('prompt', 'submit', event => { event.preventDefault(); generate(); });
  on('open-context', 'click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    try { sessionStorage.setItem(promptSessionKey, JSON.stringify(values())); }
    catch {
      event.preventDefault();
      status.textContent = 'El navegador no pudo conservar el formulario. Abre Paquete de contexto en otra pestaña y copia el resultado.';
    }
  });
  on('sample', 'click', () => {
    const flow = getFlow(select.value);
    const example = {goal: flow.example, case: flow.detail.sample, acceptance: flow.check};
    for (const [field, value] of Object.entries(example)) {
      if (!get(field).value.trim()) get(field).value = value;
    }
    generate();
  });
  on('save', 'click', () => {
    const saved = localWrite(key, values());
    if (saved) get('forget').hidden = false;
    status.textContent = saved ? 'Borrador guardado en este navegador.' : 'El navegador no pudo guardarlo.';
  });
  on('forget', 'click', () => {
    const removed = localWrite(key, null);
    if (removed) get('forget').hidden = true;
    status.textContent = removed ? 'Borrador guardado eliminado.' : 'El navegador no pudo eliminarlo.';
  });
  describe();
}

function contextTool() {
  const form = get('context-form');
  const input = get('files');
  const status = get('file-status');
  const list = get('file-list');
  const submit = form.querySelector('[type=submit]');
  const decoder = new TextDecoder('utf-8', {fatal: true});
  const setOutput = outputPanel('contexto-repo.md');
  const promptUrl = 'prompts.html' + (requested ? '?flujo=' + encodeURIComponent(getFlow(requested).id) : '');
  get('back-to-prompt').href = promptUrl;
  let version = 0;
  let files = [];
  let transferTask = '';

  function renderFiles() {
    list.replaceChildren();
    for (const file of files) {
      const row = document.createElement('li');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = file.selected;
      box.addEventListener('change', () => {
        file.selected = box.checked;
        setOutput('');
      });
      label.append(box, document.createTextNode(file.name));
      row.append(label);
      list.append(row);
    }
  }
  on('files', 'change', async () => {
    const current = ++version;
    const selection = Array.from(input.files);
    const accepted = [];
    const omitted = [];
    submit.disabled = true;
    status.textContent = 'Leyendo archivos…';
    setOutput('');
    for (const file of selection.slice(0, 24)) {
      if (file.size > 128 * 1024 || sensitiveName(file.name)) {
        omitted.push(file.name);
        continue;
      }
      try {
        const text = decoder.decode(await file.arrayBuffer());
        if (text.includes('\0')) omitted.push(file.name);
        else accepted.push({name: file.webkitRelativePath || file.name, text, selected: true});
      } catch {
        omitted.push(file.name);
      }
      if (current !== version) return;
    }
    if (current !== version) return;
    files = accepted;
    renderFiles();
    submit.disabled = false;
    status.textContent = accepted.length + ' archivos leídos.' +
      (omitted.length ? ' Omitidos por nombre, tamaño o formato: ' + omitted.join(', ') + '.' : '') +
      (selection.length > 24 ? ' Se aplicó el límite de 24.' : '');
  });

  on('context-form', 'submit', event => {
    event.preventDefault();
    const task = get('task').value;
    const notes = get('notes').value;
    const selected = files.filter(file => file.selected);
    if (!task.trim() || (!notes.trim() && !selected.length)) {
      setOutput('', 'Describe la tarea y añade una nota o un archivo.');
      return;
    }
    const limit = 180000;
    const size = selected.reduce((total, file) => total + file.text.length, task.length + notes.length);
    if (size > limit) {
      setOutput('', 'El material supera 180 000 caracteres. Reduce la selección.');
      return;
    }
    const result = contextPackage({task, notes, files: selected, redact: get('redact').checked});
    if (result.text.length > limit) {
      setOutput('', 'El paquete supera 180 000 caracteres. Reduce la selección.');
      return;
    }
    transferTask = result.task;
    setOutput(result.text, selected.length + ' archivos · ' + result.masked + ' coincidencias ocultadas. Revisa antes de compartir.');
  });
  form.addEventListener('input', event => {
    if (event.target !== input && get('output').value) setOutput('', 'Crea el paquete para incluir tus cambios.');
  });
  on('clear-context', 'click', () => {
    version++;
    files = [];
    form.reset();
    submit.disabled = false;
    renderFiles();
    setOutput('');
    status.textContent = 'Selección vaciada.';
  });
  on('transfer', 'click', () => {
    try {
      sessionStorage.setItem(transferKey, JSON.stringify({text: get('output').value, task: transferTask}));
      location.assign(promptUrl);
    } catch {
      get('out-status').textContent = 'Usa Copiar y pega el texto en el constructor.';
    }
  });
}

async function skillBuilder() {
  const {presets} = await import('./presets-skill.js');
  const form = get('skill-form');
  const select = get('preset');
  const status = get('skill-status');
  const setOutput = outputPanel('SKILL.md');
  const nameInput = get('skill-name');
  const requestedPreset = new URLSearchParams(location.search).get('plantilla');

  function fill() {
    const preset = presets.find(item => item.id === select.value);
    if (!preset) return;
    const values = {...preset, steps: preset.steps.join('\n')};
    for (const field of ['name', 'description', 'trigger', 'steps', 'deliverable', 'example']) {
      const input = form.elements.namedItem(field);
      if (!input.value.trim()) input.value = values[field];
    }
    setOutput('');
    status.textContent = 'Revisa la plantilla y adapta las instrucciones a tu tarea.';
  }
  if (presets.some(item => item.id === requestedPreset)) {
    select.value = requestedPreset;
    get('load-skill').disabled = false;
    fill();
  }
  on('preset', 'change', () => { get('load-skill').disabled = !select.value; });
  on('load-skill', 'click', fill);
  form.addEventListener('input', event => {
    if (event.target === select) return;
    if (get('output').value) setOutput('', 'Genera la skill para incluir tus cambios.');
    status.textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const content = skillDocument(Object.fromEntries(new FormData(form)));
      setOutput(content, 'Guarda el archivo como ' + nameInput.value.trim() + '/SKILL.md.');
      status.textContent = '';
    } catch (error) {
      setOutput('');
      status.textContent = error.message;
    }
  });
}

function evaluator() {
  const status = get('eval-status');
  const result = get('eval-result');
  const rows = get('results');
  let report = '';
  const terms = (id, delimiter) => [...new Set(get(id).value.split(delimiter).map(term => term.trim()).filter(Boolean))];

  function clearResult(message) {
    report = '';
    result.hidden = true;
    get('export').disabled = true;
    status.textContent = message;
  }

  function run() {
    let rules;
    try { rules = parseJsonRules(get('json-rules').value); }
    catch (error) {
      clearResult(error.message);
      get('json-rules').focus();
      return;
    }
    const variants = ['variant-a', 'variant-b'].map(id => get(id).value);
    const {criteria, scores} = evaluate(variants, {
      must: terms('must', /\r?\n/), mustNot: terms('must-not', /\r?\n/), keys: terms('keys', ','),
      json: get('json').checked, caseSensitive: get('case-sensitive').checked, rules,
    });
    if (!criteria.length || variants.some(text => !text.trim())) {
      clearResult('Añade dos salidas y al menos un criterio.');
      return;
    }
    rows.replaceChildren();
    for (const {label, passes} of criteria) {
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
    }
    const summary = 'A: ' + scores[0] + '/' + criteria.length + ' · B: ' + scores[1] + '/' + criteria.length;
    report = '# Comparación A/B\n\n' + summary + '\n\n' +
      criteria.map(({label, passes}) => '- ' + label + ' · A ' + (passes[0] ? 'pasa' : 'falla') +
        ', B ' + (passes[1] ? 'pasa' : 'falla')).join('\n') + '\n';
    result.hidden = false;
    get('export').disabled = false;
    status.textContent = summary;
  }

  on('evaluator', 'submit', event => { event.preventDefault(); run(); });
  on('evaluator', 'input', () => {
    if (report || status.textContent) clearResult(report ? 'Vuelve a comparar para aplicar los cambios.' : '');
  });
  on('sample', 'click', () => {
    const example = {
      'variant-a': '{"items":[{"id":"0017"}],"estado":"pendiente","total":0}',
      'variant-b': '{"items":[{"id":17}],"estado":"pendiente","total":null}',
      'json-rules': '/items/0/id = "0017"\n/total : number\n/estado = "pendiente"',
    };
    for (const [id, value] of Object.entries(example)) {
      if (!get(id).value.trim()) get(id).value = value;
    }
    run();
  });
  on('export', 'click', () => download(report, 'comparacion-ia.md'));
}

function checklists() {
  const select = get('flow');
  let flow = getFlow(requested);
  select.value = flow.id;
  const key = () => 'bia:taller:checklist:v1:' + flow.id;
  const load = () => {
    const state = localRead(key(), []);
    return Array.isArray(state) ? [...new Set(state.filter(index =>
      Number.isInteger(index) && index >= 0 && index < flow.steps.length))] : [];
  };
  let checked = load();

  function progress(saved = true) {
    get('progress').max = flow.steps.length;
    get('progress').value = checked.length;
    get('check-status').textContent = checked.length + ' de ' + flow.steps.length + ' pasos completados.' +
      (saved ? '' : ' El navegador no pudo guardar los cambios.');
    get('clear-checks').disabled = !checked.length;
  }
  function render(saved = true) {
    get('check-description').textContent = flow.description;
    get('link-prompt').href = 'prompts.html?flujo=' + encodeURIComponent(flow.id);
    get('link-recipe').href = '../fichas/' + flow.recipe + '.html';
    const list = get('steps');
    list.replaceChildren();
    flow.steps.forEach((step, index) => {
      const row = document.createElement('li');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = checked.includes(index);
      box.addEventListener('change', () => {
        checked = box.checked ? [...checked, index] : checked.filter(value => value !== index);
        progress(localWrite(key(), checked));
      });
      label.append(box, document.createTextNode(step));
      row.append(label);
      list.append(row);
    });
    progress(saved);
  }
  on('flow', 'change', () => {
    flow = getFlow(select.value);
    checked = load();
    const url = new URL(location.href);
    url.searchParams.set('flujo', flow.id);
    history.replaceState(null, '', url);
    render();
  });
  on('clear-checks', 'click', () => {
    checked = [];
    render(localWrite(key(), null));
    get('steps').querySelector('input').focus();
  });
  on('export', 'click', () => download(markdownChecklist(flow, checked), 'checklist-' + flow.id + '.md'));
  render();
}

const tools = {prompts: builder, contexto: contextTool, evaluar: evaluator, skills: skillBuilder, checklists};
tools[tool]();
