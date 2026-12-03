"""Genera las páginas de Biblioteca IA con la biblioteca estándar de Python."""
import json
import re
import shutil
from html import escape
from pathlib import Path
from urllib.parse import quote

import seo
import taller
import aprendizaje

BASE = Path(__file__).resolve().parent
CONTENT = BASE / "contenido"
DIST = BASE / "dist"

TYPES = {
    "Recetas": ("recetas", "Receta", "recipe"),
    "Snippets": ("snippets", "Snippet", "snippet"),
    "Prompts": ("prompts", "Prompt", "prompt"),
    "Skills": ("skills", "Skill", "skill"),
    "Herramientas": ("herramientas", "Herramienta", "tool"),
    "Conceptos": ("conceptos", "Concepto", "concept"),
    "Experimentos": ("labs", "Experimento", "lab"),
}
ROUTES = {
    "Contexto": ("Preparar el contexto", "Selecciona instrucciones, ejemplos e historial. Mide qué información usa el modelo."),
    "RAG": ("Construir un RAG", "Indexa documentos, mide el ranking y comprueba que cada respuesta tenga respaldo."),
    "Evaluación": ("Medir mejoras", "Diseña casos reservados, compara variantes y detecta regresiones."),
    "Agentes y MCP": ("Conectar herramientas", "Diseña contratos, comprueba llamadas y depura flujos con trazas."),
    "Fundamentos": ("Entender los modelos", "Aprende qué son los tokens, cómo se genera texto y dónde entra la memoria."),
    "Inferencia": ("Optimizar la inferencia", "Compara coste, latencia, memoria y calidad con la misma tarea."),
}
STUDY_PATHS = {
    "Contexto": ("ventana-efectiva", "lab-evidencia-en-el-medio", "recortar-contexto-coste", "auditar-contexto"),
    "RAG": ("arquitectura-rag", "lab-diagnostico-rag", "busqueda-hibrida", "evaluar-recuperador", "qdrant"),
    "Evaluación": ("evals-y-regresiones", "lab-prompts-facturas", "montar-golden-set", "promptfoo"),
    "Agentes y MCP": ("function-calling", "mcp-por-capas", "lab-herramienta-simulada", "disenar-tool-call", "mcp-inspector"),
    "Fundamentos": ("prediccion-de-tokens", "tokenizacion", "parametros-y-contexto", "muestreo-y-repeticion"),
    "Inferencia": ("latencia-y-cuantizacion", "lab-coste-por-acierto", "evaluar-cuantizacion", "vllm"),
}
# Las rutas originales conservan sus URL.
DEV_ROUTES = {
    "Primeros pasos": ("Tu primer cambio comprobable", "Del objetivo claro a la primera prueba que puedes repetir.",
                       ("inicio-proyecto-pequeno", "inicio-contexto-minimo", "inicio-pedir-plan", "inicio-prueba-manual")),
    "Proyecto y Git": ("De idea a primer PR", "Empieza, entiende un repo y entrega cambios fáciles de revisar.",
                       ("primer-vertical", "mapa-de-repo", "contrato-de-tarea", "revisar-diff")),
    "Frontend": ("Diseñar interfaces usables", "Construye estados, filtros y recorridos de teclado.",
                 ("carga-vacio-error", "formulario-tres-estados", "estado-y-url", "auditoria-teclado")),
    "API y datos": ("Servir y migrar datos", "Diseña contratos, transacciones y cambios compatibles.",
                    ("contrato-error", "paginacion-estable", "transaccion-doble", "migracion-compatibilidad")),
    "Depuración": ("Localizar un fallo", "Prepara una reproducción, sigue la traza y verifica la causa.",
                   ("repro-minima", "traza-http", "cero-null-undefined", "buscar-regresion")),
    "Pruebas": ("Cerrar una regresión", "Crea pruebas que fallen por la causa correcta.",
                ("niveles-de-prueba", "regresion-antes-despues", "e2e-semantico", "flaky-en-ci")),
    "Despliegue": ("Preparar una release", "Verifica arranque, datos y plan de vuelta.",
                   ("privacidad-de-env", "pipeline-pr", "preview-con-smoke", "rollback-con-datos")),
}
for topic in [key for key in DEV_ROUTES if key != "Primeros pasos"] + ["Primeros pasos"]:
    name, description, steps = DEV_ROUTES[topic]
    ROUTES[topic] = (name, description)
    STUDY_PATHS[topic] = steps

LEGACY = [
    ("simulacro-de-examen", "eval", "Usa una hoja de respuestas preparada de antemano. Comprueba que la ronda nueva practica el error observado y que el asistente espera una respuesta antes de corregir."),
    ("revision-de-cambios", "skill", "Prueba el mismo cambio con una entrada normal y una vacía. La revisión debe citar el comportamiento concreto y la condición que lo desencadena."),
    ("notebooklm", "notebooklm", "Comprueba que cada cita lleva a un pasaje con el mismo alcance. Pregunta por una característica ausente para detectar respuestas sin respaldo."),
    ("depurar-error", "eval", "Repite la entrada original y un caso cercano. Comprueba que el cambio corrige el primero y preserva el segundo."),
    ("edicion-de-textos", "skill", "Compara destinatario, tono, plazo y petición con el original. Verifica que las cifras y hechos siguen intactos."),
    ("chatgpt", "chatgpt", "Marca cada diferencia como respaldada o no respaldada por el texto original y pide reformular las que no puedas comprobar."),
    ("apuntes-a-informe", "eval", "Revisa que las cifras ausentes queden pendientes y que cada conclusión remita a una nota concreta."),
    ("verificacion-de-afirmaciones", "skill", "Abre cada fuente. Comprueba fecha, contexto y correspondencia con la afirmación antes de darla por respaldada."),
    ("github-copilot", "copilot", "Pide que prediga el resultado para un valor vacío. Ejecuta una prueba o lee el controlador de ese caso para confirmar la explicación."),
]


def rows(file, expected_columns):
    for number, line in enumerate((CONTENT / file).read_text().splitlines(), 1):
        if not line.strip():
            continue
        fields = [value.strip() for value in line.split("|")]
        if len(fields) != expected_columns or not all(fields):
            raise ValueError(f"{file}:{number}: se esperaban {expected_columns} campos no vacíos")
        yield fields


def e(value):
    return escape(value, quote=True)


def list_html(items, ordered=False):
    tag = "ol" if ordered else "ul"
    return f"<{tag}>" + "".join(f"<li>{e(item)}</li>" for item in items) + f"</{tag}>"


def skill_template(slug, description, steps):
    name = re.sub(r"[^a-z0-9-]", "", slug)
    quoted_description = json.dumps(description, ensure_ascii=False)
    instructions = "\n".join(f"{index}. {step}" for index, step in enumerate(steps, 1))
    return f"---\nname: {name}\ndescription: {quoted_description}\n---\n\n## Procedimiento\n\n{instructions}\n"


def layout(title, description, body, prefix="", script="", *, path="", page_type="WebPage", index=True, ads=False):
    metadata = seo.head(title, description, path, page_type, index)
    if path == "sin-anuncios.html" or (ads and seo.ADS):
        script += f'<script src="{prefix}site-config.js" defer></script><script src="{prefix}monetizacion.js" defer></script>'
    return f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="{e(description)}">
<title>{e(title)}</title>
{metadata}
<link rel="icon" type="image/png" href="{prefix}icono.png">
<link rel="stylesheet" href="{prefix}style.css">
<link rel="stylesheet" href="{prefix}taller.css">
{script}
</head>
<body>
<a class="skip" href="#principal">Saltar al contenido</a>
<header><div class="bar wrap">
<a class="brand" href="{prefix}./"><b aria-hidden="true">✳</b> Biblioteca<span>IA</span></a>
<nav aria-label="Secciones">
<a href="{prefix}./#taller">Taller</a>
<a href="{prefix}taller/proyectos.html">Proyectos</a>
<a href="{prefix}empezar.html">Aprende</a>
<a href="{prefix}./#rutas">Rutas</a>
<a href="{prefix}./#catalogo">Catálogo</a>
</nav>
<a class="saved-link" href="{prefix}./?guardados=1#catalogo">☆ Guardados</a>
</div></header>
{body}
<footer class="wrap">
<strong>Biblioteca IA</strong>
<a href="{prefix}./#criterio">Criterio editorial</a>
<a href="{prefix}privacidad.html">Privacidad</a>
<a href="{prefix}sin-anuncios.html">Sin anuncios</a>
</footer>
</body>
</html>
"""


sources = {key: (label, url) for key, label, url in rows("fuentes.txt", 3)}
originals = json.loads((CONTENT / "originales.json").read_text())
resources = []
for (kind, topic, title, description, value, exercise), (slug, source, check) in zip(originals, LEGACY, strict=True):
    resources.append(dict(kind=kind, topic=topic, slug=slug, title=title, description=description,
                          value=value if kind != "Herramientas" else "Empieza con el ejemplo y contrasta el resultado antes de usarlo en una tarea real.",
                          exercise=exercise, check=check, sources=[source]))

for kind, (file, _, _) in TYPES.items():
    for topic, slug, title, description, value, exercise, check, refs in rows(file + ".txt", 8):
        resources.append(dict(kind=kind, topic=topic, slug=slug, title=title, description=description,
                              value=value, exercise=exercise, check=check, sources=refs.split(",")))

by_slug = {resource["slug"]: resource for resource in resources}
assert len(by_slug) == len(resources), "Los IDs del catálogo deben ser únicos"
for resource in resources:
    assert re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", resource["slug"])
    assert all(ref in sources for ref in resource["sources"]), resource["slug"]

topics = sorted({r["topic"] for r in resources}, key=str.casefold)
def href(resource):
    return "fichas/" + resource["slug"] + ".html"


def write_paths():
    directory = DIST / "rutas"
    directory.mkdir()
    for index, (topic, (title, description)) in enumerate(ROUTES.items(), 1):
        steps = "".join(
            f'<li><a href="../{href(resource)}">{e(resource["title"])}</a><p>{e(resource["description"].split(". ", 1)[0].rstrip("."))}.</p></li>'
            for resource in (by_slug[slug] for slug in STUDY_PATHS[topic])
        )
        body = f"""<main id="principal" class="wrap detail">
<p class="breadcrumbs"><a href="../#rutas">Rutas de aprendizaje</a></p>
<div class="detail-header"><span class="tag">{e(topic)}</span><h1>{e(title)}</h1><p>{e(description)}</p></div>
<section><h2>Recorrido recomendado</h2><ol class="study-list">{steps}</ol>
<a class="button" href="../?tema={topic_urls[topic]}#catalogo">Ver todo sobre {e(topic)} →</a></section>
</main>"""
        (directory / f"{index}.html").write_text(layout(title + " · Biblioteca IA", description, body, "../", path=f"rutas/{index}.html", page_type="CollectionPage"))


def card(resource):
    kind, topic, title, description, slug = (resource[k] for k in ("kind", "topic", "title", "description", "slug"))
    _, label, key = TYPES[kind]
    preview = description.split(". ", 1)[0].rstrip(".") + "."
    search_terms = " ".join(resource[field] for field in ("description", "value", "exercise", "check"))
    return f"""<article class="card" data-id="{slug}" data-kind="{e(kind)}" data-topic="{e(topic)}" data-search="{e(search_terms)}">
<div class="card-top"><span class="tag" data-key="{key}">{label}</span><button class="favorite" type="button" aria-pressed="false" aria-label="Guardar {e(title)}">☆</button></div>
<h3><a href="{href(resource)}">{e(title)}</a></h3>
<p>{e(preview)}</p>
<div class="actions"><small>{e(topic)}</small><a href="{href(resource)}" tabindex="-1" aria-hidden="true">Ver ficha →</a></div>
</article>"""


def detail(resource):
    kind, topic, title, description, slug = (resource[k] for k in ("kind", "topic", "title", "description", "slug"))
    value = resource["value"]
    _, label, key = TYPES[kind]
    sections = []
    if kind in ("Prompts", "Skills", "Snippets"):
        if kind == "Skills":
            parts = value.split(" ~ ")
            template = value if value.startswith("---\n") else skill_template(slug, description, parts)
            name = re.search(r"^name: ([a-z0-9-]+)$", template, re.MULTILINE).group(1)
            path = DIST / "skills" / name
            path.mkdir(parents=True, exist_ok=True)
            (path / "SKILL.md").write_text(template)
            download = f'<a class="button" href="../skills/{name}/SKILL.md" download="SKILL.md">Descargar SKILL.md</a>'
        elif kind == "Snippets":
            if not re.fullmatch(r"[a-z0-9.-]+\.(mjs|sql)", value):
                raise ValueError(f"Nombre de snippet no válido: {value}")
            template = (CONTENT / "snippets" / value).read_text(encoding="utf-8")
            (DIST / "snippets").mkdir(exist_ok=True)
            (DIST / "snippets" / value).write_text(template, encoding="utf-8")
            download = f'<a class="button" href="../snippets/{value}" download>Descargar {value}</a>'
        else:
            template, download = value, ""
        heading = {"Prompts": "Plantilla de prompt", "Skills": "Procedimiento reutilizable", "Snippets": "Código para reutilizar"}[kind]
        sections.append(f"""<section><h2>{heading}</h2>
<div class="template"><pre id="template">{e(template)}</pre>
<div class="template-actions"><button id="copy" type="button">{'Copiar código' if kind == 'Snippets' else 'Copiar plantilla'}</button>{download}{'<a class="button" href="../taller/skills.html?plantilla=' + slug + '">Adaptar en el generador</a>' if kind == "Skills" else ''}<span id="copy-status" role="status"></span></div></div>
</section>""")
        if kind == "Skills":
            sections.append(f"<section><h2>Cómo usarla</h2><p>Guarda el archivo dentro de una carpeta llamada <code>{name}</code> e instálala según las instrucciones de tu asistente compatible con Agent Skills. También puedes copiar el procedimiento a un chat para probarlo.</p></section>")
    elif kind in ("Experimentos", "Recetas"):
        sections.append("<section><h2>Procedimiento</h2>" + list_html(value.split(" ~ "), ordered=True) + "</section>")
    else:
        heading = "Cuándo y cómo aplicarlo" if kind == "Conceptos" else "Cómo usarla"
        sections.append(f"<section><h2>{heading}</h2><p>{e(value)}</p></section>")

    refs = []
    for ref in resource["sources"]:
        label_source, url = sources[ref]
        refs.append(f'<li><a href="{e(url)}" target="_blank" rel="noopener noreferrer">{e(label_source)} →</a></li>')
    same_topic = [item for item in resources if item["topic"] == topic and item["slug"] != slug]
    related = []
    for matching_kind in TYPES:
        if matching_kind == kind:
            continue
        matches = [item for item in same_topic if item["kind"] == matching_kind]
        related.extend(matches[:1])
    if slug == "lab-prompts-facturas":
        related.insert(0, by_slug["extraccion-json"])
    if slug == "lab-skill-activacion":
        related.insert(0, by_slug["edicion-de-textos"])
    link_rows = "".join(f'<li><a href="../{href(item)}">{e(item["title"])}</a></li>' for item in related[:4])
    details = "".join(sections)
    if kind == "Recetas":
        flow_by_topic = {"Proyecto y Git": "repo", "Frontend": "frontend", "API y datos": "api",
                         "Depuración": "debug", "Pruebas": "tests", "Despliegue": "release"}
        flow = next((key for key, _, recipe in taller.FLOWS if recipe == slug), flow_by_topic.get(topic, "arrancar"))
        details += f'<p class="recipe-cta"><a class="button" href="../taller/prompts.html?flujo={flow}">Adaptar en el constructor →</a></p>'
    exercise_heading = "Datos y resultado esperado" if kind == "Experimentos" else "Pruébalo con este ejemplo"
    return f"""<main id="principal" class="wrap detail">
<p class="breadcrumbs"><a href="../#catalogo">Catálogo</a><span aria-hidden="true"> / </span><a href="../?tema={topic_urls[topic]}#catalogo">{e(topic)}</a></p>
<article>
<div class="detail-header">
<span class="tag" data-key="{key}">{label}</span>
<h1>{e(title)}</h1>
<p>{e(description)}</p>
<button class="favorite" data-favorite="{slug}" type="button" aria-pressed="false" aria-label="Guardar {e(title)}">☆</button>
</div>
{details}
<section><h2>{exercise_heading}</h2><p>{e(resource["exercise"])}</p></section>
<section class="check"><h2>Qué comprobar</h2><p>{e(resource["check"])}</p></section>
<section><h2>{'Documentación oficial y fuentes' if kind == 'Herramientas' else 'Fuentes y lecturas'}</h2><ul>{''.join(refs)}</ul></section>
{f'<section><h2>Recursos relacionados</h2><ul>{link_rows}</ul></section>' if related else ''}
{'<div id="ad-slot" aria-label="Publicidad" hidden></div>' if seo.ADS else ''}
</article>
</main>"""



topic_urls = {topic: quote(topic) for topic in topics}

if DIST.exists():
    shutil.rmtree(DIST)
(DIST / "fichas").mkdir(parents=True)
for asset in (BASE / "assets").iterdir():
    shutil.copyfile(asset, DIST / asset.name)

for resource in resources:
    page = detail(resource)
    description = resource["description"].split(". ", 1)[0]
    script = '<script src="../legacy.js" defer></script><script src="../common.js" defer></script><script src="../detail.js" defer></script>'
    (DIST / href(resource)).write_text(layout(resource["title"] + " · Biblioteca IA", description, page, "../", script,
        path=href(resource), page_type="TechArticle" if resource["kind"] in ("Conceptos", "Experimentos", "Recetas") else "WebPage", ads=True))

write_paths()
taller.write_taller(DIST, layout, by_slug)
aprendizaje.write_pages(DIST, layout)

(DIST / "legacy.js").write_text("const legacyResourceIds = " + json.dumps([r["slug"] for r in resources[:len(LEGACY)]]) + ";\n")
ordered = sorted(resources, key=lambda r: (r["kind"] != "Recetas", r["topic"] not in DEV_ROUTES, r["title"].casefold()))
kind_tabs = "".join(f'<button type="button" data-type="{kind}">{kind}</button>' for kind in ["Todos", *TYPES])
theme_options = "".join(f'<option value="{e(topic)}">{e(topic)}</option>' for topic in topics)
route_cards = [
    f'<a class="route-card" href="rutas/{index}.html"><span>{e(topic)}</span><strong>{e(title)} →</strong><span>{e(text)}</span></a>'
    for index, (topic, (title, text)) in enumerate(ROUTES.items(), 1)
]
quick_topics = "".join(f'<a href="?tema={topic_urls[topic]}#catalogo">{e(topic)}</a>' for topic in DEV_ROUTES)
body = f"""<main id="principal" class="wrap">
<section class="hero dev-hero">
<div class="hero-text"><h1>De la idea al <em>cambio probado.</em></h1>
<p>Aprende a trabajar con IA, prepara el contexto de tu repo y verifica lo que entregas. En un taller en español que funciona desde el navegador.</p>
<div class="hero-actions"><a class="button primary" href="empezar.html">Empezar desde cero →</a><a class="button" href="taller/proyectos.html">Abrir mis proyectos</a></div></div>
<aside class="start-panel" aria-label="Elige tu recorrido"><h2>¿Qué quieres hacer hoy?</h2>
<a href="empezar.html"><span><strong>Aprender con un ejercicio</strong><small>Del primer objetivo a la primera prueba.</small></span><i aria-hidden="true">→</i></a>
<a href="desarrollo.html"><span><strong>Avanzar en un repo</strong><small>Regresiones, revisiones y despliegues.</small></span><i aria-hidden="true">→</i></a>
<a href="taller/evaluar.html"><span><strong>Comparar versiones</strong><small>Pruebas reproducibles para dos salidas.</small></span><i aria-hidden="true">→</i></a>
</aside></section>
<section id="taller" aria-labelledby="taller-title"><div class="heading"><h2 id="taller-title">Herramientas del taller</h2><span>{len(resources)} fichas en el catálogo</span></div>
<div class="tools-grid">{taller.home_tools()}</div></section>
<section id="rutas" aria-labelledby="rutas-title">
<div class="heading"><h2 id="rutas-title">Rutas de desarrollo</h2><span>{len(taller.FLOWS)} flujos en el taller</span></div>
<div class="routes">{''.join(route_cards[6:])}</div>
<details class="more-routes"><summary>Rutas de fundamentos e ingeniería de IA</summary><div class="routes">{''.join(route_cards[:6])}</div></details></section>
<section id="catalogo" aria-labelledby="catalog-title">
<div class="heading"><h2 id="catalog-title">Explora el catálogo</h2><span id="count" aria-live="polite">{len(resources)} recursos</span></div>
<div class="quick-topics" aria-label="Ir a un tema de desarrollo">{quick_topics}</div>
<div class="controls">
<label class="search"><span aria-hidden="true">⌕</span><input id="search" type="search" placeholder="Buscar por tarea, stack o técnica…" aria-label="Buscar recursos"><kbd aria-hidden="true">/</kbd></label>
<label class="topic-filter"><span>Tema</span><select id="topic"><option value="">Todos los temas</option>{theme_options}</select></label>
</div>
<div class="filter-row"><div class="tabs" aria-label="Filtrar por tipo">{kind_tabs}</div><button id="clear" type="button" hidden>Limpiar filtros</button></div>
<div id="grid" class="grid">{''.join(card(r) for r in ordered)}</div>
<p id="empty" hidden>No hay recursos con estos filtros. Prueba otra búsqueda o limpia los filtros.</p>
<div class="pagination"><button id="more" type="button" hidden>Mostrar más recursos</button></div>
</section>
<section id="criterio" class="editorial">
<h2>Criterio editorial</h2>
<p>Las fichas enlazan a documentación oficial o estudios. Las plantillas y los experimentos usan ejemplos propios, con datos de prueba y criterios que puedes repetir en tu modelo. Compara resultados con la misma entrada antes de extrapolar una mejora a otra tarea.</p>
</section>
</main>"""
script = '<script src="legacy.js" defer></script><script src="common.js" defer></script><script src="catalogo.js" defer></script>'
(DIST / "index.html").write_text(layout("Biblioteca IA · Taller para programar con IA",
    "Taller en español para programar con IA. Prepara prompts, reúne contexto, compara salidas y aplica recetas verificables.", body, script=script, page_type="WebSite"))
def standalone(path, title, description, body):
    (DIST / path).write_text(layout(title + " · Biblioteca IA", description,
        f'<main id="principal" class="wrap detail standalone">{body}</main>',
        path=path, index=False), encoding="utf-8")


contact = f'<a href="mailto:{e(seo.CONTACT)}">{e(seo.CONTACT)}</a>' if seo.CONTACT else ""
owner = f"<p>Titular de Biblioteca IA: {e(seo.OPERATOR)}. Contacto: {contact}.</p>" if contact and seo.OPERATOR else ""
ads_privacy = """<h2>Publicidad y preferencias</h2>
<p>En las fichas con publicidad, Google AdSense utiliza las preferencias gestionadas por el mensaje de privacidad de Google. Si está disponible en tu región, puedes volver a abrir el mensaje desde el control de privacidad de Google que acompaña a los anuncios. Más información en la <a href="https://policies.google.com/technologies/partner-sites?hl=es">política de Google para sitios asociados</a>.</p>""" if seo.ADS else ""
billing_privacy = """<h2>Cuenta y pagos</h2>
<p>Usamos tu correo y un código de acceso para recuperar tu cuenta. Supabase gestiona la autenticación y guarda la relación de tu cuenta con un identificador de cliente. Stripe procesa el pago y devuelve su estado para habilitar la experiencia sin anuncios. Introduces los datos de la tarjeta en Stripe. Las cookies de sesión mantienen tu cuenta activa y se eliminan al cerrar sesión. Consulta la información de privacidad de <a href="https://supabase.com/privacy">Supabase</a> y <a href="https://stripe.com/es/privacy">Stripe</a>.</p>""" if seo.PAYMENTS else ""
standalone("privacidad.html", "Privacidad", "Uso de datos en el catálogo de Biblioteca IA.", f"""
<h1>Privacidad</h1>{owner}
<p>Los favoritos, proyectos guardados y el progreso de las rutas y listas se guardan en este navegador. Las exportaciones de proyecto se descargan como archivos y pueden incluir las notas y el contexto que hayas escrito. El constructor guarda un borrador solo al pulsar Guardar borrador. El taller procesa archivos y salidas A/B en el navegador. Puedes borrar el borrador desde el constructor y los datos del sitio desde los ajustes del navegador. Los enlaces externos tienen sus propias políticas de privacidad.</p>
{ads_privacy}{billing_privacy}
""")
purchase_contact = f'<p>Para preguntas sobre tu compra o solicitudes de reembolso, escribe a {contact} e indica el correo de tu cuenta.</p>' if contact else ""
standalone("sin-anuncios.html", "Biblioteca IA sin anuncios", "Activa Biblioteca IA sin anuncios con un único pago y recupéralo al identificarte con tu correo.", f"""
<div class="detail-header"><h1>Biblioteca IA sin anuncios</h1>
<p>Un único pago para dejar de ver los anuncios de Biblioteca IA en tu cuenta.</p></div>
<section aria-labelledby="account-title">
<h2 id="account-title">Tu cuenta</h2>
<p id="account-status" role="status">{"Comprobando tu cuenta…" if seo.PAYMENTS else "El pago se habilitará cuando se configure el lanzamiento."}</p>
<form id="email-form" class="account-form" hidden>
<label for="account-email">Correo electrónico</label>
<input type="email" id="account-email" name="email" autocomplete="email" required maxlength="254">
<button type="submit">Enviar código</button>
</form>
<form id="otp-form" class="account-form" hidden>
<label for="account-code">Código recibido por correo</label>
<input type="text" id="account-code" name="code" autocomplete="one-time-code" inputmode="numeric" required pattern="[0-9]{{6,10}}" maxlength="10">
<button type="submit">Acceder</button><button id="change-email" type="button">Cambiar correo o reenviar</button>
</form>
<div class="account-actions">
<button id="purchase" class="primary" type="button" hidden>Ver precio y continuar a Stripe</button>
<button id="logout" type="button" hidden>Cerrar sesión</button>
<button id="refresh-payment" type="button" hidden>Actualizar estado</button>
</div>
</section>
<section aria-labelledby="purchase-title">
<h2 id="purchase-title">Cómo funciona el pago</h2>
<p>Stripe muestra el importe final antes de confirmar. El pago no se renueva. En otros navegadores o dispositivos, inicia sesión con el mismo correo para recuperar el acceso. Si el pago se reembolsa o se disputa, el acceso sin anuncios asociado a ese pago se desactiva.</p>
{purchase_contact}<p><a href="privacidad.html">Privacidad de la cuenta y los pagos</a></p>
</section>
""")
seo.write_public_files(DIST)
print(f"Generadas {len(resources)} fichas, {len(topics)} temas y {len(sources)} referencias.")
