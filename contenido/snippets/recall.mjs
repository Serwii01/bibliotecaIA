export function recallAtK(ranking, relevant, k) {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k debe ser un entero positivo');
  const expected = new Set(relevant);
  if (!expected.size) return null;
  const returned = new Set(ranking.slice(0, k));
  return [...returned].filter(id => expected.has(id)).length / expected.size;
}
