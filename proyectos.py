"""Interfaz del espacio de proyectos del taller."""
from html import escape as e


SAMPLES = {
    "primera-app": {
        "title": "Mi primera app de tareas", "flow": "arrancar",
        "goal": "Crear una lista donde pueda escribir una tarea y recuperarla al recargar la página.",
        "stack": "HTML, CSS y JavaScript en el navegador",
        "entry": "index.html, app.js",
        "constraints": "Empieza con una pantalla. Usa datos de ejemplo y conserva lo que ya funciona.",
        "acceptance": "Una tarea con título aparece en la lista y sigue tras recargar. Un título de solo espacios no agrega nada.",
        "notes": "Prueba con «Leer documentación» y luego con tres espacios."
    },
    "regresion-api": {
        "title": "Regresión en el cálculo de importes", "flow": "tests",
        "goal": "Corregir el recorrido que devuelve un total ausente después de guardar un importe de cero.",
        "stack": "API REST, base de datos SQL y cliente web",
        "entry": "Punto de entrada de guardado, persistencia y lectura del importe",
        "constraints": "Conserva el contrato HTTP, los datos existentes y el tratamiento actual de importes ausentes.",
        "acceptance": "El importe 0 se guarda y se devuelve como número. Un importe ausente sigue produciendo un error. Añade evidencia antes y después.",
        "notes": "Usa datos de prueba. Separa el fallo de la API de cualquier problema de presentación."
    },
}


def body(options):
    fields = [
        ("title", "Nombre del proyecto", 100), ("goal", "Resultado que quieres conseguir", 3000),
        ("stack", "Stack y versiones", 300), ("entry", "Archivos o puntos de entrada", 500),
        ("constraints", "Restricciones y comportamiento que debes conservar", 3500),
        ("acceptance", "Criterios de aceptación", 3500), ("notes", "Notas para el siguiente paso", 6000),
    ]
    blocks = {}
    for key, label, size in fields:
        required = " required" if key in ("title", "goal") else ""
        attrs = f'id="project-{key}" name="{key}" maxlength="{size}"{required}'
        control = f'<input {attrs}>' if key in ("title", "stack", "entry") else f'<textarea {attrs}></textarea>'
        blocks[key] = f'<label for="project-{key}">{e(label)}</label>{control}'

    return f'''<div class="project-layout">
<aside class="studio-panel project-sidebar" aria-labelledby="project-list-title">
<h2 id="project-list-title">Mis proyectos</h2>
<p id="project-list-empty">Crea un proyecto o empieza con un ejemplo.</p>
<div id="project-list" class="project-list"></div>
<div class="studio-actions"><button type="button" class="primary" id="new-project">Nuevo proyecto</button>
<button type="button" id="import-project">Importar JSON</button>
<input type="file" id="project-file" accept=".json,application/json" hidden></div>
<label for="project-template">Ejemplos</label>
<select id="project-template"><option value="">Elige un ejemplo</option><option value="primera-app">Mi primera app de tareas</option>
<option value="regresion-api">Regresión en una API</option></select>
<div class="studio-actions"><button type="button" id="load-template">Abrir ejemplo</button></div>
<p class="studio-status" id="project-list-status" role="status">Los proyectos guardados viven en este navegador.</p>
</aside>
<form id="project-form" class="studio-panel">
<fieldset id="project-editor" disabled><legend id="project-mode">Proyecto nuevo</legend>
<div class="field-row"><div>{blocks["title"]}</div><div><label for="project-flow">Flujo de trabajo</label>
<select id="project-flow" name="flow">{options}</select></div></div>
{blocks["goal"]}
<div class="field-row"><div>{blocks["stack"]}</div><div>{blocks["entry"]}</div></div>
{blocks["constraints"]}{blocks["acceptance"]}
<h2 id="project-steps-title">Verificación del cambio</h2>
<p id="project-progress" class="studio-status" role="status"></p>
<progress id="project-meter" aria-label="Pasos comprobados" value="0" max="4"></progress>
<div id="project-steps" class="project-steps" aria-labelledby="project-steps-title"></div>
{blocks["notes"]}
<div class="studio-actions"><button type="submit" class="primary">Guardar proyecto</button>
<button type="button" id="project-prompt">Guardar y abrir en el constructor</button>
<button type="button" id="project-markdown">Descargar resumen .md</button>
<button type="button" id="project-json">Exportar JSON</button>
<button type="button" id="project-remove" hidden>Eliminar proyecto</button></div>
<div id="project-confirm" hidden><p>Se eliminará este proyecto del navegador.</p>
<button type="button" id="project-delete">Confirmar eliminación</button>
<button type="button" id="project-cancel-delete">Cancelar</button></div>
<p id="project-status" class="studio-status" role="status"></p>
</fieldset></form></div>'''
