# Pádel Reloj

Marcador de pádel como PWA estática, en español y sin frameworks, dependencias externas, CDN, compilación ni backend.

## Abrir en el móvil

La PWA necesita un contexto seguro para instalarse y usar el service worker. En el mismo teléfono se puede servir desde `http://localhost` o `http://127.0.0.1`; para instalarla desde otro dispositivo, publícala en un hosting estático con HTTPS. No abras `index.html` directamente como archivo.

Tras la primera carga, el service worker guarda los archivos para el uso sin conexión. En Chrome Android puedes usar **Añadir a pantalla de inicio**.

## Usar con el reloj

1. Abre Pádel Reloj en Chrome y toca **Empezar partido** para iniciar la sesión de medios.
2. En el Redmi Watch 5 Active, abre **Música**.
3. Usa los controles del reloj:
   - **⏭ Siguiente**: punto para la pareja 1.
   - **⏮ Anterior**: punto para la pareja 2.
   - **⏯ Reproducir / Pausa**: deshacer el último punto.
4. Si el control no aparece de inmediato, vuelve a Música o inicia la reproducción otra vez desde la app.

Con **Sorteo con peloteo**, los controles Siguiente y Anterior eligen quién gana el punto de peloteo; ese punto no suma al marcador. Reproducir/Pausa deshace la elección.

El navegador y Mi Fitness pueden variar qué controles muestran o cómo los sincronizan. Chrome debe seguir abierto en segundo plano y el teléfono puede detener la reproducción si aplica restricciones de batería. Pádel Reloj intenta reanudar el audio con unos pocos intentos espaciados y avisa si detecta una pausa larga. La aplicación no usa Wake Lock.

## Que funcione con el móvil bloqueado

- **Xiaomi/HyperOS:** en Ajustes > Aplicaciones > Chrome (y Pádel Reloj si está instalada, y Mi Fitness) > Batería o Ahorro de batería, elige **Sin restricciones**. Activa **Inicio automático** para Chrome y Mi Fitness.
- **Android:** en Ajustes > Aplicaciones > Chrome (y Pádel Reloj si está instalada, y Mi Fitness) > Batería, selecciona **Sin restricciones**. El nombre de los menús puede variar según el fabricante.
- En Recientes, fija Chrome con el candado y no cierres la app deslizándola.
- Deja abierto el partido y toca **Empezar partido** antes de bloquear el móvil. No pongas otra música durante el partido.

## Reglas y ajustes

- **Oro tras igualadas** es la regla inicial: se juega con ventaja y se elige entre la 2.ª y la 9.ª igualada cuándo el siguiente punto pasa a ser punto de oro. Por defecto, el oro se activa en la 4.ª.
- **Punto de oro**: el siguiente punto después de la primera igualada gana el juego.
- **Ventaja**: la ventaja continúa sin límite hasta que una pareja gane dos puntos seguidos.
- **Sorteo con peloteo**: se juega un punto antes del partido; quien lo gana saca primero y el marcador empieza 0-0.
- Los cambios de regla, formato, primer saque y nombres se bloquean al anotar el primer punto real o al decidir el saque del peloteo. Deshacer la elección vuelve al sorteo.
- Puedes poner un nombre a cada pareja y hasta dos nombres de jugador por pareja. Si hay jugadores, el marcador muestra sus nombres; si no, muestra el nombre de la pareja.
- En **Ajustes del partido**, la voz puede cantar cada punto, solo los momentos clave o quedar desactivada. **Probar voz** reproduce una frase de prueba; las voces disponibles dependen del móvil. La preferencia puede cambiarse durante el partido.
- El aviso **CAMBIO DE LADO** aparece al terminar un juego cuando corresponde y en los cambios de lado del tie-break. Se puede desactivar en Ajustes del partido.
- Los cuatro nombres de jugador se guardan al empezar el partido o al anotar el primer punto. Se pueden reutilizar desde la lista que aparece al escribir y borrar desde **Jugadores guardados**. La lista se conserva aparte del historial y admite hasta 50 nombres.
- Set a seis juegos con diferencia de dos; con 6-6 se juega un tie-break a siete con diferencia de dos. El saque se alterna en cada juego y sigue el orden reglamentario durante el tie-break.
- El partido puede ser a un set o al mejor de tres.

## Historial y resultados

- Cada partido terminado se guarda automáticamente. **Guardar partido** registra también uno que siga en curso y lo marca como «sin terminar».
- El historial se guarda en el almacenamiento local de este navegador, hasta 100 partidos. Desde **Historial** puedes abrir el detalle o borrar partidos.
- En el detalle, **Compartir** envía el texto del resultado mediante las opciones disponibles del móvil. Si compartir no está disponible, se copia el texto. **Copiar** usa el portapapeles con una alternativa compatible.
- **Descargar PDF** abre el diálogo de impresión del navegador. En Chrome Android, elige **Guardar como PDF**.

## Estadísticas, imágenes, copias y americano

- En **Saca primero**, elige Pareja 1 o Pareja 2 si el saque inicial ya se conoce. Con **Sorteo con peloteo**, anota quién gana el peloteo para fijar el primer sacador; ese punto no entra en las estadísticas del partido.
- En mejor de tres puedes elegir un tercer set completo o un **súper tie-break a 10**, que exige diferencia de dos puntos y cuenta como un set.
- El tiempo de pista opcional se guarda en el dispositivo y avisa al quedar 10 minutos y al llegar al límite. Los registros pueden incluir la duración total y la de cada set.
- **Estadísticas** calcula partidos, victorias y porcentaje, sets, racha actual, mejor compañero y rival más difícil por jugador, usando partidos terminados.
- El detalle enseña puntos por pareja, puntos de oro, mejor racha, breaks y una gráfica de diferencia punto a punto cuando el registro conserva esa secuencia. Los partidos antiguos sin secuencia no muestran ese resumen.
- **Imagen** genera una tarjeta PNG desde el detalle o al terminar un partido. Se comparte si el móvil admite compartir archivos; si no, se descarga.
- **Guardar copia** crea `padel-reloj-copia-AAAA-MM-DD.json` con partidos, jugadores, preferencias y el americano guardado. **Recuperar copia** valida los datos, une jugadores y mezcla partidos por identificador sin borrar los partidos actuales. Las preferencias y el torneo importados solo reemplazan los actuales si no hay un americano en curso. Como la copia incluye nombres y resultados, guárdala en un sitio privado.
- En **Americano**, añade entre 4 y 16 jugadores, elige 16, 24 o 32 puntos y de 1 a 4 pistas. La app reparte rondas, indica descansos, completa el resultado contrario al escribir una puntuación y actualiza la clasificación al momento. Puedes copiar o compartir la clasificación. **Terminar americano** pide confirmación y borra el torneo de este dispositivo.

## Datos

El marcador, los ajustes y el historial se guardan en este dispositivo. No hace falta una cuenta ni una conexión después de la primera carga.

## Pruebas

Desde esta carpeta, ejecuta todos los `test-*.mjs` y `node --check` para cada archivo `.js`.
