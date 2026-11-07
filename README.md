# Prototipo navegable · Plataforma de gestión para el Banco de Alimentos Córdoba

Prototipo funcional con datos simulados de la plataforma que Fundación InnovaComunidad propone al Banco de Alimentos Córdoba: ofrecimientos de alimentos, depósito con lotes y pedidos de las organizaciones en una sola herramienta. Pensado para la demo al directorio y para que lo prueben después por su cuenta.

- La app: `/` (inicio), `/organizaciones`, `/ofertas`, `/deposito`, `/pedidos`, `/agenda`, `/mapa`, `/tablero`, `/historial`, `/importacion`.
- Catálogo de casos de uso con botones «Probar» y guion de demo: `/casos`.
- Qué queda fuera del núcleo y con qué financiamiento: `/proximas-etapas`.
- Escenarios precargados por URL: `/demo/<id>` (por ejemplo `/demo/oferta-100kg`).

No hay backend: el estado vive en el navegador (`localStorage`) y el botón «Restaurar demo» vuelve al estado inicial con la fecha de hoy. Donantes y comedores no tienen cuenta; el selector de rol de la barra superior cambia lo que se puede ver y hacer.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # reglas de dominio (Vitest)
npm run build
```

Capturas de pantalla de escritorio y celular con el servidor corriendo:

```bash
node scripts/screenshots.mjs http://localhost:3000 ./capturas / /organizaciones/ORG-007
```

## Estructura

- `src/domain`: tipos, reglas puras (cadena de cantidades, stock, FEFO), reductor de acciones con permisos e historial, etiquetas en español. Es la especificación legible del comportamiento; tiene tests, uno por regla.
- `src/data`: datos maestros simulados, semilla construida con acciones reales del dominio, escenarios.
- `src/state`: proveedor de estado del navegador y consultas de lectura.
- `src/components` y `src/app`: interfaz (Next.js App Router, Tailwind, Leaflet con OpenStreetMap).
- `docs/NOTAS.md`: decisiones y supuestos. `docs/investigacion.md`: patrones adoptados y descartados, con fuentes.

El código está en inglés; los textos visibles, los datos de la demo y las rutas públicas, en español. La propuesta prevé Django y PostgreSQL para producción: este prototipo no es la base del producto.
