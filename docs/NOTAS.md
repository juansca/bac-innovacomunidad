# Notas de trabajo · Prototipo BAC

Decisiones, supuestos y pendientes del prototipo navegable. Fuente de verdad del alcance: la propuesta `.docx`; cuando algo no está definido ahí, la decisión queda anotada acá.

## Alcance que se respeta

- Núcleo del contrato (USD 20.000): oferentes y ofertas, decisión del Banco, tres recorridos, cadena de cantidades, stock por lote/ubicación, pedidos y entregas, agenda logística, ficha de la organización, mapa, tablero, gobernanza (roles + historial), importación de ensayo.
- Fuera del núcleo (solo en «Próximas etapas», nunca como funcionalidad): visitas y relevamientos sin conexión, datos sociales y nutricionales, observatorio y SARA, alertas, voluntariado, donaciones económicas y campañas. Vías: contrato aparte, COLANSA o FID según la propuesta.
- No se simulan: optimización de rutas, GPS, mensajería automática, portales externos para donantes o comedores, sublotes por reenvasado, balanzas, contabilidad.
- La ficha de la organización NO incluye población atendida ni infraestructura (agua, higiene): la propuesta los ubica en la ampliación 1.

## Convención de idioma

- El código (nombres de archivos, identificadores, comentarios, valores de enumeraciones) va en inglés. Pedido explícito del usuario el 7 de noviembre.
- En español quedan solo las cosas que ve el público: textos de la interfaz, datos de la demo, rutas públicas (`/organizaciones`, `/ofertas`, `/casos`) y parámetros de URL (`?pestana=`, `?vista=`), y los documentos de trabajo (`docs/`).
- Los identificadores de datos visibles (`ORG-007`, `OF-0012`, `L-0001`, `PED-0006`, `DS-0003`) se conservan tal como los vería el Banco.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind 4. Leaflet + react-leaflet con tiles de OpenStreetMap (sin clave). Vitest para las reglas de dominio.
- Se quitaron `cacheComponents` y `partialPrefetching` del scaffold: toda la app es estado de cliente y esas opciones solo agregaban restricciones (Suspense obligatorio) sin beneficio.
- `@types/node` se subió a 24 porque Vitest 5 lo exige. Las 8 vulnerabilidades moderadas de `npm audit` están en la cadena de ESLint (solo desarrollo); no afectan el bundle.

## Modelo y reglas (src/domain)

- `types.ts`: entidades. `rules.ts`: funciones puras (cadena de cantidades, stock, FEFO, validaciones). `actions.ts`: reductor `apply(state, action, meta)` que valida permisos, aplica reglas y escribe el historial. `permissions.ts`: matriz rol → acciones y secciones, denegar por defecto. `labels.ts`: único lugar donde los valores internos se traducen a texto en español.
- Recorridos en código: `warehouse` (con almacenamiento), `cross_dock` (paso breve), `direct` (directo al comedor). Roles: `coordination`, `warehouse`, `logistics`, `org_support`.
- `src/data`: maestros, semilla (`buildSeed`) y escenarios. `src/state`: proveedor React con persistencia y consultas de lectura. `src/components`: interfaz compartida.
- Todas las cantidades se registran por separado: ofrecida, retirada, recibida, aceptada, despachada, confirmada. «No retirada» = ofrecida − retirada y se muestra aparte de «rechazada en inspección» (merma).
- Recorridos:
  - Almacenamiento: retiro → recepción (crea lote de acopio) → reserva → despacho → entrega confirmada.
  - Paso breve: retiro → recepción en tránsito (lote `tipo: 'transito'`, excluido del stock) → salida vinculada → entrega. El lote en tránsito existe solo como referencia de trazabilidad.
  - Directo: retiro → despacho directo por asignación (sin lote ni recepción) → confirmación en destino.
- Stock por lote: física = `cantidadActual`; reservada = suma de reservas activas; disponible = física − reservada. Reservar más que lo disponible o despachar por encima de la física lanza error de dominio.
- FEFO: `sugerirReservas` ordena lotes aptos (acopio, disponibles, no vencidos) por vencimiento ascendente (sin vencimiento al final). Es sugerencia: la interfaz la precarga y la persona la puede cambiar.
- Estado del pedido derivado (no almacenado) salvo cancelación: pendiente / reservado / parcial / completado. Saldo = pedido − confirmado.
- Devolución: queda `pendiente_revision` y no toca el lote hasta que depósito revisa; lo apto vuelve al lote de origen, lo descartado se registra como merma.
- Historial: cada acción escribe quién (usuario + rol), cuándo, qué y, cuando corresponde, el motivo (cancelación, cambio de destino, devolución, rechazo).

## Datos simulados

- Fecha «hoy» = fecha real del navegador al restaurar la demo; la semilla se genera relativa a hoy, así los vencimientos y la agenda siempre se ven vigentes. Los tests usan una fecha fija.
- Barrios reales de Córdoba, nombres de organizaciones, donantes y personas inventados.
- Estado en `localStorage` (clave `bac-demo-state-v2`). Botón «Restaurar demo» visible en la barra. Cargar un escenario desde `/demo/[id]` reemplaza el estado por semilla + pasos del escenario y redirige a la pantalla del caso.

## Roles de la demo

| Rol | Puede |
|---|---|
| Coordinación | Todo: decidir ofertas, asignar, cancelar, cambiar destino, importar, ver historial. |
| Depósito | Recepción e inspección, lotes y ubicaciones, reservas, preparación y despacho, revisión de devoluciones. |
| Logística | Retiros, agenda y paradas, marcar en camino y entregado, confirmar entrega. |
| Atención a organizaciones | Fichas de organizaciones, pedidos, confirmar entrega, registrar devolución. |

Donantes y comedores no tienen cuenta.

## Ajustes tras el QA independiente (7 de noviembre)

- Los escenarios que atraviesan varias funciones (entrega parcial, paso breve, lotes por vencer) abren como Coordinación, que puede hacer todos los pasos; el resto abre con el rol que realmente ejecuta la acción. Donde una acción no está disponible para el rol, la pantalla lo dice y sugiere cambiarlo.
- En la ficha, la columna «Confirmó recibir» muestra «Pendiente» (no la etiqueta del despacho) hasta que hay confirmación, y debajo la observación de la entrega si la hubo.
- El historial separa Rol y Motivo en columnas propias. Inicio solo muestra las acciones que el rol puede hacer y aclara que donantes y comedores no tienen cuenta.
- Desde «Por vencer» cada lote tiene «Asignar desde el Banco», que abre la asignación con ese artículo precargado.

## Verificación

- `npm test`: tests de reglas de dominio, reductor y consistencia de la semilla.
- `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- `scripts/screenshots.mjs` (Playwright, devDependency) saca capturas de escritorio (1280 px) y celular (375 px) y avisa si hay desborde horizontal o errores de consola. Playwright se instaló solo para verificar; no forma parte de la app.
- `scripts/e2e-smoke.mjs <url>` recorre 12 flujos clave (cadena 100→90→50+40, recepción con rechazo, FEFO, tope de reserva, devolución, visibilidad por rol, pedido parcial) y falla si alguno no se cumple o hay errores de página.

## Despliegue (7 de noviembre)

- Vercel, cuenta personal `juansca1229` (usuario `juansca1229-1578`), equipo Hobby `innova-comunidad`, proyecto `bac-innovacomunidad`. Vinculado por el usuario con `vercel link` interactivo (sin `--yes`), sin conexión Git automática: los deploys se hacen a mano con la CLI para controlar el orden preview → producción.
- Vercel asigna el primer deploy de un proyecto nuevo a producción, así que no hubo un preview separado para el primer envío; la verificación se hizo sobre la URL pública de producción. Los deploys siguientes sin `--prod` sí serán previews.
- URL pública: `https://bac-innovacomunidad.vercel.app` (catálogo en `/casos`). La URL cruda del despliegue (`*-innova-comunidad.vercel.app`) tiene protección con login de Vercel; el dominio público no.
- Verificado en producción: `e2e-smoke` 12/12, capturas de 12 pantallas en escritorio y celular sin desborde ni errores de consola, respuestas 200 en `/`, `/casos` y `/demo/ficha-comedor`.
- `vercel link` creó `.env.local` con un `VERCEL_OIDC_TOKEN`; está ignorado por git junto con `.vercel/`.

## Pendientes / decisiones del usuario

- **SIBAC.** La investigación encontró un proyecto final de la UTN FRC (2025) para el mismo Banco (ingreso, pedidos, decomisos, remitos). No se sabe si está en producción. Conviene preguntarlo antes de la reunión y decidir cómo se posiciona la propuesta (ver `docs/investigacion.md`).
- **GitHub.** El remoto `juansca/bac-innovacomunidad` existe y está vacío, pero la sesión local de `gh` y la clave SSH pertenecen a la cuenta `juanscavuzzo-cmd`, que no tiene permiso de escritura sobre ese repositorio. El commit inicial quedó hecho en la rama `main` local; falta autenticarse como `juansca` (o darle acceso a la otra cuenta) para hacer el push.
