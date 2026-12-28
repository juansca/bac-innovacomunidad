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

El Observatorio es abierto y ficticio, salvo la sección «Estudio» (`/observatorio#bases`), que muestra las bases reales y pide iniciar sesión. Los datos están cifrados en Postgres (Supabase) y solo los lee el servidor. La demo ficticia local (`/api/osan`) sigue siendo solo local.

Son tres piezas separadas, en pantalla y en el servidor:

| Pieza | En pantalla | API | Código |
| --- | --- | --- | --- |
| Sesión: quién sos | Botón «Ingresar» del encabezado | `/api/osan/session` | `src/osan/session.tsx`, `src/osan/access.ts` |
| Usuarios y permisos | Página `/observatorio#usuarios`, con el botón «Usuarios» del encabezado, visible solo con el permiso | `/api/osan/users`, `/api/osan/log` | `src/osan/UsersView.tsx`, `src/osan/audit.ts` |
| Datos: ver y cargar bases | Sección «Estudio» | `/api/osan/bases` | `src/osan/BasesView.tsx`, `src/osan/bases.ts` |

Qué puede hacer cada rol está en un solo lugar, `src/osan/permissions.ts`. El servidor lo aplica en cada pedido y las pantallas leen la misma tabla para decidir qué mostrar:

| Permiso | Qué habilita | Roles |
| --- | --- | --- |
| `consultar` | Ver las bases reales | `lector`, `admin` |
| `cargar` | Subir y quitar bases | `admin` |
| `administrar` | Dar y quitar accesos, leer el registro | `admin` |

**Acceso**

- **Por invitación.** No hay registro. Un admin carga el correo en «Dar acceso» y recibe un enlace de un solo uso, que entrega por un canal privado. Con ese enlace la persona elige su contraseña. El enlace vence según la configuración de Supabase (una hora por defecto).
- **Segundo factor obligatorio.** En el primer ingreso la página muestra un código QR. Se escanea con una app de autenticación (Google Authenticator, Authy, 1Password u otra) y se ingresan los 6 dígitos. Desde entonces cada ingreso pide contraseña y código. El servidor no entrega datos a una sesión sin segundo factor.
- **Celular perdido o contraseña olvidada.** Lo resuelve un admin: vuelve a cargar el correo en «Dar acceso», en «Usuarios y permisos». El enlace nuevo borra el segundo factor anterior y la persona elige contraseña y enrola otra vez. Si el único admin pierde el acceso, repetir el comando de puesta en marcha con su correo.
- **Roles.** `lector` solo consulta. `admin` además sube y quita bases, da y quita accesos y lee el registro. Los accesos se gestionan en «Usuarios y permisos», que solo ve quien tiene el permiso `administrar`. «Quitar acceso» borra la cuenta y corta la sesión en el momento. Un admin no puede quitarse a sí mismo.
- **Sesiones cortas.** La sesión termina 8 horas después del ingreso (`SESSION_HOURS` en `src/osan/access.ts`).
- **Comprobación en el servidor.** Sesión, segundo factor y permiso se verifican en cada pedido (`guarded` en `src/osan/access.ts`). Sin sesión o sin segundo factor la API responde 401. Quien no tiene el permiso recibe 403, aunque llegue a la dirección de la página. El navegador nunca habla con Supabase y las cookies de sesión no son legibles desde JavaScript.
- **Registro de accesos.** La tabla `osan_audit` guarda quién y cuándo ingresó, consultó una variable o una ficha, subió o quitó una base y dio o quitó un acceso. Anota la posición de la variable o del registro, nunca etiquetas ni valores. Solo se agregan filas y solo se leen con el permiso `administrar`, desde «Usuarios y permisos».

**Datos**

- Se sube un CSV (coma o punto y coma, hasta 4 MB) con columnas de latitud y longitud. El archivo original no se guarda.
- Al ingresar se descartan identificadores (correo, dirección, fecha de nacimiento, metadatos de KoBo) y texto libre, se mezclan las filas y cada vivienda se desplaza entre 200 y 300 m. Solo queda esa copia.
- **Cifrado antes de guardar.** Las coordenadas y los valores de cada registro, y las etiquetas de las variables, se cifran en el servidor con AES-256-GCM y un IV aleatorio por fila. Postgres solo recibe texto cifrado. Quedan en claro el nombre de la base, las cantidades, las fechas y el registro de accesos. El descifrado ocurre en memoria, después de verificar sesión y rol.
- **La clave no está en Supabase ni en el repositorio.** Vive en la variable de entorno `OSAN_DATA_KEY` del proyecto de Vercel. **Perder la clave es perder los datos: no hay forma de recuperarlos.** Guardar una copia en un gestor de contraseñas de la organización.
- **Rotación.** `OSAN_DATA_KEY` admite varias claves separadas por coma, cada una como `versión:clave`. La primera cifra lo nuevo y todas descifran, y cada fila guarda su versión. Para rotar, anteponer una clave nueva (`2:…,1:…`), volver a subir las bases y recién entonces retirar la anterior.
- **Tablas.** `supabase/osan.sql` crea `osan_bases`, `osan_points`, `osan_members` y `osan_audit` con seguridad por filas activada, sin políticas y sin permisos para los roles `anon` y `authenticated` de la API de Supabase. La conexión a Postgres verifica el certificado del servidor contra la CA de Supabase (`supabase/connection.mjs`).
- Las variables se agrupan por dimensión según palabras clave del encabezado (`dimensions` en `src/osan/bases.ts`), incluida Teledetección para futuras columnas satelitales.
- **Vista pública.** Nada se publica por defecto. Un administrador marca, base por base, las variables que se ven sin iniciar sesión (`published` en `osan_bases`; queda en el registro de accesos). En la vista pública cada punto se corre otra vez, en dirección al azar y hasta la distancia a su cuarto registro más cercano, con un tope de 600 m: pocos metros donde hay muchos registros, hasta 600 m donde hay pocos (`blur` en `src/osan/publicStudyService.ts`). El corrimiento sale de `OSAN_DATA_KEY`, así que es siempre el mismo.
- **Atlas simulado.** Por defecto el Observatorio muestra el Atlas de datos simulados, y la vista pública (`/observatorio/vista-publica`) dibuja las bases publicadas sobre él rotulando qué es simulado y qué es real. Un administrador puede quitarlo (`osan_settings`, fila `atlas`): entonces `/observatorio` muestra solo las bases publicadas, sin Historia, Cruces ni Modelado, y conserva Estudio, Usuarios e Ingresar.
- No hay exportación. La API entrega una variable por consulta o la ficha de un registro, nunca la tabla completa.
- La carpeta `databases/` con los archivos originales está ignorada por Git. El repositorio es público.

**Puesta en marcha, una sola vez**

```bash
printf '1:%s' "$(openssl rand -base64 32)" | vercel env add OSAN_DATA_KEY production   # repetir para preview y development, con el mismo valor
vercel env pull .env.local
node --env-file=.env.local scripts/osan-admin.mjs persona@ejemplo.org https://sitio
```

`vercel.json` hace que Vercel construya la aplicación con Next.js y ejecute las funciones en São Paulo (`gru1`), junto a la base. El último comando crea las tablas y muestra el enlace del primer admin. `vercel env pull` reemplaza `.env.local`: la clave debe estar cargada en Vercel antes, igual en todos los entornos, porque comparten la misma base. En Supabase conviene además desactivar el registro público (Authentication → Sign In / Providers → «Allow new users to sign up»). Aunque quede activo, una cuenta sin fila en `osan_members` no accede a nada. Los tests usan Postgres en memoria (PGlite) y no tocan Supabase.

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
