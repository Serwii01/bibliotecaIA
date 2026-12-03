import assert from 'node:assert/strict';
import {test} from 'node:test';
import {importProject, projectFrom, projectPrompt, projectSummary} from '../assets/proyectos-core.js';

const flows = [{id:'api', title:'Diseñar una API', steps:['Define el contrato', 'Prueba el punto de entrada']}];
const input = {title:' Guardar un importe ', flow:'api', goal:'Conservar 0 en la respuesta', stack:'Java',
  entry:'Api.java', constraints:'Mantén 422 para ausentes', acceptance:'El total 0 se devuelve como número',
  notes:'Datos ficticios', steps:[{done:true,evidence:'POST: 201\nTotal: 0'}]};

test('un proyecto conserva la evidencia y rellena pasos que aún no tienen datos', () => {
  const project = projectFrom(input, flows);
  assert.equal(project.title, 'Guardar un importe');
  assert.deepEqual(project.steps, [{done:true,evidence:'POST: 201\nTotal: 0'}, {done:false,evidence:''}]);
  assert.match(projectSummary(project, flows[0]), /\[x\] Define el contrato\n  Evidencia: POST: 201\n  Total: 0/);
  const fields = projectPrompt(project, flows[0]);
  assert.equal(fields.flow, 'api');
  assert.equal(fields.goal, input.goal);
  assert.equal(fields.context, input.notes);
  assert.match(fields.case, /Completado · Define el contrato/);
  assert.ok(!fields.case.includes('Prueba el punto de entrada'));
});

test('exporta e importa proyectos sin mezclar un identificador externo con los guardados', () => {
  const doc = {version:1,type:'biblioteca-ia-proyecto',project:{...input,id:'aceptar-otra-cuenta'}};
  const imported = importProject(JSON.stringify(doc), flows);
  assert.deepEqual(imported, projectFrom(input, flows));
  assert.ok(!Object.hasOwn(imported, 'id'));
  assert.throws(() => importProject('{', flows), /JSON válido/);
  assert.throws(() => importProject(JSON.stringify({...doc,version:2}), flows), /exportado/);
  assert.throws(() => projectFrom({...input,flow:'inexistente'}, flows), /flujo/);
  assert.throws(() => projectFrom({...input,title:'   '}, flows), /nombre y un objetivo/);
  assert.throws(() => projectFrom({...input,steps:[{done:'true',evidence:'texto'}]}, flows), /notas/);
});
