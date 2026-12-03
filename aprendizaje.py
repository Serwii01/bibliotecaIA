"""Recorridos guiados y puntos de entrada al taller."""
from html import escape as e

# Cada caso incluye una prueba breve y el recurso con el que practicar el paso.
LESSONS = [
    dict(id="objetivo", title="Escribe un objetivo que puedas comprobar",
         text="Un asistente puede ayudarte a planificar, generar o revisar. Empieza describiendo quién hará qué y qué resultado podrás observar.",
         task="Escribe una frase para una lista de tareas. Incluye la acción principal y qué debe pasar al recargar la página.",
         question="¿Qué objetivo da mejor información para empezar?",
         options=["Haz una app moderna con muchas funciones.", "Crea una lista donde pueda escribir una tarea y verla al recargar.", "Usa la tecnología más avanzada que conozcas."],
         answer=1, feedback="La acción es crear una tarea y el resultado se puede verificar recargando.",
         href="fichas/contrato-de-tarea.html", link="Ver una receta de aceptación"),
    dict(id="contexto", title="Selecciona el contexto que necesita la IA",
         text="El contexto es lo que entregas para que el asistente entienda tu caso. Puede incluir notas, un archivo y la salida observada de un comando.",
         task="Para una validación de formulario, identifica el HTML con el formulario y el JavaScript que gestiona el envío. Añade la entrada que causa el fallo.",
         question="¿Qué material compartirías primero?",
         options=["La carpeta de dependencias completa.", "Solo el nombre del editor.", "El formulario, el controlador y un caso que falla."],
         answer=2, feedback="La entrada y los archivos relevantes dejan seguir el flujo. Añade otro archivo solo si hace falta.",
         href="taller/contexto.html", link="Abrir el paquete de contexto"),
    dict(id="encargo", title="Pide un plan antes de editar",
         text="Un prompt es el encargo para el asistente. Para tu primer cambio, pide un plan breve y mira si puedes explicar cada paso antes de aceptarlo.",
         task="Abre el constructor, elige Empezar una app y Planificar. Carga el ejemplo y cambia su objetivo a tu idea. Completa un criterio que puedas comprobar tú.",
         question="¿Qué salida encaja con Planificar?",
         options=["Pasos, decisiones y pruebas propuestas.", "Un aviso de despliegue completado.", "Una lista de comandos ya ejecutados sin evidencia."],
         answer=0, feedback="Un plan muestra lo que hay que decidir y verificar antes de aplicar cambios.",
         href="taller/prompts.html?flujo=arrancar", link="Practicar con el constructor"),
    dict(id="prueba", title="Comprueba un resultado válido y un límite",
         text="Una respuesta convincente puede esconder un fallo. Ejecuta el recorrido habitual y añade una entrada que debería rechazarse o conservar el comportamiento previo.",
         task="Prueba un título válido y otro compuesto solo de espacios. Comprueba qué sucede al recargar. Apunta lo que realmente observaste.",
         question="¿Qué prueba detecta mejor una lista que pierde datos?",
         options=["Ver que aparece el botón Guardar.", "Crear una tarea, recargar y verificar que sigue allí.", "Confirmar que el texto del asistente dice que se guarda."],
         answer=1, feedback="Recargar ejercita la persistencia. El botón y una explicación solo muestran la intención.",
         href="fichas/regresion-antes-despues.html", link="Aprender a comprobar un cambio"),
    dict(id="comparar", title="Compara dos salidas con la misma regla",
         text="El comparador puede comprobar texto o JSON. Para evaluar dos respuestas, define qué debe aparecer y aplica el mismo criterio a ambas.",
         task="Carga el ejemplo del comparador. Mira la fila que exige un total de tipo number y localiza qué salida devuelve texto o null.",
         question="¿Qué comprueba una regla de tipo number?",
         options=["Que el resultado numérico es correcto en todos los documentos.", "Que la respuesta tiene buena redacción.", "Que el valor es un número JSON y no un texto con dígitos."],
         answer=2, feedback="El tipo te dice qué forma tiene el valor. Comprueba su exactitud contra la fuente o un caso esperado.",
         href="taller/evaluar.html", link="Abrir el comparador A/B"),
    dict(id="entrega", title="Guarda evidencia que puedas retomar",
         text="Cierra el flujo con objetivo, casos comprobados y lo que queda pendiente. Conservar evidencia te ahorra repetir el diagnóstico cuando vuelvas al proyecto.",
         task="Abre el proyecto de ejemplo. Añade a un paso una entrada, un resultado real y el comando o la acción con la que lo verificaste. Descarga el resumen.",
         question="¿Qué dejarías escrito para poder retomar mañana?",
         options=["La entrada probada, el resultado y la parte pendiente.", "Solo que el cambio estuvo bien.", "Una suposición acerca de todos los casos que no llegaste a probar."],
         answer=0, feedback="La evidencia permite repetir el paso. Lo pendiente debe quedar visible para la siguiente sesión.",
         href="taller/proyectos.html?ejemplo=primera-app", link="Abrir Mi primera app de tareas"),
]

ADVANCED = [
    ("Diagnostica una regresión", "Reproduce antes de tocar nada y guarda un caso vecino que deba seguir funcionando.",
     "taller/proyectos.html?ejemplo=regresion-api", "Abrir proyecto de ejemplo"),
    ("Evalúa dos implementaciones", "Crea una batería con casos normales, ausencias y valores límite. Exporta el JSON para repetirla.",
     "taller/evaluar.html", "Abrir comparador A/B"),
    ("Mueve un contrato en producción", "Separa versiones, datos históricos y próxima migración. Define una vuelta atrás que puedas ensayar.",
     "fichas/migracion-compatibilidad.html", "Ver receta de migración"),
    ("Prepara un cambio para revisión", "Delimita el diff, adjunta evidencia y señala qué no cubren las comprobaciones ejecutadas.",
     "taller/prompts.html?flujo=review", "Preparar revisión"),
    ("Haz reproducible el despliegue", "Comprueba build, ruta profunda, configuración y diagnóstico antes de promover.",
     "taller/checklists.html?flujo=release", "Abrir lista de despliegue"),
    ("Reutiliza un procedimiento", "Convierte los pasos que ya funcionan en una skill con criterios de activación, ejemplo y resultado.",
     "taller/skills.html", "Generar SKILL.md"),
]


def _lesson(lesson, index):
    key = lesson["id"]
    choices = "".join(f'<label class="choice"><input type="radio" name="answer" value="{count}" required><span>{e(label)}</span></label>'
                      for count, label in enumerate(lesson["options"]))
    return f'''<section class="lesson" id="{key}" aria-labelledby="title-{key}">
<h2 id="title-{key}"><span class="lesson-index">{index + 1}.</span> {e(lesson["title"])}</h2>
<p>{e(lesson["text"])}</p><p><strong>Práctica.</strong> {e(lesson["task"])}</p>
<a class="button" href="{e(lesson["href"])}">{e(lesson["link"])} →</a>
<form data-lesson="{key}" data-answer="{lesson["answer"]}" data-feedback="{e(lesson["feedback"])}" class="lesson-check">
<fieldset><legend>{e(lesson["question"])}</legend>{choices}</fieldset>
<div class="studio-actions"><button type="submit">Comprobar respuesta</button></div><p role="status" class="studio-status"></p></form>
<noscript><p>{e(lesson["feedback"])}</p></noscript>
</section>'''


def write_pages(dist, layout):
    links = "".join(f'<li><a href="#{item["id"]}">{e(item["title"])}</a></li>' for item in LESSONS)
    lessons = "".join(_lesson(lesson, index) for index, lesson in enumerate(LESSONS))
    beginner = f'''<main class="wrap studio" id="principal">
<section class="studio-heading"><h1>Empieza a desarrollar con IA</h1>
<p>Haz seis ejercicios cortos y termina con un proyecto, un prompt y pruebas que puedas repetir.</p></section>
<div class="learn-layout">
<aside class="studio-panel learn-sidebar"><h2>Tu recorrido</h2>
<p id="learn-status" class="studio-status" role="status">0 de {len(LESSONS)} comprobaciones completadas.</p>
<progress id="learn-meter" value="0" max="{len(LESSONS)}" aria-label="Progreso de la ruta"></progress>
<ol>{links}</ol><a class="button primary" href="#objetivo" id="next-lesson">Continuar</a>
</aside><div>{lessons}<a class="button primary" href="taller/proyectos.html?ejemplo=primera-app">Empezar mi proyecto →</a></div>
</div></main>'''
    cards = "".join(f'<article class="studio-panel playbook"><h2>{e(title)}</h2><p>{e(description)}</p>'
                    f'<a class="button" href="{e(href)}">{e(link)} →</a></article>'
                    for title, description, href, link in ADVANCED)
    experienced = f'''<main class="wrap studio" id="principal">
<section class="studio-heading"><h1>De un cambio a una entrega verificable</h1>
<p>Prepara el encargo, protege el contrato, registra pruebas y deja el siguiente paso listo.</p>
<div class="studio-actions"><a class="button primary" href="taller/proyectos.html">Abrir mis proyectos →</a><a class="button" href="./#catalogo">Buscar recetas</a></div>
</section><div class="routes advanced-grid">{cards}</div></main>'''
    files = [
        ("empezar.html", "Primeros pasos con IA", "Ruta guiada con seis ejercicios para tu primer proyecto con IA.", beginner, '<script src="aprendizaje.js" defer></script>'),
        ("desarrollo.html", "Prácticas para desarrolladores", "Flujos de revisión, regresiones, migración, evaluación y despliegue.", experienced, ""),
    ]
    for path, title, description, body, script in files:
        (dist / path).write_text(layout(title + " · Biblioteca IA", description, body, script=script,
            path=path, page_type="CollectionPage"), encoding="utf-8")
