export const projectStoreKey = 'bia:taller:proyectos:v1';
export const projectHandoffKey = 'bia:taller:proyecto-temporal:v1';
export const projectLimit = 20;
export const projectFields = {
  title: 100, goal: 3000, stack: 300, entry: 500, constraints: 3500, acceptance: 3500, notes: 6000,
};

export function projectFrom(data, flows) {
  const flow = flows.find(item => item.id === data?.flow);
  if (!flow) throw new Error('Elige un flujo de trabajo compatible.');
  const result = {flow: flow.id};
  for (const [field, length] of Object.entries(projectFields)) {
    const value = data[field];
    if (typeof value !== 'string' || value.length > length) {
      throw new Error('Un campo del proyecto está vacío o supera el tamaño permitido.');
    }
    result[field] = value.trim();
  }
  if (!result.title || !result.goal) throw new Error('Escribe un nombre y un objetivo.');
  if (!Array.isArray(data.steps)) throw new Error('Los pasos del proyecto no son válidos.');
  result.steps = flow.steps.map((_, index) => {
    const item = data.steps[index];
    if (!item) return {done: false, evidence: ''};
    if (typeof item.done !== 'boolean' || typeof item.evidence !== 'string' || item.evidence.length > 2000) {
      throw new Error('Revisa el estado o el tamaño de las notas de cada paso.');
    }
    return {done: item.done, evidence: item.evidence.trim()};
  });
  return result;
}

export function importProject(text, flows) {
  if (new TextEncoder().encode(text).length > 128 * 1024) throw new Error('El archivo del proyecto supera 128 KiB.');
  let document;
  try { document = JSON.parse(text); }
  catch { throw new Error('Selecciona un archivo JSON válido.'); }
  if (document?.version !== 1 || document.type !== 'biblioteca-ia-proyecto') {
    throw new Error('Selecciona un proyecto exportado por Biblioteca IA.');
  }
  return projectFrom(document.project, flows);
}

export function projectPrompt(project, flow) {
  const evidence = flow.steps.flatMap((step, index) => {
    const state = project.steps[index];
    return state?.done || state?.evidence
      ? [(state.done ? 'Completado' : 'Pendiente') + ' · ' + step + (state.evidence ? '\nEvidencia: ' + state.evidence : '')]
      : [];
  });
  return {
    flow: flow.id, goal: project.goal, case: evidence.join('\n\n'), stack: project.stack, entry: project.entry,
    constraints: project.constraints, acceptance: project.acceptance, context: project.notes,
  };
}

export function projectSummary(project, flow) {
  const lines = [
    '# ' + project.title, '## Objetivo\n' + project.goal, '## Flujo\n' + flow.title,
  ];
  for (const [label, value] of [
    ['Stack', project.stack], ['Puntos de entrada', project.entry], ['Restricciones', project.constraints],
    ['Criterios de aceptación', project.acceptance], ['Notas', project.notes],
  ]) {
    if (value) lines.push('## ' + label + '\n' + value);
  }
  const steps = flow.steps.map((step, index) => {
    const state = project.steps[index];
    const indent = state.evidence.replace(/\r?\n/g, '\n  ');
    return '- [' + (state.done ? 'x' : ' ') + '] ' + step + (indent ? '\n  Evidencia: ' + indent : '');
  });
  lines.push('## Verificación\n' + steps.join('\n'));
  return lines.join('\n\n') + '\n';
}
