# Observatorio · Territorio y futura recepción de datos

## Qué representa el atlas

Los 480 comedores son el tamaño elegido para la simulación. Los puntos, las familias, los niños, las categorías nutricionales y los indicadores son ficticios. Las imágenes y calles del mapa sirven de referencia visual. Los valores ambientales de la demo se generan sin extraer mediciones de esas imágenes.

La [Fundación Banco de Alimentos Córdoba](https://bancodealimentoscba.org.ar/) menciona espacios en barrio Parque Norte y en la localidad de Monte Cristo. En [otra nota institucional](https://bancodealimentoscba.org.ar/ecogas-se-sumo-a-navidad-compartida/) menciona a Alberdi, Villa Páez y Marechal como zonas de atención de un merendero. La [Municipalidad de Córdoba](https://cordoba.gob.ar/apoyado-por-el-municipio-la-cocina-escuela-solidaria-del-banco-de-alimentos-de-cordoba-capacita-a-comedores-y-merenderos/) describe un radio de referencia de 50 km en diciembre de 2025.

El generador usa los [centroides de cinco localidades de GeoRef](https://apis.datos.gob.ar/georef/api/localidades?id=1401401003,14021290,1402115002,14105190,14147210), redondeados a tres decimales. Distribuye puntos alrededor de Córdoba Capital, Monte Cristo, La Calera, Malagueño y Villa Allende con cantidades y distancias arbitrarias. Las etiquetas de localidad indican el centro de referencia. Los puntos pueden quedar fuera de los límites municipales.

Estas fuentes dan contexto regional. No permiten verificar un padrón de 480 comedores ni asignar una sede real a un marcador. Evitar interpretar los colores como resultados de un barrio.

## Recepción de mediciones

El [contrato de entrada](../src/osan/intake.ts) y sus [pruebas](../src/osan/intake.test.ts) funcionan con un formulario ficticio y un depósito temporal en memoria. No hay conexión a formularios, credenciales, recursos de AWS, sincronización activa ni escritura en el atlas. Este módulo debe permanecer fuera del sitio público.

1. Un adaptador de servidor convierte cada respuesta autorizada a un formato común. El contrato de prueba admite sólo códigos sintéticos, un formulario y una versión. Rechaza campos adicionales, incluidas direcciones, correos y coordenadas.
2. La fecha de medición se conserva aunque el envío llegue días después. El servidor asigna el momento de recepción en UTC. Se valida el día local de Córdoba, el peso en kg, la longitud o talla en cm y la posición. Los límites son controles técnicos de la demo. Una medición ausente conserva el motivo. Nunca se reemplaza por cero.
3. La interfaz `IntakeInbox` comprueba el vínculo niño–comedor a la fecha de campo y recibe la revisión en una sola operación. La clave combina proveedor, formulario y respuesta. Un reintento idéntico devuelve `duplicate`. Una corrección válida agrega una revisión consecutiva y conserva la anterior.
4. Una respuesta sin vínculo devuelve `unlinked`. Dos respuestas distintas para el mismo niño y día, un cambio de identidad o una revisión fuera de secuencia requieren conciliación. Una medición recibida (`staged`) queda pendiente de revisión. No genera por sí sola una clasificación nutricional ni se publica.

## Conectores previstos

| Origen | Trabajo del adaptador |
| --- | --- |
| [KoboCollect](https://support.kobotoolbox.org/data_collection_kobocollect.html) | Descargar el formulario antes del trabajo de campo. La aplicación permite completar y dejar envíos en espera hasta recuperar conexión. El adaptador recibiría las respuestas sincronizadas en KoboToolbox y resolvería las ediciones del mismo envío. |
| [Google Forms](https://developers.google.com/workspace/forms/api/reference/rest/v1/forms.responses) | Leer respuestas autorizadas por `formId` y `responseId`. Conservar `lastSubmittedTime` para detectar reenvíos. Mapear por ID de pregunta y versión del instrumento. No se presupone captura sin conexión por esta vía. |

La revisión interna se asignaría al conciliar la versión de origen y el contenido. El orden de llegada puede diferir del orden de edición. El servidor debe guardar la correspondencia entre claves externas e internas y separar los datos identificatorios. Una versión de formulario desconocida debe esperar revisión antes de entrar al sistema. No registrar cuerpos completos de respuestas en los logs.

## Separación de responsabilidades

| Unidad | Datos y vínculo temporal |
| --- | --- |
| Niño | Mediciones por fecha. Un eventual resultado nutricional derivado requiere protocolo validado, variables de referencia y versión del cálculo. |
| Hogar | Encuesta socioeconómica y acceso a políticas por período. Registrar la vigencia de los vínculos con los niños. |
| Comedor | Prestaciones y entorno alimentario por fecha. Mantener identificadores estables y períodos de pertenencia, incluso ante un traslado. |
| Área geográfica | Indicadores ambientales por área y período, con producto, resolución, método de extracción, fecha y calidad. |

Cada nueva unidad requiere su propio contrato. El cubo analítico combinaría observaciones vigentes para cada corte. Sus denominadores deben evitar duplicar hogares o comedores al vincularlos con varios niños. Las asociaciones descriptivas de una simulación no prueban efectos causales.

## Paso a un servidor propio

Una opción en AWS sería ejecutar los adaptadores en un servicio privado, usar una cola para reintentos y reemplazar el depósito en memoria por PostgreSQL con PostGIS. La base debe garantizar transacciones y unicidad entre procesos. El mapa consumiría únicamente una API de consulta agregada, independiente del proveedor de infraestructura.

Antes de habilitar datos reales se necesitan acuerdos de uso y resguardo específicos para infancias, controles de acceso en el servidor, trazabilidad, cifrado y plazos de conservación. La vista interna exigiría usuarios con permisos. Para el público, preparar agregados protegidos y evaluar la posibilidad de identificar personas al combinar filtros, mapas y sucesivos cortes. Mantener la demo aislada tanto del CRM como del circuito privado.
