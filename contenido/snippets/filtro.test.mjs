import assert from 'node:assert/strict';
import {test} from 'node:test';

function notasAprobadas(notas, minimo) {
  return notas.filter(nota => nota >= minimo);
}

test('incluye una nota que coincide con el límite', () => {
  assert.deepEqual(notasAprobadas([4, 5, 6], 5), [5, 6]);
});
