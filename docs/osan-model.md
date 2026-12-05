# Escenarios predictivos del atlas

El atlas usa un XGBoost propio, entrenado exclusivamente en el escenario ficticio de Gran Córdoba. El usuario cambia hasta cinco variables y compara las predicciones antes y después. El modelo se ejecuta en el navegador sin enviar consultas. No se importan encuestas, pesos de otros proyectos ni datos de niños reales.

## Resultado y contexto

Cada observación representa un comedor en uno de los cuatro cortes de 2026, para todo el grupo de 2 a 17 años. El resultado es el porcentaje de niños con categoría baja o alta sobre los que tienen categoría asignada. La categoría es simulada, sin interpretación clínica.

| Entrada | Unidad y base |
| --- | --- |
| Ingresos irregulares | Porcentaje de hogares con respuesta |
| Más de tres personas por dormitorio | Porcentaje de hogares con respuesta |
| Transferencia monetaria pública recibida | Porcentaje de hogares con respuesta |
| Oferta de frutas y verduras | Locales en un radio simulado de 1 km |
| NDVI | Índice de vegetación simulado en ese radio |

Se excluyen filas sin alguno de esos valores o sin resultado. No se usan otras variables nutricionales, identificadores ni coordenadas como predictores. Las entradas y el resultado corresponden al mismo corte.

## Entrenamiento y evaluación

De 480 comedores, se reservaron los 96 cuyo código termina en 0 o en 5. Todas las fechas de un mismo comedor quedan en el mismo grupo. El generador asigna cada hogar y niño a un solo comedor. Se ajustó una regresión con pérdida cuadrática, 40 árboles de profundidad máxima 2 y parámetros fijos. Los rangos permitidos y el promedio de referencia se calcularon sólo sobre el entrenamiento.

La prueba compara el error absoluto medio en puntos porcentuales con el de predecir siempre el promedio de entrenamiento. Cada par de comedor y corte pesa igual. La evaluación cubre los pares completos y dentro de los rangos publicados. Es una prueba interna en otros comedores sintéticos de los mismos períodos. No mide pronósticos posteriores ni desempeño en otra población. Las observaciones repetidas de un mismo comedor no son independientes.

## Lectura del escenario

Sobre los comedores elegibles del corte y territorio elegidos, se calculan tres medias simples de porcentajes por comedor. Se muestran el resultado sintético, la predicción con los datos originales y la predicción luego de cambiar las entradas. Las tres usan el mismo conjunto. El resultado puede diferir del porcentaje del mapa, donde cada niño con dato pesa igual.

La diferencia compara las dos predicciones. Si un cambio supera el rango observado para esa variable, se limita al extremo correspondiente y se informa cuántos comedores tuvieron recortes. Esto no garantiza que la combinación de entradas exista en los datos. Las entradas no modificadas permanecen constantes. La precisión mostrada en pantalla no expresa incertidumbre.

El generador introduce asociaciones arbitrarias. Un escenario de mayor recepción de ayuda, por ejemplo, podría dar un porcentaje predicho mayor por las características de los hogares donde se concentra. Esto no implicaría que la ayuda perjudique a los niños. No hay identificación de efectos causales ni fundamento para seleccionar personas o asignar recursos.

## Reproducción

Usar Node.js 24, Python 3.12 y un entorno aislado. Con las dependencias del repositorio instaladas, ejecutar desde la raíz.

```sh
python -m pip install numpy==2.3.5 scipy==1.16.3 xgboost-cpu==3.1.3
python scripts/train-atlas.py
node node_modules/vitest/vitest.mjs run src/osan/atlasPredict.test.ts
```

El entrenamiento genera [atlasBooster.json](../src/osan/atlasBooster.json), con árboles, rangos, evaluación y huellas SHA-256 de la matriz sintética y de las predicciones reservadas. [Las pruebas](../src/osan/atlasPredict.test.ts) comparan cada predicción en precisión simple con la salida de XGBoost mediante esa huella. Verifican además los errores informados, la separación por comedor, los límites y el manejo de faltantes.

La vista consume [atlasPredict.ts](../src/osan/atlasPredict.ts). Un servicio futuro podría implementar esta interfaz con un modelo validado en servidor, sin distribuir registros privados ni pesos sensibles en el navegador. Mantener este ejemplo estático separado de cualquier circuito con datos reales.
