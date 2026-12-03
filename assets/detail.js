const favorite = document.querySelector('[data-favorite]');
const title = document.querySelector('h1').textContent;
bindFavorite(favorite, favorite.dataset.favorite, title);

const copy = document.getElementById('copy');
if (copy) {
  const template = document.getElementById('template');
  const status = document.getElementById('copy-status');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(template.textContent);
      status.textContent = 'Plantilla copiada.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(template);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Texto seleccionado. Copia con el teclado.';
    }
  });
}
