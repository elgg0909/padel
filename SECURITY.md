# Seguridad

Pádel Reloj es una aplicación estática que se ejecuta en el navegador. No tiene backend, secretos, cuentas, autenticación, subidas de archivos ni base de datos. No realiza peticiones a servicios externos ni incorpora analítica. El service worker solo solicita y almacena recursos del mismo origen.

## Datos locales

- El estado del partido y los ajustes se guardan en `localStorage` del navegador.
- El historial usa la clave propia `padel-reloj-matches-v1`, tiene un máximo de 100 registros y descarta las entradas inválidas al leerlo.
- Las preferencias de voz y cambio de lado usan `padel-reloj-prefs-v1` y una versión validada. Los jugadores guardados usan `padel-reloj-players-v1`, tienen un máximo de 50 nombres y se validan y limpian antes de mostrarlos.
- Los nombres de equipos y jugadores se limpian de caracteres de control y se limitan a 20 caracteres. Los nombres se muestran con `textContent`.
- La voz la pone el motor de síntesis del sistema del móvil. Pádel Reloj prefiere una voz española local (`voice.localService`) cuando está disponible; la voz y su procesamiento dependen del sistema operativo y el navegador.
- El historial no sale del móvil por sí solo. Solo se comparte cuando el usuario pulsa **Compartir** o **Copiar**. La impresión/PDF se inicia desde el navegador por acción del usuario.
- El estado antiguo v1 se valida antes de migrarse. Los estados y registros restaurados se validan y sanea su contenido antes de usarlos.
- El audio de keepalive se genera en memoria como un WAV local y se reproduce desde una URL `blob:` del mismo dispositivo. No se envía audio ni información de sesión a ningún servicio.

## Controles incluidos

- La política CSP de `index.html` se mantiene: scripts, estilos, imágenes, medios y conexiones quedan limitados al mismo origen; bloquea objetos, cambios de base y formularios.
- El contenido dinámico se crea con APIs del DOM y `textContent`. No se interpreta como HTML.
- Las sugerencias de jugadores usan un `datalist` nativo con valores asignados mediante la propiedad `value`; la lista y los avisos se crean con nodos del DOM.
- Los datos de `localStorage` se validan antes de restaurarse; un estado de partido inválido se descarta.
- El service worker almacena recursos estáticos del mismo origen y no se conecta a servicios externos.
- El comportamiento y los estilos se cargan desde archivos externos, sin scripts ni estilos inline.
- La CSP de `index.html` no se ha relajado; `app.js`, `score.js` y `keepalive.js` siguen siendo archivos externos, sin `innerHTML`, `eval`, peticiones externas ni analítica.

## Funciones y tratamiento local de datos

- El saque inicial puede elegirse en **Saca primero** o decidirse con el peloteo. El punto del peloteo no se añade a la secuencia ni a los resúmenes del partido.
- El súper tie-break opcional del set decisivo se valida como un set ganado a 10 o más puntos, con diferencia mínima de dos. El límite opcional de tiempo de pista avisa al quedar 10 minutos y al agotarse; la duración total y la de cada set, cuando existen, se limitan a un día.
- Las estadísticas por jugador se calculan desde el historial validado. El resumen y la gráfica solo aparecen si la secuencia de ganadores de punto supera la validación del registro.
- **Imagen** compone un PNG en un canvas del dispositivo y lo comparte o descarga después de pulsar el botón. No se envía por sí sola a ningún servidor.
- **Guardar copia** crea un JSON descargable o compartible llamado `padel-reloj-copia-AAAA-MM-DD.json`. Incluye resultados, nombres de jugadores, preferencias y el americano guardado. **Recuperar copia** comprueba el tamaño antes de leer, valida cada dato y mezcla partidos por ID. Guárdala en un sitio privado porque contiene nombres y resultados.
- El americano se guarda en `localStorage` bajo `padel-reloj-americano-v1` y se valida al leerlo. Sus jugadores, pistas, rondas y resultados deben cumplir el esquema de torneo antes de mostrarse o importarse. La clasificación solo se comparte cuando el usuario pulsa el botón correspondiente.
- Las pestañas **Marcador**, **Historial**, **Estadísticas** y **Americano** solo cambian la vista; no detienen Media Session, la sesión del reloj ni el partido.

La directiva `frame-ancestors` no se aplica cuando se declara en un meta `http-equiv="Content-Security-Policy"`. Si se aloja en un servidor, envíala como cabecera HTTP para evitar que otros sitios puedan incrustar la aplicación.

## Cabeceras recomendadas para hosting

Configura las cabeceras HTTP del servidor, adaptando el origen permitido a tu dominio:

- `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

HSTS debe configurarse únicamente cuando el dominio se sirva siempre por HTTPS.
