# Anotar los nueve juegos de LinkedIn

Fecha: 2026-12-23. Estado: aprobado e implementado en la rama `feat/linkedin-games-nine`.

## Intención
Que cualquier juego de LinkedIn se pueda anotar en Meridian. Hoy entran seis. El flujo principal es que Muse registra los resultados por `POST /api/v1/games/results`. Se añaden Crossclimb, Sumbreak y Pinpoint; el propietario juega a los tres.

**No son objetivos:** análisis, tendencias o veredictos de Pinpoint; histórico anterior; leer LinkedIn.

## Enfoques
1. Solo Crossclimb y Sumbreak: lo más barato, deja fuera Pinpoint.
2. **Elegido:** los dos anteriores, y Pinpoint como registro sin análisis.
3. Pinpoint con análisis propio: no hay datos con los que calibrarlo.

## Diseño

**Crossclimb y Sumbreak** (`crossclimb`, `sumbreak`): juegos de tiempo, igual que los actuales en todo. Se añaden al final de la lista. Sin calibración propia, salen como «datos insuficientes».

**Pinpoint** (`pinpoint`): se guarda como dice la regla L3 del contrato: `score` "1".."5", `guesses`, `lost`, sin `scoreSeconds`. Una derrota es `guesses: 5, lost: true`. Al no tener `scoreSeconds`, las estadísticas de tiempo lo ignoran sin cambios. Sin migración.

**API v1** (solo añade)
- `POST /games/results`: los juegos de tiempo siguen con `seconds`. Pinpoint usa `guesses` (1–5), `lost` (opcional; exige `guesses: 5`) y `daily_avg_guesses` (opcional). Mezclar `seconds` y `guesses` es un error. Sigue siendo idempotente por (juego, día).
- `GET /games/pinpoint/history`: serie propia `{date, guesses, lost, daily_avg_guesses, number}`.
- `GET /games`, `/overview`, `/export`: clave nueva `pinpoint`. La lista actual de juegos no cambia de forma.
- `/pending` y `/freshness`: incluyen los tres.
- OpenAPI al día.

**Web**
- Hoja «Registrar hoy»: filas de Crossclimb y Sumbreak como las demás. Pinpoint acepta 1–5 o X (derrota), sin columna de media, para poder anotar o corregir a mano.
- El registro del día y el contador de «Acciones» cuentan los nueve.
- Pinpoint no tiene tarjeta ni informe en `/games`.

**Importar y exportar texto:** Crossclimb y Sumbreak entran en el pegado y en el CSV. Pinpoint no: esas columnas son de segundos, así que el CSV no sirve de copia de Pinpoint (`/api/v1/export` sí lo incluye).

**Contrato:** actualizar L10, L11 y L14.

## Límites conocidos
- La racha de días jugados de `/games` sigue contando solo juegos de tiempo: un día con únicamente Pinpoint no la mantiene.
- Que Crossclimb se puntúa por tiempo y Pinpoint por pistas no está verificado en una fuente de LinkedIn.

## Después del despliegue
Avisar a Muse de las claves y campos nuevos.

## Libre para quien lo implemente
Nombres internos, forma de separar Pinpoint en el código y los textos de error.
