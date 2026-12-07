# Prototipo navegable · Plataforma de gestión para el Banco de Alimentos Córdoba

Prototipo funcional con datos simulados de la plataforma que Fundación InnovaComunidad propone al Banco de Alimentos Córdoba: ofrecimientos de alimentos, depósito con lotes y pedidos de las organizaciones en una sola herramienta. Pensado para la demo al directorio y para que lo prueben después por su cuenta.

- La app: `/` (inicio), `/organizaciones`, `/ofertas`, `/deposito`, `/pedidos`, `/agenda`, `/mapa`, `/tablero`, `/historial`, `/importacion`.
- Catálogo de casos de uso con botones «Probar» y guion de demo: `/casos`.
- Qué queda fuera del núcleo y con qué financiamiento: `/proximas-etapas`.
- Escenarios precargados por URL: `/demo/<id>` (por ejemplo `/demo/oferta-100kg`).

No hay backend: el estado vive en el navegador (`localStorage`) y el botón «Restaurar demo» vuelve al estado inicial con la fecha de hoy. Donantes y comedores no tienen cuenta; el selector de rol de la barra superior cambia lo que se puede ver y hacer.

## Desarrollo

### Observatorio de Seguridad Alimentaria y Nutricional

La rama `observatorio` incorpora una demo longitudinal con dos modalidades. **Usar únicamente con datos ficticios.** El nombre OSAN es provisional.

#### Sitio público separado

Ejecutar `npm ci` y `node scripts/build-osan.mjs` con Node.js 24. El script verifica la muestra original y genera un sitio estático en `.osan-web/out`. Publicar exclusivamente el contenido de esa carpeta en el proyecto del Observatorio. El proyecto de gestión del Banco usa otro dominio. La configuración Git de esta rama desactiva el despliegue automático de `observatorio`.

- La raíz muestra el último corte del atlas sintético de 480 comedores en el Gran Córdoba. Hay 26 indicadores. `/#historia` permite recorrer cuatro fechas, comparar o acumular observaciones. `/#cruces` relaciona resultados y contexto por comedor. `/#modelado` permite explorar [escenarios predictivos con XGBoost](docs/osan-model.md).
- La dimensión **Inseguridad alimentaria** describe restricciones simuladas de los últimos 30 días por hogar. El indicador conjunto exige ambas respuestas. No es una escala validada ni estima probabilidades. La incorporación de datos reales de KoBo queda para otra base privada.
- El perfil `/#banco-demo` agrega trayectorias individuales ficticias y revisión de faltantes. `/#ministerio` compara localidades. Los enlaces permiten combinar perfil y sección, por ejemplo `/#ministerio/historia`.
- El generador determinista está en `atlasFixture.ts`, el diccionario en `atlasSchema.ts`, las consultas en `atlasData.ts` y el catálogo cartográfico en `mapProviders.ts`. Ver [fuentes y arquitectura para la recepción de datos](docs/osan-intake.md).
- `/#muestra` conserva el análisis de la muestra original. `/#carga` permite editar esa muestra de prueba, independiente del atlas. Se aceptan hasta 60 cambios por sesión de pestaña. Se guardan en `sessionStorage` sin enviarlos al servidor. «Restaurar muestra» descarta esos cambios.
- Los tres perfiles son públicos. El generador ficticio completo se incluye en los archivos descargados por el navegador. La separación de vistas no constituye un control de acceso. La base SQLite local, las sesiones, los formularios del CRM y la API quedan fuera de la publicación.
- Antes de trabajar con registros reales se requieren identidad y permisos en servidor, tratamiento de grupos pequeños, acuerdos de uso y una base privada separada de las salidas públicas.

#### Demo local persistente

El atlas usa el mismo escenario que el sitio público. La siguiente descripción de persistencia se refiere exclusivamente a la pantalla de carga (`/observatorio#carga`).

Con Node.js 24, ejecutar `npm ci`, `npm run build` y `node scripts/open-observatory.mjs`. En Windows, con la aplicación compilada, también se puede usar `Abrir Observatorio.cmd`. La dirección es `http://127.0.0.1:3107/observatorio`. El servidor escucha solo en la interfaz local. Para detenerlo, presionar Ctrl+C en la ventana donde se inició.

| Componente | Alcance de esta versión |
|---|---|
| Datos | SQLite local. El esquema inicial se crea al abrir la base y se carga la muestra sintética v2 del 19/11/2026. Los cambios persisten en `.osan-data/demo.sqlite`, fuera de Git. |
| Historia | Siete tablas de dominio, hogar y sede por vigencia, revisiones de mediciones y encuestas, auditoría e historia reconstruida. Las altas manuales requieren fechas exactas. |
| Análisis | Base individual por fecha, fichas, coberturas, series y pares con dos eventos distintos. El CSV del corte reúne variables individuales y de contexto. El mapa usa posiciones ilustrativas independientes de los registros. |
| Carga | Medición, encuesta abreviada, cambio de hogar o sede, alta de niño y dato ambiental. Las correcciones de mediciones y encuestas conservan el evento y la revisión anterior. |
| Acceso | Sesión automática común de operador de demostración. La API requiere `OSAN_LOCAL_DEMO=1` y peticiones locales del mismo origen. La sesión no identifica personas. |
| Pendiente | Permisos institucionales, importación de archivos, coordenadas verificadas, procesamiento satelital, CRM, referencia de crecimiento validada y escala de inseguridad alimentaria. |

La muestra contiene 6 niños, 3 sedes y 6 hogares históricos. Al corte inicial hay 5 hogares vinculados. Las ventanas de 90 y 180 días y el radio de 1 km son supuestos ilustrativos. La vista histórica incorpora revisiones actuales. No reconstruye lo que el equipo sabía en el pasado.

Para volver a la muestra original sin perder las cargas, detener el servidor y mover la carpeta `.osan-data` completa a un respaldo privado fuera del repositorio. El siguiente inicio crea otra base. El botón «Restaurar demo» de la plataforma de gestión no afecta al Observatorio.

La variable `OSAN_DEMO_TEST=1` selecciona una base independiente al iniciar Next directamente. Los tests de Vitest usan almacenamiento temporal.

#### Bases reales del estudio (rama `observatorio-bases`)

`/observatorio/bases` funciona solo en el servicio local (`OSAN_LOCAL_DEMO=1`, `127.0.0.1`). Todavía no hay login: no publicar esta pantalla ni sus datos hasta contar con identidad y permisos en servidor.

- Se sube un CSV (coma o punto y coma) con columnas de latitud y longitud. El archivo original no se guarda.
- Al ingresar se descartan identificadores (correo, dirección, fecha de nacimiento, metadatos de KoBo) y texto libre, se mezclan las filas y cada vivienda se desplaza entre 200 y 300 m. Solo queda esa copia en `.osan-data/bases.sqlite`, fuera de Git.
- Las variables se agrupan por dimensión según palabras clave del encabezado (`dimensions` en `src/osan/bases.ts`), incluida Teledetección para futuras columnas satelitales.
- No hay exportación. La API entrega una variable por consulta o la ficha de un registro. Una persona con acceso al equipo igual puede leer la base local.
- La carpeta `databases/` con los archivos originales está ignorada por Git. El repositorio es público.

### Plataforma de gestión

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
