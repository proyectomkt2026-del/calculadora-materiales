# Calculadora de Materiales

Herramienta de cotización para una tienda de pisos y revestimientos. Se ejecuta en el navegador y mantiene los productos en memoria mientras la pestaña está abierta.

- [Guía de uso para las vendedoras](GUIA-VENDEDORAS.md)
- [Ejercicios de práctica y resultados](EJERCICIOS.md)
- [Auditoría de la versión anterior](AUDITORIA.md)
- [Sitio publicado](https://proyectomkt2026-del.github.io/calculadora-materiales/)

## Ejecutar y probar

En la raíz del repositorio, ejecuta `python3 -m http.server 3000` y abre [http://localhost:3000](http://localhost:3000). Para ejecutar las pruebas usa `npm test` con Node.js 20 o superior. El proyecto no requiere instalar dependencias.

## Publicar

En **Settings → Pages**, selecciona **Deploy from a branch**, rama `main`, carpeta **/ (root)**. El sitio estático usa rutas relativas y conserva `.nojekyll`.

## Implementación

- `src/math.js` contiene las fracciones exactas, el análisis de medidas y la API anterior cubierta por las pruebas de regresión.
- `src/quote.js` define los tipos, calcula cantidades y precios con IVA y compara alternativas.
- `src/app.js` sincroniza el formulario, las alternativas seleccionadas, los resultados y la cotización.
- `src/ui.js` genera los controles y esquemas. `src/styles.css` define el diseño adaptable.
- `tests/math.test.js` cubre los casos originales, las fórmulas por tipo y los casos límite.

## Criterios de cálculo

- Las medidas se convierten a metros antes de operar. Los descuentos se restan por espacio. Los espacios de superficie con solo m² y los productos con solo rendimiento usan un cálculo teórico. Cuando hay lados medidos y una cuadrícula, sus filas y columnas se redondean por separado y la merma se aplica una vez. Las aberturas parciales conservan la cuadrícula; para paneles se puede elegir una estimación por los m² netos totales.
- En lineales, el cálculo global redondea tras aplicar el factor de merma a la suma de las longitudes. El independiente aplica el mismo factor y redondea por tramo. Las esquinas se suman una vez.
- En pasto, la alternativa mixta usa franjas de 4 m y añade una de 2 m si el resto es mayor que cero y hasta 2 m. Para un resto mayor se añade otra franja de 4 m. Ante empate de área se marca la primera alternativa mínima. Los cortes se informan con el largo máximo disponible; la cinta de la fórmula cubre las uniones longitudinales. La merma agrega metraje y se informa aparte del corte base.
- El precio del material se ingresa por unidad comercial. Para pasto se ingresa por m² de rollo. Los cálculos mantienen fracciones exactas y el IVA se aplica al subtotal neto. Los totales se muestran al peso más cercano. Un total parcial incluye el IVA de los ítems con precio informado.
