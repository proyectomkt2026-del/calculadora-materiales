# Calculadora de Materiales

Herramienta interna para estimar la compra de revestimientos y materiales lineales. Los datos de cada modalidad se conservan en memoria mientras la pestaña está abierta. Al recargar se restablece el formulario.

## Ejecutar localmente

Con Python 3, en la raíz del proyecto:

```bash
python3 -m http.server 3000
```

Abre [http://localhost:3000](http://localhost:3000) en un navegador actualizado. Sirve los archivos por HTTP para que el navegador pueda cargar los módulos JavaScript.

## Publicar en GitHub Pages

1. Sube el contenido del proyecto a la rama elegida, incluyendo `.nojekyll`.
2. En GitHub, abre **Settings → Pages** y elige **Deploy from a branch**.
3. Selecciona la rama que contiene `index.html` y el directorio **/ (root)**. Guarda la configuración.
4. Abre la dirección que GitHub indica una vez publicado el sitio.

Las rutas de los archivos son relativas y funcionan bajo el subdirectorio del repositorio. Antes de publicar para uso interno, verifica quién podrá acceder al sitio según la configuración y el plan de GitHub de la organización.

## Fórmulas

Usa coma o punto para los decimales sin separador de miles. Para convertir centímetros a metros divide por 100.

| Operación | Fórmula |
| --- | --- |
| Área bruta por dimensiones | Largo o alto × ancho |
| Perímetro bruto | 2 × (largo + ancho) |
| Medida neta por espacio | Medida bruta − descuento. Usa m² para áreas y la unidad seleccionada para longitudes. |
| Medida total | Suma de las medidas de todos los espacios de la modalidad |
| Cajas por rendimiento declarado | Techo de (medida neta × factor de merma ÷ rendimiento por caja) |
| Rendimiento teórico de una pieza de superficie | Ancho útil × largo o alto útil |
| Cuadrícula vertical | Techo de (ancho del espacio ÷ ancho útil de la pieza) × techo de (largo del espacio ÷ largo útil de la pieza) |
| Cuadrícula horizontal | Misma fórmula, intercambiando los lados de la pieza |
| Superficie directa | Techo de (m² netos ÷ m² por pieza) para cada espacio sin dimensiones |
| Piezas lineales globales | Techo de (longitud neta total ÷ longitud de cada pieza) |
| Piezas lineales independientes | Suma de los techos de (longitud neta del tramo ÷ longitud de cada pieza) |
| Piezas con merma | Techo de (piezas base × factor de merma). El factor es 1 + porcentaje ÷ 100. |
| Cajas a partir de piezas | Techo de (piezas con merma ÷ unidades por caja) |
| Material adquirido | Cajas × rendimiento por caja declarado, o piezas compradas × rendimiento por pieza |
| Excedente nominal | Material adquirido − medida neta |
| Excedente por redondeo a cajas | Con rendimiento informado, adquirido − requerido con merma. Con piezas, (piezas compradas − piezas con merma) × rendimiento por pieza. |
| Material de recorte en cuadrícula | Suma de (piezas de cada cuadrícula × rendimiento por pieza − superficie bruta del rectángulo) |

El techo es el entero igual o inmediatamente superior al valor. El motor utiliza fracciones exactas con enteros `BigInt` y aplica el redondeo al calcular cantidades indivisibles. La interfaz puede abreviar decimales con el signo ≈.

Para espacios rectangulares con aberturas, la cuadrícula cubre el rectángulo bruto y el resumen muestra la medida neta. La ubicación de puertas y ventanas determina qué piezas podrían omitirse en la instalación. Para áreas directas, la estimación por espacio se suma a las cuadrículas disponibles. La comparación presenta ambas orientaciones para que la vendedora revise cuál admite el producto.

El cálculo independiente lineal trata cada registro como un tramo. Si un perímetro se instalará en segmentos separados, ingresa los segmentos efectivos como tramos directos para estimarlos individualmente. El cálculo global depende del aprovechamiento de cortes. El excedente puede incluir recortes, merma y redondeo. Los esquemas son orientativos y un rollo de ancho fijo puede exigir un despiece específico.

## Código y pruebas

- `index.html` contiene la estructura.
- `src/math.js` valida las medidas y calcula con aritmética exacta.
- `src/app.js` sincroniza el formulario, los resultados y el resumen.
- `src/ui.js` genera controles y dibuja los esquemas.
- `src/styles.css` define el diseño responsive.
- `tests/math.test.js` cubre los siete casos solicitados y validaciones adicionales.

Con Node.js 20 o superior, ejecuta `npm test`. La aplicación y sus pruebas funcionan sin instalar dependencias.

## Pasto en rollo y aberturas

En la modalidad **Pasto**, el ancho del rollo se selecciona entre 2 m y 4 m. Para cada espacio y sentido, las franjas son el techo del ancho transversal del espacio dividido por el ancho del rollo. El largo de cada corte es la dimensión paralela a la franja. La cantidad de rollo necesaria en metros lineales es la suma de los largos de todas las franjas, multiplicada por el factor de merma. Los m² de pasto equivalen a los metros lineales estimados por el ancho del rollo. Confirma el largo disponible, el sentido de la fibra y el formato de venta con el proveedor.

Para descontar una abertura, ingresa su área en m² o su alto y ancho en metros o centímetros. El área descontada es el producto de ambas dimensiones convertidas a metros. Para cuadrículas y pasto, las aberturas parciales reducen los m² netos y se conservan las piezas o franjas del rectángulo completo. Un espacio completamente descontado aporta cero piezas o franjas.

Al calcular por rendimiento de caja, el resultado usa siempre la medida neta. Si se aplicó un descuento, el resultado muestra también cuántas cajas se habrían requerido sin él. Ambas cantidades pueden coincidir por el redondeo a cajas completas.

Para productos de superficie vendidos por caja a partir de las dimensiones de las piezas, los espacios rectangulares con aberturas parciales permiten elegir **Estimar con los m² netos**. Para esos espacios, la cantidad teórica de piezas se obtiene redondeando hacia arriba los m² netos divididos por el rendimiento por pieza. Los demás espacios conservan su método de cálculo. La cuadrícula completa es la opción inicial. Revisa el despiece real antes de vender con base en la estimación por m² netos.
