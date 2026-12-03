const search = document.getElementById('search');
const topic = document.getElementById('topic');
const count = document.getElementById('count');
const more = document.getElementById('more');
const clear = document.getElementById('clear');
const empty = document.getElementById('empty');
const title = document.getElementById('catalog-title');
const filters = [...document.querySelectorAll('button[data-type]')];
const params = new URLSearchParams(location.search);
const onlySaved = params.get('guardados') === '1';
const pageSize = 18;
let visibleLimit = pageSize;
let type = filters.find(button => button.dataset.type === params.get('tipo'))?.dataset.type || 'Todos';
search.value = params.get('q') || '';
topic.value = [...topic.options].some(option => option.value === params.get('tema')) ? params.get('tema') : '';

function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

const cards = [...document.querySelectorAll('.card')].map(card => {
  const {id, kind, topic} = card.dataset;
  const heading = card.querySelector('h3');
  const text = normalize([kind, topic, heading.textContent, card.dataset.search].join(' '));
  bindFavorite(card.querySelector('.favorite'), id, heading.textContent, () => {
    render();
    if (onlySaved) {
      const nextFavorite = document.querySelector('.card:not([hidden]) .favorite');
      (nextFavorite || search).focus();
    }
  });
  return {card, id, kind, topic, text};
});

function render() {
  const terms = normalize(search.value.trim()).split(/\s+/);
  let matched = 0;
  cards.forEach(({card, id, kind, topic: cardTopic, text}) => {
    const matches = (!onlySaved || favorites.has(id)) &&
      (type === 'Todos' || type === kind) &&
      (!topic.value || topic.value === cardTopic) &&
      terms.every(term => text.includes(term));
    if (matches) matched++;
    card.hidden = !matches || matched > visibleLimit;
  });
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === type)));
  const shown = Math.min(visibleLimit, matched);
  count.textContent = shown < matched ? shown + ' de ' + matched + ' recursos' : matched + (matched === 1 ? ' recurso' : ' recursos');
  empty.hidden = matched > 0;
  empty.textContent = onlySaved && favorites.size === 0
    ? 'Todavía no has guardado recursos. Pulsa la estrella de cualquier ficha para añadirla.'
    : 'No hay recursos con estos filtros. Prueba otra búsqueda o limpia los filtros.';
  more.hidden = shown === matched;
  clear.hidden = !(search.value || topic.value || type !== 'Todos');
}

function applyFilters() {
  visibleLimit = pageSize;
  const url = new URL(location.href);
  [['q', search.value.trim()], ['tema', topic.value], ['tipo', type === 'Todos' ? '' : type]].forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  });
  history.replaceState(null, '', url);
  render();
}

search.addEventListener('input', applyFilters);
topic.addEventListener('change', applyFilters);
filters.forEach(button => button.addEventListener('click', () => {
  type = button.dataset.type;
  applyFilters();
}));
clear.addEventListener('click', () => {
  search.value = '';
  topic.value = '';
  type = 'Todos';
  applyFilters();
  search.focus();
});
more.addEventListener('click', () => {
  const previouslyVisible = cards.filter(({card}) => !card.hidden).length;
  visibleLimit += pageSize;
  render();
  const next = cards.filter(({card}) => !card.hidden)[previouslyVisible];
  next?.card.querySelector('h3 a').focus();
});
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey &&
      !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) && !event.target.isContentEditable) {
    event.preventDefault();
    search.focus();
  }
});
if (onlySaved) {
  title.textContent = 'Tus recursos guardados';
  document.querySelector('.saved-link').setAttribute('aria-current', 'page');
}
render();
