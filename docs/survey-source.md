# Fuentes del Observatorio

El componente AtlasMap recibe puntos de la red simulada o polígonos con resultados agrupados. SurveyAtlas reutiliza el mapa, los controles por dimensión, la identidad visual y los estilos del Observatorio. Cada entrada carga una sola fuente. El compilador de la demo no lee archivos del estudio. El código de lectura del estudio no contiene registros. La lectura privada funciona con un servicio local de un uso.

## Contrato de los indicadores

El adaptador de adultos usa la clave de fuente, su versión, el indicador, la ventana y el área como clave de una celda. El diccionario conserva el concepto, la pregunta, la codificación, las columnas del formulario, la unidad de observación y el sentido de la escala. La fecha de la descarga identifica un corte. Los períodos de recuerdo no son fechas de seguimiento.

Una celda porcentual contiene recuento afirmativo, base válida y faltantes. La proporción se calcula después de seleccionar la celda. El total tiene su propia base, incluye entrevistas sin área asignada y nunca se obtiene promediando porcentajes locales. La reserva se aplica antes de entregar los datos al navegador. Una zona reservada carece de numerador y denominador. Los valores ausentes no equivalen a cero.

| Concepto | Medición del estudio de personas adultas | Límite para otras fuentes |
| --- | --- | --- |
| Acceso a alimentos | Experiencias declaradas en cada entrevista, en 12 meses o 30 días | La percepción de haber comido menos no mide el tamaño de la porción. |
| Consumo | Frecuencia declarada por grupo durante tres meses | No mide ingesta individual en gramos ni nutrientes. |
| Recursos y vivienda | Situación laboral, suficiencia percibida e indicadores del hogar | El envío no identifica un hogar único. |
| Ambiente | Experiencias declaradas, con período propio por pregunta | Los índices satelitales requieren fecha, escala, unidad y calidad del dato. |
| Políticas | Ayuda recibida y presencia declarada de programas | La existencia de un programa no acredita acceso, cobertura ni efecto. |
| Estado nutricional infantil | Sin mediciones actuales enlazables | Requiere persona, fecha, edad, técnica, unidad, referencia y permisos propios. |

## Incorporación de otra base

1. Definir responsable, finalidad, población, permisos, identificadores y controles de calidad. Mantener la fuente cruda, la vinculación y las coordenadas fuera del repositorio.
2. Versionar una tabla de correspondencias por variable. Distinguir equivalencia, aproximación y ausencia. Mantener los campos originales en custodia separada.
3. Registrar la unidad de observación, la regla de agregación y los denominadores. Introducir un tipo nuevo para mediciones continuas, recuentos o índices. El contrato porcentual actual rechaza otras unidades y fuentes.
4. Verificar el período, el territorio y los criterios de protección. No vincular por cercanía espacial ni por un código compartido entre bases. Mantener salidas separadas hasta validar la relación y su autorización.
5. Habilitar únicamente vistas que pueda sostener la nueva fuente. Historia requiere fechas comparables. Modelado requiere un resultado definido y validación independiente.

## Compilación local

Después de generar los recursos de la demo, ejecutar `node scripts/survey-map.mjs <carpeta-privada-externa>`. El compilador solo escribe la interfaz. El lector local requiere el cubo cifrado que custodia el equipo investigador. No incluir la carpeta privada en el despliegue.
## Revisión y descarga manual

El lector privado verifica la huella exacta del corte revisado antes de atender solicitudes. El botón de revisión del mapa local prepara en memoria una versión con las claves permitidas. Quedan excluidas las tablas anteriores, los identificadores de participantes y la ubicación de los hogares. La vista de revisión permite inspeccionar los datos que recibiría cada visitante. Los filtros de pantalla no limitan el contenido del archivo.

Solo tras una confirmación se descarga una copia HTML sin cifrar. La plantilla de consulta se compila por separado. Carece de controles para exportar o publicar y de acceso al lector privado. La descarga no actualiza GitHub ni Vercel. La publicación del archivo resultante exige una acción manual posterior en el proyecto independiente del Observatorio. No arrastrar carpetas de trabajo al servicio de publicación.

## Caracterización ambiental

Con aceptación específica verificable, el equipo investigador puede definir un análisis espacial dentro de su entorno de custodia. Cada indicador derivado debe identificar fuente ambiental, resolución espacial, radio y unidad, fechas y meses cubiertos, estadístico utilizado, tratamiento de nubes y cobertura válida. Un radio alrededor de una vivienda no es equivalente a un promedio departamental. El adaptador actual no recibe coordenadas de participantes ni calcula estos indicadores.
