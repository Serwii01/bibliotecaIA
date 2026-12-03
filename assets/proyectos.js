import {flows} from './flujos.js';
import {projectFrom, projectFields, projectStoreKey, projectHandoffKey, projectLimit, importProject,
  projectPrompt, projectSummary} from './proyectos-core.js';
import {projectSamples} from './proyectos-ejemplos.js';

export function projects(download) {
  const get = id => document.getElementById(id);
  const form = get('project-form');
  const fieldset = get('project-editor');
  const picker = get('project-flow');
  const list = get('project-list');
  const steps = get('project-steps');
  const message = get('project-status');
  const listStatus = get('project-list-status');
  let active;
  let flow;
  let dirty = false;
  let importVersion = 0;
  let stepDrafts = new Map();

  function readStore() {
    const raw = JSON.parse(localStorage.getItem(projectStoreKey) || '[]');
    if (!Array.isArray(raw)) throw new Error('El almacenamiento de proyectos no tiene un formato válido.');
    return raw.filter(item => typeof item?.id === 'string' && typeof item.revision === 'string' && item.project);
  }

  function showProjects() {
    let projects;
    try { projects = readStore(); }
    catch {
      listStatus.textContent = 'No se pudieron leer los proyectos guardados. Puedes trabajar y exportar el proyecto como JSON.';
      return;
    }
    list.replaceChildren();
    get('project-list-empty').hidden = !!projects.length;
    for (const record of projects) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'project-item';
      const name = document.createElement('strong');
      name.textContent = record.project.title || 'Proyecto';
      const meta = document.createElement('small');
      meta.textContent = flows.find(item => item.id === record.project.flow)?.title ?? 'Flujo sin seleccionar';
      button.append(name, meta);
      if (record.id === active?.id) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => {
        if (!canLeave()) return;
        try {
          const fresh = readStore().find(item => item.id === record.id);
          if (!fresh) throw new Error('Este proyecto ya no está disponible.');
          open(fresh.project, fresh);
        } catch (error) { listStatus.textContent = error.message; }
      });
      list.append(button);
    }
  }

  function readSteps() {
    return [...steps.querySelectorAll('.project-step')].map(row => ({
      done: row.querySelector('input').checked, evidence: row.querySelector('textarea').value,
    }));
  }

  function progress() {
    const count = readSteps().filter(item => item.done).length;
    get('project-meter').max = flow.steps.length;
    get('project-meter').value = count;
    get('project-progress').textContent = count + ' de ' + flow.steps.length + ' pasos comprobados.';
  }

  function renderSteps(initial = []) {
    steps.replaceChildren();
    flow.steps.forEach((step, index) => {
      const row = document.createElement('div');
      row.className = 'project-step';
      const label = document.createElement('label');
      label.className = 'check-label';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(initial[index]?.done);
      label.append(checkbox, document.createTextNode(step));
      const note = document.createElement('textarea');
      note.setAttribute('aria-label', 'Evidencia del paso ' + (index + 1));
      note.placeholder = 'Evidencia: comando, resultado o enlace';
      note.maxLength = 2000;
      note.value = initial[index]?.evidence ?? '';
      checkbox.addEventListener('change', progress);
      row.append(label, note);
      steps.append(row);
    });
    progress();
  }

  function canLeave() {
    return !dirty || window.confirm('Hay cambios sin guardar. ¿Quieres abrir otro proyecto de todos modos?');
  }

  function open(values = {}, record = null) {
    const data = record ? projectFrom(values, flows) : values;
    active = record;
    dirty = !record && Boolean(values.title);
    stepDrafts = new Map();
    fieldset.disabled = false;
    get('project-mode').textContent = record ? 'Editar proyecto' : 'Proyecto nuevo';
    for (const field of Object.keys(projectFields)) get('project-' + field).value = data[field] || '';
    flow = flows.find(item => item.id === data.flow) ?? flows[0];
    picker.value = flow.id;
    renderSteps(data.steps);
    get('project-remove').hidden = !record;
    get('project-confirm').hidden = true;
    message.textContent = dirty ? 'Borrador abierto. Guárdalo para retomarlo después.' : '';
    showProjects();
    get('project-title').focus();
  }

  function readProject() {
    return projectFrom({...Object.fromEntries(new FormData(form)), steps: readSteps()}, flows);
  }

  function save() {
    const data = readProject();
    const records = readStore();
    const existing = active && records.find(item => item.id === active.id);
    if (active && existing?.revision !== active.revision) {
      throw new Error('El proyecto cambió en otra pestaña. Exporta tu borrador JSON antes de recargar.');
    }
    if (!active && records.length >= projectLimit) throw new Error('Puedes guardar hasta 20 proyectos. Exporta uno antes de eliminarlo.');
    const updated = {id: active?.id ?? crypto.randomUUID(), revision: crypto.randomUUID(), project: data};
    localStorage.setItem(projectStoreKey, JSON.stringify([updated, ...records.filter(item => item.id !== updated.id)]));
    active = updated;
    dirty = false;
    get('project-mode').textContent = 'Editar proyecto';
    get('project-remove').hidden = false;
    message.textContent = 'Proyecto guardado en este navegador.';
    showProjects();
    return data;
  }

  function attempt(action) {
    try { action(); }
    catch (error) { message.textContent = error.message || 'El navegador no pudo completar la acción.'; }
  }

  get('new-project').addEventListener('click', () => { if (canLeave()) open(); });
  get('load-template').addEventListener('click', () => {
    const sample = projectSamples[get('project-template').value];
    if (!sample) {
      listStatus.textContent = 'Elige un ejemplo.';
      return;
    }
    if (canLeave()) open(sample);
  });
  form.addEventListener('input', () => {
    dirty = true;
    message.textContent = 'Cambios sin guardar.';
  });
  picker.addEventListener('change', () => {
    stepDrafts.set(flow.id, readSteps());
    flow = flows.find(item => item.id === picker.value);
    renderSteps(stepDrafts.get(flow.id));
  });
  form.addEventListener('submit', event => { event.preventDefault(); attempt(save); });
  get('project-prompt').addEventListener('click', () => attempt(() => {
    const data = save();
    sessionStorage.setItem(projectHandoffKey, JSON.stringify(projectPrompt(data, flow)));
    location.assign('prompts.html?proyecto=1');
  }));
  get('project-markdown').addEventListener('click', () => attempt(() => {
    download(projectSummary(readProject(), flow), 'resumen-biblioteca-ia.md');
  }));
  get('project-json').addEventListener('click', () => attempt(() => {
    const text = JSON.stringify({version: 1, type: 'biblioteca-ia-proyecto', project: readProject()}, null, 2);
    download(text, 'proyecto-biblioteca-ia.json', 'application/json;charset=utf-8');
  }));
  get('project-remove').addEventListener('click', () => {
    get('project-confirm').hidden = false;
    get('project-cancel-delete').focus();
  });
  get('project-cancel-delete').addEventListener('click', () => {
    get('project-confirm').hidden = true;
    get('project-remove').focus();
  });
  get('project-delete').addEventListener('click', () => attempt(() => {
    const records = readStore();
    if (records.find(item => item.id === active.id)?.revision !== active.revision) {
      throw new Error('El proyecto cambió en otra pestaña. Recarga para ver su estado actual.');
    }
    localStorage.setItem(projectStoreKey, JSON.stringify(records.filter(item => item.id !== active.id)));
    open();
    listStatus.textContent = 'Proyecto eliminado.';
  }));

  const input = get('project-file');
  get('import-project').addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const version = ++importVersion;
    try {
      if (file.size > 128 * 1024) throw new Error('El archivo del proyecto supera 128 KiB.');
      const text = new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer());
      if (version !== importVersion) return;
      const imported = importProject(text, flows);
      if (canLeave()) open(imported);
    } catch (error) { if (version === importVersion) listStatus.textContent = error.message; }
  });

  window.addEventListener('beforeunload', event => {
    if (dirty) event.preventDefault();
  });
  showProjects();
  const params = new URLSearchParams(location.search);
  const example = params.get('ejemplo');
  const requested = params.get('flujo');
  if (Object.hasOwn(projectSamples, example)) open(projectSamples[example]);
  else if (flows.some(item => item.id === requested)) open({flow: requested});
}
