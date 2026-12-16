# Seguridad

Pádel Reloj es una aplicación estática que se ejecuta en el navegador. No tiene backend, secretos, cuentas, autenticación ni subidas de archivos. No realiza peticiones a servicios externos ni incorpora analítica. El service worker solo solicita y almacena recursos del mismo origen.

## Datos locales

- El estado del partido y los ajustes se guardan en `localStorage` del navegador.
- El historial usa la clave propia `padel-reloj-matches-v1`, tiene un máximo de 100 registros y descarta las entradas inválidas al leerlo.
- Los nombres de equipos y jugadores se limpian de caracteres de control y se limitan a 20 caracteres. Los nombres se muestran con `textContent`.
- El historial no sale del móvil por sí solo. Solo se comparte cuando el usuario pulsa **Compartir** o **Copiar**. La impresión/PDF se inicia desde el navegador por acción del usuario.
- El estado antiguo v1 se valida antes de migrarse. Los estados y registros restaurados se validan y sanea su contenido antes de usarlos.

## Controles incluidos

- La política CSP de `index.html` se mantiene: scripts, estilos, imágenes, medios y conexiones quedan limitados al mismo origen; bloquea objetos, cambios de base y formularios.
- El contenido dinámico se crea con APIs del DOM y `textContent`. No se interpreta como HTML.
- Los datos de `localStorage` se validan antes de restaurarse; un estado de partido inválido se descarta.
- El service worker almacena recursos estáticos del mismo origen y no se conecta a servicios externos.
- El comportamiento y los estilos se cargan desde archivos externos, sin scripts ni estilos inline.

La directiva `frame-ancestors` no se aplica cuando se declara en un meta `http-equiv="Content-Security-Policy"`. Si se aloja en un servidor, envíala como cabecera HTTP para evitar que otros sitios puedan incrustar la aplicación.

## Cabeceras recomendadas para hosting

Configura las cabeceras HTTP del servidor, adaptando el origen permitido a tu dominio:

- `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

HSTS debe configurarse únicamente cuando el dominio se sirva siempre por HTTPS.
