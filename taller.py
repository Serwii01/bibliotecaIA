"""Genera herramientas que procesan el material en el navegador."""
import json
import re
from html import escape as e

import proyectos

TOOLS = [
    ("prompts", "Constructor de prompts", "Adapta un encargo al repo, el stack y tus criterios de aceptación.", "⌘"),
    ("contexto", "Paquete de contexto", "Reúne archivos y notas en Markdown para tu asistente.", "▤"),
    ("evaluar", "Comparador A/B", "Compara dos salidas con pruebas de texto y de estructura JSON.", "◫"),
    ("skills", "Generador de skills", "Convierte un procedimiento repetible en un SKILL.md.", "◇"),
    ("checklists", "Listas de trabajo", "Sigue un flujo y guarda su progreso en el navegador.", "✓"),
    ("proyectos", "Mis proyectos", "Guarda el encargo de tu proyecto, sus comprobaciones y la evidencia.", "▣"),
]

FLOWS = [
    ("arrancar", "Empezar una app", "primer-vertical"),
    ("repo", "Retomar un repo", "mapa-de-repo"),
    ("feature", "Implementar una funcionalidad", "contrato-de-tarea"),
    ("debug", "Depurar un fallo", "repro-minima"),
    ("frontend", "Construir una interfaz", "formulario-tres-estados"),
    ("api", "Diseñar una API", "contrato-error"),
    ("datos", "Migrar datos", "migracion-compatibilidad"),
    ("tests", "Cerrar una regresión", "regresion-antes-despues"),
    ("review", "Revisar un cambio de IA", "revisar-diff"),
    ("refactor", "Refactorizar", "refactor-en-fases"),
    ("release", "Preparar un despliegue", "preview-con-smoke"),
    ("rag", "Evaluar un RAG", "lab-diagnostico-rag"),
]


# Cada flujo pide la evidencia que más ayuda a verificar el encargo.
FLOW_INPUTS = {
    "arrancar": ("Usuario, acción y persistencia", "Quién hace qué, qué se guarda y cómo se recupera.", "Una persona crea una tarea. Al recargar se mantiene el título y el estado."),
    "repo": ("Recorrido que quieres entender", "Acción, punto de entrada conocido y efecto por localizar.", "Menú de consola → opción Listar pilotos → DAO JDBC → salida del programa."),
    "feature": ("Estado inicial, acción y resultado", "Describe un caso habitual, uno límite y un caso que quede fuera.", "Exportar las filas filtradas. Escapar valores con comillas. Con cero filas, exportar solo cabeceras."),
    "debug": ("Reproducción, observado y esperado", "Incluye pasos exactos, entrada y fragmento relevante del error.", "Al enviar un título con espacios se crea una fila vacía. Se espera un error de validación y cero escrituras."),
    "frontend": ("Pantallas y estados", "Incluye carga, vacío, error y la interacción principal.", "Un formulario muestra errores junto a cada campo, conserva los valores al fallar y permite corregirlos con el teclado."),
    "api": ("Contrato HTTP y ejemplos", "Método, ruta, entrada, respuesta esperada y errores.", "POST /tareas recibe título. Devuelve 201 con el ID, o 422 con los errores de campo si el título está vacío."),
    "datos": ("Versiones, invariantes y vuelta atrás", "Explica qué versiones conviven, qué datos deben preservarse y cómo revertir.", "Durante el despliegue conviven versiones que leen la columna vieja y la nueva. Preservar cero y nulo como valores distintos."),
    "tests": ("Caso fallido y comportamiento de control", "Entrada que dispara el error, salida actual y caso cercano que ya funciona.", "Un importe de 0 debe guardarse como 0. Un importe ausente sigue produciendo un error de validación."),
    "review": ("Alcance del diff y consumidores afectados", "Identifica la rama, el rango de commits o los archivos y los puntos de entrada.", "Revisar el cambio en findById y comprobar cómo procesa el controlador un identificador ausente."),
    "refactor": ("Comportamiento que debe preservarse", "Anota contratos, efectos externos y el comando que comprueba el recorrido.", "Extraer el formateo del menú sin cambiar textos, orden de filas ni códigos de salida."),
    "release": ("Entorno, smoke test y señal de reversión", "Indica destino, comandos de comprobación y condición para revertir.", "En la vista previa, comprobar la portada y una lectura de datos. Revertir si falla el arranque o la lectura."),
    "rag": ("Corpus, casos y métrica", "Incluye documentos, preguntas con y sin respuesta y la métrica que quieres medir.", "Usar preguntas con referencias conocidas y preguntas sin respuesta. Medir recall@5 y porcentaje de respuestas con cita válida."),
}


def home_tools():
    return "".join(f'''<a class="tool-tile" href="taller/{key}.html"><span class="tile-icon" aria-hidden="true">{icon}</span>
<strong>{title}</strong><span>{description}</span><b>Abrir herramienta <span aria-hidden="true">→</span></b></a>'''
                   for key, title, description, icon in TOOLS)


def text_field(label, key, placeholder="", *, required=False):
    return f'<label for="{key}">{label}</label><textarea id="{key}" name="{key}" placeholder="{e(placeholder)}" {"required" if required else ""}></textarea>'


def output(title, extra="", extension=".md"):
    return f'''<aside class="studio-output" aria-labelledby="out-title">
<h2 id="out-title">{title}</h2><textarea id="output" aria-label="{title}" placeholder="La salida aparecerá aquí." readonly></textarea>
<div class="studio-actions"><button type="button" class="primary" id="copy" disabled>Copiar</button><button type="button" id="export" disabled>Descargar {extension}</button>{extra}</div>
<p class="studio-status" id="out-status" role="status"></p></aside>'''


def pages(options, skill_options):
    step_example = "Identifica consumidores.\nComprueba las entradas y salidas anteriores y nuevas."
    rule_example = '/items/0/id = "0017"\n/total : number\n/estado : string'
    prompt = f'''<div class="studio-grid"><form class="studio-panel" id="prompt">
<div class="field-row"><div><label for="flow">Tipo de tarea</label><select name="flow" id="flow">{options}</select></div>
<div><label for="mode">Modo de trabajo</label><select id="mode" name="mode"><option value="plan">Planificar</option><option value="implement">Implementar</option><option value="review">Revisar</option></select></div></div>
<p id="flow-description" class="studio-status"></p>
{text_field("Objetivo de la tarea", "goal", "Describe qué quieres conseguir y para quién.", required=True)}
<label id="case-label" for="case">Datos del caso</label><textarea id="case" name="case"></textarea>
<div class="field-row"><div><label for="stack">Stack y versiones</label><input id="stack" name="stack" placeholder="Java 21, Maven, MariaDB"></div>
<div><label for="entry">Archivos o puntos de entrada</label><input id="entry" name="entry" placeholder="pom.xml, src/Main.java"></div></div>
{text_field("Restricciones y comportamiento que hay que conservar", "constraints")}
{text_field("Criterios de aceptación", "acceptance", "Incluye entradas y resultados esperados.")}
{text_field("Contexto adicional", "context", "Pega un diff, notas o el paquete de contexto.")}
<div class="studio-actions"><a id="open-context" href="contexto.html">Seleccionar archivos para el prompt</a><a id="open-recipe" href="../#catalogo">Consultar la receta</a></div>
<div id="project-incoming" hidden><p>El proyecto está listo para cargar. Esta acción reemplaza los campos actuales del encargo.</p>
<div class="studio-actions"><button type="button" id="load-project">Cargar encargo del proyecto</button><button type="button" id="discard-project">Descartar encargo</button></div></div>
<div id="incoming-panel" hidden><p>Hay un paquete de contexto listo para añadir.</p>
<div class="studio-actions"><button type="button" id="append-context">Añadir paquete</button><button type="button" id="discard-context">Descartar paquete</button></div></div>
<div class="studio-actions"><button class="primary" type="submit">Generar prompt</button><button id="sample" type="button">Rellenar con un ejemplo</button>
<button id="save" type="button">Guardar borrador</button><button id="forget" type="button" hidden>Borrar borrador guardado</button></div>
<p id="form-status" role="status" class="studio-status">El borrador se guarda aquí solo si lo eliges.</p>
</form>{output("Prompt generado")}</div>'''
    transfer = '<button type="button" id="transfer" disabled>Usar en el constructor</button>'
    context = f'''<div class="studio-grid"><form class="studio-panel" id="context-form">
<label for="task">Tarea o pregunta sobre el repo</label><input id="task" required placeholder="Qué quieres cambiar">
<div class="field-row"><div><label for="files">Archivos concretos</label><input id="files" type="file" multiple aria-describedby="file-hint"></div>
<div id="folder-picker" hidden><label for="folder">Carpeta del repositorio</label><input id="folder" type="file" webkitdirectory multiple aria-describedby="file-hint"></div></div>
<p class="studio-status" id="file-hint">Cada selección sustituye a la anterior. Puedes incluir hasta 24 archivos de 128 KiB y obtener hasta 180 000 caracteres. Solo se leen los archivos marcados, en este navegador.</p>
<p id="file-status" class="studio-status" role="status"></p>
<div id="file-selection" hidden>
<label for="file-search">Filtrar por ruta</label><input id="file-search" type="search" placeholder="Ejemplo: src/, pom.xml o .test">
<p id="file-count" class="studio-status" role="status"></p>
<ul id="file-list" class="step-list" aria-label="Archivos disponibles"></ul>
<button id="more-files" type="button" hidden>Mostrar más archivos</button>
</div>
{text_field("Notas, comandos o errores", "notes", "Pega el paso de reproducción, la versión o una traza.")}
<label class="check-label"><input id="redact" type="checkbox" checked> Ocultar formatos comunes de credenciales</label>
<p class="studio-status">Revisa la salida antes de compartirla. El detector cubre patrones conocidos.</p>
<p><a id="back-to-prompt" href="prompts.html">Volver al constructor</a></p>
<div class="studio-actions"><button class="primary" type="submit">Crear paquete</button><button id="clear-context" type="button">Vaciar selección</button></div>
</form>{output("Paquete Markdown", transfer)}</div>'''
    skills = f'''<div class="studio-grid"><form class="studio-panel" id="skill-form">
<label for="preset">Plantilla del catálogo</label><select id="preset"><option value="">Empezar desde cero</option>{skill_options}</select>
<div class="studio-actions"><button id="load-skill" type="button" disabled>Rellenar campos vacíos</button></div>
<label for="skill-name">Nombre de la carpeta</label>
<input id="skill-name" name="name" required maxlength="64" pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-describedby="skill-name-hint" placeholder="revisar-contratos-api">
<p class="studio-status" id="skill-name-hint">Usa hasta 64 letras minúsculas sin tildes, números y guiones simples.</p>
{text_field("Qué hace", "description", "Revisa un cambio de contrato y señala qué consumidores afecta.", required=True)}
{text_field("Cuándo se debe activar", "trigger", "Cuando se pide revisar cambios de campos, tipos o valores de una API.", required=True)}
{text_field("Fuera de alcance", "scope", "Por ejemplo, cambios de estilo que no afectan al contrato.")}
{text_field("Procedimiento (un paso por línea)", "steps", step_example, required=True)}
{text_field("Resultado que debe entregar", "deliverable", "Archivos afectados, casos verificados y pasos pendientes.", required=True)}
{text_field("Ejemplo para probar la activación", "example", "Revisa este diff que cambia el tipo del campo total.")}
<div class="studio-actions"><button class="primary" type="submit">Generar SKILL.md</button></div>
<p class="studio-status" id="skill-status" role="status"></p>
</form>{output("Skill generada", extension="SKILL.md")}</div>'''
    evaluator = f'''<form id="evaluator" class="studio-panel eval-form">
<div class="suite-actions">
<button id="add-case" type="button">Añadir caso</button><button id="open-suite" type="button">Importar batería JSON</button>
<input id="import-suite" type="file" accept=".json,application/json" hidden>
<button id="apply-suite" type="button" hidden>Cargar batería seleccionada</button>
<button id="save-suite" type="button">Exportar batería JSON</button>
</div>
<p id="suite-status" class="studio-status" role="status">La batería exportada incluye las salidas y las reglas.</p>
<div id="cases">
<fieldset class="eval-case"><legend>Caso 1</legend>
<label for="case-name">Nombre del caso</label><input id="case-name" data-case-field="name" maxlength="100" placeholder="Ejemplo: factura con total cero">
<div class="field-row"><div><label for="variant-a">Salida A</label><textarea id="variant-a" data-case-field="a" placeholder="Pega texto o JSON." required></textarea></div>
<div><label for="variant-b">Salida B</label><textarea id="variant-b" data-case-field="b" placeholder="Pega texto o JSON." required></textarea></div></div>
<details class="case-rules"><summary>Reglas JSON de este caso</summary>
<label for="case-rules">Añade comprobaciones para esta pareja</label><textarea id="case-rules" data-case-field="rules" placeholder="/total = 0"></textarea></details></fieldset>
</div>
<template id="case-template">
<fieldset class="eval-case"><legend></legend><label>Nombre del caso <input data-case-field="name" maxlength="100"></label>
<div class="field-row"><label>Salida A <textarea data-case-field="a" required></textarea></label>
<label>Salida B <textarea data-case-field="b" required></textarea></label></div>
<details class="case-rules"><summary>Reglas JSON de este caso</summary>
<label>Añade comprobaciones para esta pareja <textarea data-case-field="rules" placeholder="/total = 0"></textarea></label></details>
<button type="button" data-remove-case>Quitar caso</button></fieldset>
</template>
<div class="field-row"><div>{text_field("Texto obligatorio, una condición por línea", "must")}</div>
<div>{text_field("Texto prohibido, una condición por línea", "must-not")}</div></div>
<div class="field-row"><div><label for="keys">Claves JSON obligatorias</label><input id="keys" placeholder="id, estado, total"></div>
<div><label class="check-label"><input id="json" type="checkbox"> Validar JSON</label>
<label class="check-label"><input id="case-sensitive" type="checkbox"> Distinguir mayúsculas y minúsculas</label></div></div>
<label for="json-rules">Reglas JSON por ruta (una por línea)</label>
<textarea id="json-rules" aria-describedby="rules-help" placeholder="{e(rule_example)}"></textarea>
<p class="studio-status" id="rules-help">Usa un puntero JSON. Con <code>:</code> comprueba el tipo (<code>string</code>, <code>number</code>, <code>integer</code>, <code>boolean</code>, <code>object</code>, <code>array</code>, <code>null</code>). Con <code>=</code> compara un valor JSON. Usa <code>$</code> para la raíz.</p>
<div class="studio-actions"><button type="submit" class="primary">Comparar salidas</button><button id="sample" type="button">Rellenar con un ejemplo</button><button id="export" type="button" disabled>Descargar informe .md</button></div>
<p id="eval-status" class="studio-status" role="status"></p></form>
<section id="eval-result" class="studio-panel eval-result" hidden><h2>Resultado por caso y criterio</h2>
<div class="field-row"><div><label for="result-filter">Mostrar criterios</label><select id="result-filter">
<option value="all">Todos</option><option value="failures">Con algún fallo</option><option value="differences">Con resultados distintos</option></select></div>
<p class="studio-status" id="filtered-results" role="status"></p></div>
<div class="table-scroll"><table><thead><tr><th scope="col">Criterio</th><th scope="col">Salida A</th><th scope="col">Salida B</th></tr></thead><tbody id="results"></tbody></table></div>
<p class="studio-status">Estos criterios comprueban reglas literales y estructura. Completa con revisión o pruebas para valorar exactitud.</p></section>'''
    checklist = f'''<div class="check-layout"><section class="studio-panel">
<label for="flow">Flujo de trabajo</label><select id="flow">{options}</select>
<p id="check-description" class="studio-status"></p><h2 id="steps-title">Pasos del flujo</h2>
<p id="check-status" class="studio-status" role="status"></p>
<progress id="progress" aria-label="Progreso del flujo" value="0" max="4"></progress>
<ul id="steps" class="step-list" aria-labelledby="steps-title"></ul>
<div class="studio-actions"><button class="primary" id="export" type="button">Descargar lista .md</button><button id="clear-checks" type="button">Quitar marcas de este flujo</button></div>
</section><aside class="studio-panel"><h2>Sigue con este flujo</h2><div class="studio-actions">
<a class="button" id="link-prompt" href="prompts.html">Generar un prompt →</a><a class="button" id="link-project" href="proyectos.html">Crear proyecto de este flujo →</a><a class="button" id="link-recipe" href="../#catalogo">Abrir la receta →</a></div>
<p class="studio-status">El progreso se guarda por flujo en el navegador.</p></aside></div>'''
    return [prompt, context, evaluator, skills, checklist, proyectos.body(options)]


def write_taller(dist, layout, resources):
    directory = dist / "taller"
    directory.mkdir()
    (dist / "proyectos-ejemplos.js").write_text("export const projectSamples = " + json.dumps(proyectos.SAMPLES, ensure_ascii=False) + ";\n", encoding="utf-8")
    flows = []
    for key, title, slug in FLOWS:
        resource = resources[slug]
        flows.append(dict(id=key, title=title, recipe=slug, description=resource["description"],
                          example=resource["exercise"], check=resource["check"], steps=resource["value"].split(" ~ ")))
        label, hint, sample = FLOW_INPUTS[key]
        flows[-1]["detail"] = dict(label=label, hint=hint, sample=sample)
    presets = []
    for resource in sorted(resources.values(), key=lambda item: item["title"].casefold()):
        if resource["kind"] != "Skills":
            continue
        slug, value = resource["slug"], resource["value"]
        if value.startswith("---\n"):
            metadata, steps = value[4:].split("\n---\n", 1)
            name = re.search(r"^name: (.+)$", metadata, re.MULTILINE).group(1)
            description = re.search(r"^description: (.+)$", metadata, re.MULTILINE).group(1)
            steps = [re.sub(r"^\d+\. ", "", line) for line in steps.splitlines() if line.strip()]
        else:
            name, description, steps = slug, resource["title"], value.split(" ~ ")
        presets.append(dict(id=slug, name=name, title=resource["title"], description=description,
                            trigger=resource["description"], steps=steps, example=resource["exercise"],
                            deliverable=resource["check"]))
    (dist / "presets-skill.js").write_text("export const presets = " + json.dumps(presets, ensure_ascii=False) + ";\n", encoding="utf-8")
    (dist / "flujos.js").write_text("export const flows = " + json.dumps(flows, ensure_ascii=False) + ";\n", encoding="utf-8")
    options = "".join(f'<option value="{flow["id"]}">{e(flow["title"])}</option>' for flow in flows)
    skill_options = "".join(f'<option value="{e(item["id"])}">{e(item["title"])}</option>' for item in presets)
    current = ' aria-current="page"'
    for tool, body in zip(TOOLS, pages(options, skill_options), strict=True):
        key, title, description, _ = tool
        nav = "".join(f'<a href="{tab}.html"{current if tab == key else ""}>{name}</a>' for tab, name, _, _ in TOOLS)
        html = f'''<main id="principal" class="wrap studio" data-tool="{key}">
<nav class="tool-switch" aria-label="Herramientas del taller">{nav}</nav>
<section class="studio-heading"><h1>{title}</h1><p>{description}</p></section>{body}
<noscript><p>Activa JavaScript para usar esta herramienta en el navegador.</p></noscript></main>'''
        path = f"taller/{key}.html"
        (dist / path).write_text(layout(title + " · Biblioteca IA", description, html, "../",
            '<script type="module" src="../taller.js"></script>', path=path, page_type="WebApplication"), encoding="utf-8")
