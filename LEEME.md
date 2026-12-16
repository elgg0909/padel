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

El navegador y Mi Fitness pueden variar qué controles muestran o cómo los sincronizan. Chrome debe seguir abierto en segundo plano y el teléfono puede detener la reproducción si aplica restricciones de batería. Si se corta, desactiva el ahorro de batería para Chrome. La aplicación no usa Wake Lock.

## Reglas y ajustes

- **Oro tras igualadas** es la regla inicial: se juega con ventaja y se elige entre la 2.ª y la 9.ª igualada cuándo el siguiente punto pasa a ser punto de oro. Por defecto, el oro se activa en la 4.ª.
- **Punto de oro**: el siguiente punto después de la primera igualada gana el juego.
- **Ventaja**: la ventaja continúa sin límite hasta que una pareja gane dos puntos seguidos.
- Los cambios de regla, formato, primer saque y nombres se bloquean al anotar el primer punto.
- Puedes poner un nombre a cada pareja y hasta dos nombres de jugador por pareja. Si hay jugadores, el marcador muestra sus nombres; si no, muestra el nombre de la pareja.
- Set a seis juegos con diferencia de dos; con 6-6 se juega un tie-break a siete con diferencia de dos. El saque se alterna en cada juego y sigue el orden reglamentario durante el tie-break.
- El partido puede ser a un set o al mejor de tres.

## Historial y resultados

- Cada partido terminado se guarda automáticamente. **Guardar partido** registra también uno que siga en curso y lo marca como «sin terminar».
- El historial se guarda en el almacenamiento local de este navegador, hasta 100 partidos. Desde **Historial** puedes abrir el detalle o borrar partidos.
- En el detalle, **Compartir** envía el texto del resultado mediante las opciones disponibles del móvil. Si compartir no está disponible, se copia el texto. **Copiar** usa el portapapeles con una alternativa compatible.
- **Descargar PDF** abre el diálogo de impresión del navegador. En Chrome Android, elige **Guardar como PDF**.

## Datos

El marcador, los ajustes y el historial se guardan en este dispositivo. No hace falta una cuenta ni una conexión después de la primera carga.
