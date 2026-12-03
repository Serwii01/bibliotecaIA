"""Configuración pública y metadatos para el generador estático."""
from html import escape
from urllib.parse import urlsplit
import json
import os
import re
import xml.etree.ElementTree as ET


def env(name):
    return os.environ.get(name, "").strip()


def enabled(name):
    value = env(name)
    if value not in {"", "0", "1"}:
        raise ValueError(f"{name} debe ser 0 o 1")
    return value == "1"


PREVIEW = env("VERCEL_ENV") in {"development", "preview"} or enabled("SITE_PREVIEW")
SITE_URL = "" if PREVIEW else env("PUBLIC_SITE_URL").rstrip("/")
SEARCH_INDEXING = env("PUBLIC_SEARCH_INDEXING") != "0"
CONTACT = env("PUBLIC_CONTACT_EMAIL")
OPERATOR = env("PUBLIC_OPERATOR_NAME")
PUBLISHER = "" if PREVIEW else env("PUBLIC_ADSENSE_PUBLISHER")
SLOT = "" if PREVIEW else env("PUBLIC_ADSENSE_SLOT")
ADS = not PREVIEW and enabled("PUBLIC_ADSENSE_ENABLED")
PAYMENTS = not PREVIEW and enabled("PUBLIC_MEMBERSHIP_ENABLED")

if SITE_URL:
    site = urlsplit(SITE_URL)
    if site.scheme != "https" or not site.hostname or site.netloc != site.hostname or site.path or site.query or site.fragment:
        raise ValueError("PUBLIC_SITE_URL debe ser un origen HTTPS sin ruta ni puerto")
if PUBLISHER and not re.fullmatch(r"ca-pub-[0-9]{16}", PUBLISHER):
    raise ValueError("PUBLIC_ADSENSE_PUBLISHER debe tener el formato ca-pub- seguido de 16 dígitos")
if SLOT and not re.fullmatch(r"[0-9]+", SLOT):
    raise ValueError("PUBLIC_ADSENSE_SLOT debe contener solo dígitos")
if CONTACT and not re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+", CONTACT):
    raise ValueError("PUBLIC_CONTACT_EMAIL no es un correo válido")
if ADS and not (SITE_URL and PUBLISHER and SLOT and enabled("PUBLIC_ADSENSE_CONSENT_READY")):
    raise ValueError("Para activar anuncios configura dominio, editor, bloque y confirma el mensaje europeo de Google")
if (ADS or PAYMENTS) and not (SITE_URL and CONTACT and OPERATOR):
    raise ValueError("Para activar anuncios o pagos configura dominio, titular y correo público")
if PUBLISHER and not SITE_URL:
    raise ValueError("Configura PUBLIC_SITE_URL antes de preparar la verificación de AdSense")

urls = []


def json_script(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def head(title, description, path, page_type, index):
    safe = lambda value: escape(value, quote=True)
    lines = []
    index = index and SEARCH_INDEXING
    if not SITE_URL or not index:
        lines.append('<meta name="robots" content="noindex, follow">')
    if not SITE_URL:
        return "\n".join(lines)
    url = f"{SITE_URL}/{path}"
    if index:
        urls.append(url)
    lines.extend([
        f'<link rel="canonical" href="{safe(url)}">',
        '<meta property="og:site_name" content="Biblioteca IA">',
        '<meta property="og:locale" content="es_ES">',
        f'<meta property="og:type" content="{"article" if page_type == "TechArticle" else "website"}">',
        f'<meta property="og:title" content="{safe(title)}">',
        f'<meta property="og:description" content="{safe(description)}">',
        f'<meta property="og:url" content="{safe(url)}">',
        f'<meta property="og:image" content="{safe(SITE_URL)}/portada-social.png">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="Biblioteca IA. Prompts, skills y herramientas en español.">',
        '<meta name="twitter:card" content="summary_large_image">',
    ])
    if PUBLISHER and not path:
        lines.append(f'<meta name="google-adsense-account" content="{PUBLISHER}">')
    if index:
        schema = {"@context": "https://schema.org", "@type": page_type, "name": title,
                  "url": url, "description": description, "inLanguage": "es"}
        if page_type == "TechArticle":
            schema["headline"] = title.removesuffix(" · Biblioteca IA")
            schema["image"] = SITE_URL + "/portada-social.png"
        if not path:
            schema["name"] = "Biblioteca IA"
        if path.startswith(("fichas/", "rutas/")):
            schema = {"@context": "https://schema.org", "@graph": [schema, {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Biblioteca IA", "item": SITE_URL + "/"},
                    {"@type": "ListItem", "position": 2, "name": title.removesuffix(" · Biblioteca IA"), "item": url},
                ],
            }]}
            del schema["@graph"][0]["@context"]
        lines.append(f'<script type="application/ld+json">{json_script(schema)}</script>')
    return "\n".join(lines)


def write_public_files(dist):
    if SITE_URL and SEARCH_INDEXING:
        root = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
        for url in sorted(set(urls)):
            ET.SubElement(ET.SubElement(root, "url"), "loc").text = url
        ET.ElementTree(root).write(dist / "sitemap.xml", encoding="utf-8", xml_declaration=True)
        robots = f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n"
    else:
        robots = "User-agent: *\nDisallow: /\n"
    (dist / "robots.txt").write_text(robots, encoding="utf-8")
    if PUBLISHER:
        (dist / "ads.txt").write_text(f"google.com, {PUBLISHER.removeprefix('ca-')}, DIRECT, f08c47fec0942fa0\n", encoding="utf-8")
    (dist / "_routes.json").write_text(json.dumps({"version": 1, "include": ["/api/membership"], "exclude": []}) + "\n", encoding="utf-8")
    public_config = {"ads": {"publisher": PUBLISHER, "slot": SLOT} if ADS else None, "membership": PAYMENTS}
    (dist / "site-config.js").write_text("window.BIBLIOTECA_CONFIG = " + json_script(public_config) + ";\n", encoding="utf-8")
