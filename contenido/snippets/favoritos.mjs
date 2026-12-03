export function restoreFavorites(stored, legacyIds, validIds) {
  let values;
  try {
    values = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(values)) return [];
  const ids = values.map(value => Number.isInteger(value) ? legacyIds[value] : value);
  return [...new Set(ids.filter(id => typeof id === 'string' && validIds.has(id)))];
}
