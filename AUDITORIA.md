# Auditoría previa a los cambios

Revisión del commit `d1336f0`. Se leyó el HTML, los tres módulos JavaScript, el CSS, las pruebas y la documentación. `npm test` pasó las 18 pruebas existentes. Las líneas se refieren a ese commit.

| Archivo y línea | Caso que lo reproduce | Esperado | Obtenido |
|---|---|---|---|
| src/app.js:14–16 | Abrir y calcular piso recto o panel | Sugerir 10% para piso recto y 5% para panel | 0% en cualquier modalidad |
| src/math.js:196–211 | Baldosas de 0,5 × 0,5 m en 1,1 × 1,1 m, 5% | Techo de 1,21 × 1,05 ÷ 0,25 = 6 unidades | Cuadrícula 3 × 3 y luego merma: 10 unidades |
| src/math.js:206–211 | Lineal de 1,8 m, pieza de 2,4 m y 10% | Techo de 1,98 ÷ 2,4 = 1 unidad | 2 unidades por redondear a una pieza antes de aplicar merma |
| src/math.js:91–118 | Pasto de 5 × 7 m con franjas de 7 m y rollo de 3 m de largo máximo | Cortes de 3 + 3 + 1 m y comparación automática de anchos y sentidos | Un corte de 7 m por franja. Solo se calcula el ancho seleccionado |
| src/math.js:39–45, 56–83 | Medida cero, 210 cm × 90 cm, coma o punto, descuento superior al área | Rechazar el cero en dimensiones y descuentos excesivos; aceptar ambos decimales; convertir antes de multiplicar | Correcto. Conservar esta validación |
| src/math.js:65–83 | Muro de 2 × 2 m y abertura de 3 × 0,5 m | Avisar que un lado de la abertura excede el muro | Acepta 1,5 m² porque valida únicamente el área |
| src/math.js:147–157 | Ingresar rendimiento conocido de 0,25 m² por baldosa | Calcular con cobertura por pieza | El rendimiento ingresado directamente se trata siempre como rendimiento por caja |
| src/math.js:137–157 | Ingresar 6 m² por caja, pieza de 7 m, 51 unidades por caja o 201 m² | Avisar sin bloquear | Acepta los valores sin aviso |
| src/styles.css:117–137; src/app.js:390–405 | Teléfono estrecho y portapapeles bloqueado | Formulario en una columna y alternativa de copia manual | El CSS apila las columnas. El texto queda seleccionable normalmente, pero el método alternativo puede lanzar una excepción e impedir el aviso de copia manual |
| index.html:25–48; src/app.js:232–309 | Cotizar dos productos con accesorios y precios | Cantidades por producto y total general con IVA | Un resultado activo. Faltan accesorios, precios y total de cotización |
