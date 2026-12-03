const forms = [...document.querySelectorAll('[data-lesson]')];
const lessonIds = forms.map(form => form.dataset.lesson);
const storageKey = 'bia:aprendizaje:primeros-pasos:v1';
let complete = new Set();

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) complete = new Set(saved.filter(id => lessonIds.includes(id)));
} catch { /* La práctica también funciona sin almacenamiento. */ }

function updateProgress(saved = true) {
  document.getElementById('learn-meter').value = complete.size;
  document.getElementById('learn-status').textContent = complete.size + ' de ' + forms.length +
    ' comprobaciones completadas.' + (saved ? '' : ' El navegador no pudo guardar el progreso.');
  const next = lessonIds.find(id => !complete.has(id));
  const link = document.getElementById('next-lesson');
  link.href = next ? '#' + next : 'taller/proyectos.html?ejemplo=primera-app';
  link.textContent = next ? 'Continuar' : 'Pasar al primer proyecto';
}

for (const form of forms) {
  const id = form.dataset.lesson;
  const feedback = form.querySelector('[role=status]');
  if (complete.has(id)) feedback.textContent = 'Completado. ' + form.dataset.feedback;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const answer = new FormData(form).get('answer');
    if (answer !== form.dataset.answer) {
      feedback.textContent = 'Prueba otra opción. Relee la práctica y busca una acción que puedas comprobar.';
      return;
    }
    complete.add(id);
    feedback.textContent = 'Completado. ' + form.dataset.feedback;
    let saved = true;
    try {
      const current = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(current)) current.filter(key => lessonIds.includes(key)).forEach(key => complete.add(key));
      localStorage.setItem(storageKey, JSON.stringify([...complete]));
    } catch { saved = false; }
    updateProgress(saved);
  });
}
updateProgress();
