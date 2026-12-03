# Biblioteca IA

Taller local y catálogo estático de 201 fichas. Incluye una ruta guiada, prácticas avanzadas y un espacio para proyectos. La compilación usa Python 3.11 o superior y su biblioteca estándar. Las funciones de cuenta y pago usan APIs web estándar con adaptadores para Cloudflare Pages y Vercel.

## 1. Publicar

1. Clona este repositorio o descárgalo desde GitHub. La carpeta `contenido/` contiene los textos y `assets/` contiene CSS, JavaScript e imágenes. Ejecuta `python3 generar.py` para regenerar `dist/` después de cada cambio.
2. En **Cloudflare Pages**, conecta el repositorio desde Workers & Pages. Selecciona el preset **None**, usa `python3 generar.py` como comando, `dist` como directorio de salida y la raíz del repo como directorio del proyecto. Pages compila la carpeta raíz `functions/` automáticamente. La subida de una carpeta desde el panel no incluye las funciones. Con Wrangler, si prefieres subir manualmente, ejecuta `npx wrangler pages deploy dist --project-name NOMBRE` desde la raíz del proyecto tras compilar.
3. En **Vercel Pro**, importa el mismo repo como **Other**. El archivo `vercel.json` define el comando y directorio. La carpeta `api/` contiene la función para ese host. Vercel Hobby es para uso personal y no comercial, así que la web con anuncios o cobros necesita un plan apto para uso comercial.
4. Añade el dominio definitivo al proveedor. Configura `PUBLIC_SITE_URL` con su origen exacto, por ejemplo `https://biblioteca.example.com`, sin ruta. Usa el mismo valor en compilación y en la función. Haz que cualquier dominio alternativo redirija al dominio canónico.
5. Copia los nombres de `.env.example` al panel del alojamiento. Configura las variables públicas de lanzamiento solo en producción y guarda las claves del servidor como secretos de la función. En Cloudflare, configura `SITE_PREVIEW=1` en el entorno de Preview si tienes allí variables heredadas. Vercel desactiva indexación y monetización en Preview cuando expone su variable de sistema `VERCEL_ENV`. `dist/` es la salida generada y queda fuera del repositorio. Genera el sitio antes de publicarlo.
6. Usa `PUBLIC_OPERATOR_NAME` y `PUBLIC_CONTACT_EMAIL` reales al activar monetización. Completa la información legal, política de reembolso y obligaciones aplicables a tu actividad. En Stripe configura los datos del negocio, el recibo, las políticas visibles en Checkout y el tratamiento de impuestos que aplique antes de cobrar a clientes.

[Alojamiento y funciones en Cloudflare Pages](https://developers.cloudflare.com/pages/functions/) · [Límites de Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/) · [Restricciones de Vercel Hobby](https://vercel.com/docs/plans/hobby)

## 2. SEO y Search Console

- Con el origen de producción la compilación genera títulos y descripciones por ficha, URL canónica, vista previa social, migas estructuradas y `sitemap.xml`. El sitemap lista la portada, las fichas, las rutas de aprendizaje y las páginas del taller. Las búsquedas, los filtros y los favoritos apuntan canónicamente a la portada. La cuenta y la política de privacidad se excluyen del sitemap.
- Sin origen definido, las páginas llevan `noindex` y `robots.txt` bloquea el rastreo de la versión de revisión. Para evitar que una URL de prueba ya conocida aparezca en buscadores, protege el entorno de revisión con autenticación.
- En Search Console, añade la propiedad del dominio, verifica el DNS y envía `sitemap.xml`. Comprueba después la portada y una ficha con Inspección de URL. Comprueba que `robots.txt` apunta al mismo dominio, que el sitio no exige inicio de sesión para leer fichas y que cada URL canónica responde correctamente.

[Google Search Central · Sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) · [URLs canónicas](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)

## 3. AdSense

1. En AdSense añade el dominio público que vas a monetizar. Pon tu ID `ca-pub-…` en `PUBLIC_ADSENSE_PUBLISHER` y recompila. Con esto se generan la meta de verificación en la portada y el `ads.txt` raíz. Compara su línea con la que te proporciona AdSense y solicita la revisión.
2. En **Privacidad y mensajes**, configura y publica el mensaje de normativa europea de Google para ese dominio. Comprueba que esté disponible el control para volver a abrir las preferencias. En la configuración del sitio deja los anuncios automáticos desactivados si quieres mostrar solo el bloque manual de cada ficha.
3. Crea un bloque de display adaptable. Copia su `data-ad-slot` numérico a `PUBLIC_ADSENSE_SLOT`. Cuando tengas el sitio aprobado y hayas publicado el mensaje, pon `PUBLIC_ADSENSE_CONSENT_READY=1` y `PUBLIC_ADSENSE_ENABLED=1`. Reconstruye el sitio.
4. En un perfil nuevo, comprueba el mensaje, el rechazo y la revocación en regiones donde corresponda. En otro perfil, con una cuenta que haya pagado en tu entorno de pruebas, comprueba que al abrir una ficha no se realiza ninguna petición a Google AdSense. Evita hacer clic en tus propios anuncios.

[AdSense · Verificación y ads.txt](https://support.google.com/adsense/answer/12171244) · [Mensaje sobre normativa europea](https://support.google.com/adsense/answer/10960768) · [Revocación del consentimiento](https://support.google.com/adsense/answer/10959060)

## 4. Pago único para quitar anuncios

### Supabase

1. Crea un proyecto, activa Email en Auth y ejecuta `backend/schema.sql` en SQL Editor. Las tablas quedan cerradas a los roles de visitantes y cuentas normales. La función del servidor usa la clave secreta.
2. Cambia la plantilla de acceso por email **Magic Link** para incluir `{{ .Token }}` como código, y haz lo mismo en **Confirm signup** para el primer acceso cuando Supabase use esa plantilla. Configura el correo de producción con SMTP propio. El servicio de correo predeterminado de Supabase es de prueba y está limitado.
3. Configura `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SERVICE_ROLE_KEY` en el alojamiento. La última admite la clave secreta moderna `sb_secret_…` o la clave legacy `service_role`. La URL es la del proyecto, sin `/rest/v1`.

### Stripe

1. Crea un producto **Biblioteca IA sin anuncios** y un precio **de pago único**, en la moneda que elijas. El importe final aparece en Stripe Checkout antes de pagar. Pon el ID `price_…` en `STRIPE_NO_ADS_PRICE_ID` y la clave de servidor del mismo modo en `STRIPE_SECRET_KEY`. Empieza con el modo de prueba.
2. Añade `PUBLIC_MEMBERSHIP_ENABLED=1` a variables de compilación y ejecución. Deja AdSense apagado y usa `PUBLIC_SEARCH_INDEXING=0` en el entorno de prueba. Publica en un origen HTTPS configurado para las pruebas de pago usando una base o proyecto de prueba independiente del que usarás en producción.
3. Abre **Sin anuncios**, accede por código, completa un pago de prueba y verifica el mensaje de acceso activo. Repite el acceso en otro navegador con el mismo correo. Comprueba que cancelar Checkout no activa nada. Reembolsa el pago de prueba y comprueba que deja de dar acceso. Haz un nuevo despliegue con claves y precio de producción y las condiciones del negocio configuradas cuando vayas a cobrar.
4. El servidor consulta el estado de Stripe cuando una cuenta abre una ficha con anuncios. El retorno de Checkout se usa como navegación, y la aplicación valida el pago en la API antes de quitar anuncios. Si Stripe o Supabase fallan, la app omite el anuncio para una sesión cuya compra no puede comprobar. Para una cuenta con un pago ya válido, abrir Checkout de nuevo no genera un segundo cobro. El esquema reserva una sola sesión abierta de Checkout por cuenta para reducir duplicados en reintentos.

[Supabase · Acceso por correo y OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Stripe Checkout](https://docs.stripe.com/payments/checkout) · [Pruebas de Stripe](https://docs.stripe.com/testing)

## Taller de desarrollo

El taller funciona en el navegador. El constructor adapta 12 flujos a la tarea y genera instrucciones distintas para planificar, implementar o revisar. El paquete de contexto reúne archivos y notas. En navegadores compatibles, puedes abrir una carpeta, buscar por ruta y marcar hasta 24 archivos. Las carpetas generadas y los nombres habituales de credenciales quedan fuera de la selección. Los archivos marcados se leen al crear el paquete, que puedes añadir a un prompt existente en la misma pestaña. La opción de ocultar credenciales cubre formatos conocidos y conviene revisar el resultado antes de compartirlo.

El generador de skills parte de un formulario vacío o de una ficha del catálogo y descarga `SKILL.md`. El comparador aplica reglas comunes de texto y JSON a una batería de hasta 20 parejas. Cada caso admite reglas propias para comprobar sus valores esperados. Muestra los criterios aprobados y los casos completos por variante. El informe Markdown guarda el resultado y la batería JSON guarda las salidas y las reglas para volver a ejecutar la prueba; revisa esos datos antes de compartir el archivo. Las listas guardan progreso por flujo.

**Aprende** reúne seis ejercicios interactivos y termina con un proyecto de ejemplo. **Mis proyectos** conserva en el navegador objetivos, stack, restricciones, aceptación, progreso y notas por paso. Puedes descargar un resumen Markdown, exportar e importar el proyecto en JSON y cargar el encargo en el constructor. Estas funciones usan los archivos estáticos y no requieren una cuenta ni una API de IA.

Las recetas están en `contenido/recetas.txt` y los ejemplos copiables en `contenido/snippets/`. Sirve `dist/` por HTTP para revisar los módulos del taller.

## Comprobaciones locales

```sh
python3 generar.py
python3 -m http.server 8000 --directory dist
npm test
```

Las pruebas incluyen compilaciones aisladas para comprobar sitemap, ads.txt, vista previa y el límite entre publicidad y herramientas. El servidor estático sirve el catálogo y permite revisar el HTML. Para el pago de extremo a extremo necesitas cuentas propias, correo configurado, un despliegue HTTPS y las credenciales de prueba. Las pruebas locales del backend simulan las respuestas de Stripe y Supabase. El alojamiento, las cuotas de la base de datos y del correo, y las comisiones por transacción son servicios independientes.
