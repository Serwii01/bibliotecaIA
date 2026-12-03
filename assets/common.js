const favoritesKey = 'biblioteca-guardados';
const favorites = loadFavorites();

function loadFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(favoritesKey) || '[]');
    if (Array.isArray(stored)) {
      const ids = stored.map(value => Number.isInteger(value) ? legacyResourceIds[value] : value);
      return new Set(ids.filter(value => typeof value === 'string'));
    }
  } catch {
    // The catalog also works when local storage is unavailable.
  }
  return new Set();
}

function updateFavoriteButton(button, id, title) {
  const isSaved = favorites.has(id);
  button.textContent = isSaved ? '★' : '☆';
  button.setAttribute('aria-pressed', String(isSaved));
  button.setAttribute('aria-label', (isSaved ? 'Quitar de guardados: ' : 'Guardar ') + title);
}

function bindFavorite(button, id, title, onChange = () => {}) {
  updateFavoriteButton(button, id, title);
  button.addEventListener('click', () => {
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    try {
      localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
    } catch {
      // The change still applies to the current page.
    }
    updateFavoriteButton(button, id, title);
    onChange();
  });
}
