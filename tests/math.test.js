import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, fmt, measure } from '../src/math.js';

const rect = (length, width, extra = {}) => ({ method: 'dimensions', length, width, unit: 'm', ...extra });
const area = area => ({ method: 'direct', area });
const line = (length, unit = 'm') => ({ method: 'direct', length, unit });
const box = coverage => ({ method: 'yield', coverage });
const piece = (length, extra = {}) => ({ method: 'dimensions', length, unit: 'cm', sale: 'unit', ...extra });
const calc = (mode, spaces, product, waste = '0') => calculate({ mode, spaces, product, waste });
const equivalent = (values, expected) => assert.deepEqual(values.map(fmt), expected);

test('1. Piso para múltiples habitaciones', () => {
  const result = calc('area', [rect(2, 2), rect(4, 4), rect(7, 5), rect(1, 5)], box('2,56'));
  const [p] = result.options;
  equivalent([result.net, p.purchase, p.acquired, p.surplus], ['60', '24', '61,44', '1,44']);
});
test('2. Piso con merma', () => {
  const result = calc('area', [area(60)], box('2.56'), '5');
  equivalent([result.required, result.options[0].purchase, result.options[0].acquired], ['63', '25', '64']);
});
test('3. Cornisas de 240 cm', () => {
  equivalent([calc('linear', [line(60)], piece(240)).options[0].purchase], ['25']);
});
test('4. Wall panel por filas y columnas, con comparación', () => {
  const result = calc('area', [rect('2,30', 13)], piece(240, { width: 21, orientation: 'compare' }));
  const [v, h] = result.options;
  equivalent([result.net, v.purchase, v.layouts[0].columns, v.layouts[0].lines, h.purchase], ['29,9', '62', '62', '1', '66']);
});
test('5. Producto por caja a partir de piezas', () => {
  const result = calc('area', [rect(4, 5)], piece(50, { width: 50, sale: 'box', boxSize: 10 }));
  const [p] = result.options;
  equivalent([result.coverage, p.pieces, p.purchase, p.boughtPieces], ['0,25', '80', '8', '80']);
});
test('6. Perímetro de habitación con descuento', () => {
  const result = calc('linear', [rect(4, 5, { deduction: '0,90' })], piece(240));
  equivalent([result.gross, result.net, result.options[0].purchase], ['18', '17,1', '8']);
  assert.match(result.warnings[0], /tramo puede requerir/);
});
test('7. Superficie sin información del producto', () => {
  for (const [product, field] of [[box(''), 'coverage'], [piece(''), 'length']]) {
    const result = calc('area', [area(60)], product);
    equivalent([result.net], ['60']);
    assert.match(result.errors[field], /Ingresa/);
    assert.equal(result.options, undefined);
  }
});
test('Aberturas, dimensiones en cm y espacios mixtos', () => {
  const result = calc('area', [rect(230, 1300, { unit: 'cm', deduction: '2,2' }), area('0,5')], piece(240, { width: 21 }));
  equivalent([result.net, result.options[0].layouts[0].count, result.options[0].purchase], ['28,2', '62', '63']);
  assert.ok(result.warnings.some(warning => warning.includes('aberturas')));
});
test('Separar tramos evita reutilizar sobrantes', () => {
  const spaces = [line(120, 'cm'), line('1,2')];
  equivalent([calc('linear', spaces, piece(240)).options[0].purchase,
    calc('linear', spaces, piece(240, { linearMethod: 'independent' })).options[0].purchase], ['1', '2']);
});
test('Redondeo exacto cerca de límites', () => {
  equivalent([calc('area', [area('0,3')], box('0,1')).options[0].purchase,
    calc('area', [area('0,30000000000000000001')], box('0,1')).options[0].purchase], ['3', '4']);
});
test('Valida cantidades, rendimiento, unidades por caja, merma y descuentos', () => {
  for (const value of [0, -1, '1e4', 'Infinity', 'NaN', '1.000,2']) assert.equal(calc('area', [area(1)], box(value)).options, undefined);
  for (const value of [0, -10, '1,5']) assert.equal(calc('linear', [line(1)], piece(240, { sale: 'box', boxSize: value })).options, undefined);
  assert.equal(calc('area', [area(1)], box(1), '-1').options, undefined);
  assert.equal(calc('area', [rect(-1, 1)], box(1)).options, undefined);
  assert.throws(() => measure({ ...line(100, 'cm'), deduction: 110 }, 'linear'), /descuento/);
  assert.throws(() => measure({ ...area(1), deduction: 2 }, 'area'), /descuento/);
  equivalent([measure({ ...line(100, 'cm'), deduction: 90 }, 'linear').net], ['0,1']);
});
test('Aplica merma a piezas antes de convertir a cajas', () => {
  const result = calc('area', [rect(1, 1)], piece(50, { width: 50, sale: 'box', boxSize: 4 }), '5');
  const [p] = result.options;
  equivalent([p.pieces, p.purchase, p.rounding], ['5', '2', '0,75']);
});

test('Descuento por alto y ancho en cm equivale al mismo descuento en m²', () => {
  const opening = { deductionMethod: 'dimensions', deductionHeight: '210', deductionWidth: '90', deductionUnit: 'cm' };
  const dimensions = calc('area', [rect(4, 3, opening)], box(1));
  const direct = calc('area', [{ ...area(12), deduction: '1,89' }], box(1));
  equivalent([dimensions.entries[0].value.deduction, dimensions.net, direct.net], ['1,89', '10,11', '10,11']);
  const incomplete = calc('area', [rect(4, 3, { ...opening, deductionWidth: '' })], box(1));
  assert.equal(incomplete.entries[0].field, 'deductionWidth');
  assert.equal(incomplete.options, undefined);
  const oversized = calc('area', [rect(1, 1, opening)], box(1));
  assert.match(oversized.entries[0].error, /no puede superar/);
  const empty = calc('area', [rect(4, 3, { deductionMethod: 'dimensions' })], box(1));
  equivalent([empty.net], ['12']);
});

test('Un espacio rectangular totalmente descontado requiere cero piezas', () => {
  const result = calc('area', [rect(2, 2, { deductionMethod: 'dimensions', deductionHeight: 2, deductionWidth: 2 })],
    piece(100, { width: 100 }));
  equivalent([result.net, result.options[0].purchase], ['0', '0']);
});

test('Pasto de 2 m o 4 m: calcula franjas y compara sentidos sin largo de rollo', () => {
  const patio = rect(5, 3);
  const narrow = calc('turf', [patio], { rollWidth: '2', rollDirection: 'compare' });
  const wide = calc('turf', [patio], { rollWidth: '4', rollDirection: 'compare' });
  equivalent(narrow.options.map(option => option.purchase), ['10', '9']);
  equivalent(wide.options.map(option => option.purchase), ['5', '6']);
  equivalent([wide.options[0].layouts[0].strips, wide.options[0].layouts[0].cut, wide.options[0].acquired], ['1', '5', '20']);
});

test('Pasto: merma sobre los metros de rollo, aberturas y campos obligatorios', () => {
  const patio = rect(5, 3, { deductionMethod: 'dimensions', deductionHeight: 1, deductionWidth: 2 });
  const result = calc('turf', [patio, rect(2, 2)], { rollWidth: '2' }, '5');
  equivalent([result.net, result.options[0].base, result.options[0].purchase, result.options[0].acquired],
    ['17', '12', '12,6', '25,2']);
  assert.match(result.warnings.join(' '), /largo disponible/);
  assert.equal(calc('turf', [patio], {}).options, undefined);
  assert.equal(calc('turf', [area(12)], { rollWidth: '2' }).options, undefined);
});

test('Cajas por rendimiento usan el área neta y explican si el descuento no cambia la compra', () => {
  const reduced = calc('area', [rect(4, 3, { deduction: '2,1' })], box(2));
  equivalent([reduced.net, reduced.boxesBeforeDeduction, reduced.options[0].purchase], ['9,9', '6', '5']);
  const unchanged = calc('area', [rect(4, 3, { deduction: '1,9' })], box(2));
  equivalent([unchanged.net, unchanged.boxesBeforeDeduction, unchanged.options[0].purchase], ['10,1', '6', '6']);
  assert.ok(unchanged.warnings.some(warning => warning.includes('al redondear a cajas completas')));
});

test('Las cajas por dimensiones tienen una estimación opcional por m² netos en espacios con aberturas', () => {
  const spaces = [rect(4, 3, { deductionMethod: 'dimensions', deductionHeight: '2', deductionWidth: '1,5' }), rect('1,1', '1,1')];
  const product = piece(100, { width: 100, sale: 'box', boxSize: 5 });
  const grid = calc('area', spaces, product);
  const net = calc('area', spaces, { ...product, openingMethod: 'net' });
  assert.equal(grid.canEstimateNetBoxes, true);
  equivalent([grid.options[0].purchase, net.options[0].purchase, net.net], ['4', '3', '10,21']);
  equivalent(net.options[0].layouts.map(layout => layout.count), ['9', '4']);
  assert.equal(net.options[0].layouts[0].columns, undefined);
  assert.ok(net.options[0].layouts[1].columns);
  assert.match(net.warnings.join(' '), /posición de las aberturas/);
  const units = calc('area', spaces, { ...product, sale: 'unit', openingMethod: 'net' });
  assert.equal(units.canEstimateNetBoxes, false);
  equivalent([units.options[0].purchase], ['16']);
});

import { calculateProduct, formatCLP, quoteTotal, suggestedWaste } from '../src/quote.js';
const quote = (type, spaces, product, waste, prices) => calculateProduct({ type, spaces, product, waste, prices });
const byBox = coverage => ({ method: 'yield', yieldUnit: 'box', coverage });
const byPiece = coverage => ({ method: 'yield', yieldUnit: 'piece', coverage });
const option = result => {
  assert.deepEqual(result.errors, []);
  assert.ok(result.options.length);
  return result.options[0];
};

test('Piso obligatorio: 3,5 × 4,2 y 2,2 m² por caja', () => {
  const result = quote('floor', [rect('3,5', '4,2')], byBox('2,2'));
  equivalent([result.percentage, option(result).purchase], ['10', '8']);
});
test('Piso diagonal y espina sugieren 15%; una merma editada se mantiene', () => {
  assert.equal(suggestedWaste('floor', 'herringbone'), 15);
  const p = { ...byBox('2,2'), installation: 'diagonal' };
  equivalent([quote('floor', [area('4,4')], p).percentage, option(quote('floor', [area('4,4')], p, '0')).purchase], ['15', '2']);
});
test('Piso: espuma, guardapolvo sin puertas y perfiles por puerta', () => {
  const p = { ...byBox(2), doorsWidth: 2, skirtingPiece: '2,4', doors: 3, accessories: { foam: true, skirting: true, transition: true } };
  const result = quote('floor', [rect(4, 3, { deduction: 2 })], p);
  equivalent(option(result).accessories.map(a => a.quantity), ['10', '6', '3']);
  assert.match(quote('floor', [rect(4, 3)], { ...p, doorsWidth: 15 }).errors[0], /supera el perímetro/);
});
test('Baldosa usa área neta y merma antes de redondear', () => {
  const result = quote('tile', [rect('1,1', '1,1')], piece(50, { width: 50 }));
  equivalent([option(result).purchase, result.percentage], ['6', '5']);
});
test('Baldosa por pieza o en caja; descuento total pide cero', () => {
  const p = { ...byPiece('0,25'), sale: 'box', boxSize: 4 };
  equivalent([option(quote('tile', [area(2)], p, 0)).purchase,
    option(quote('tile', [{ ...area(2), deduction: 2 }], p)).purchase], ['2', '0']);
});
test('Deck de tablas aplica 10% a la cuadrícula y calcula listones y clips', () => {
  const p = piece(240, { width: 20, spacing: '0,4', clipsRate: 30, accessories: { clips: true } });
  const result = option(quote('deck', [rect('4,8', 2)], p));
  equivalent([result.purchase, ...result.accessories.map(a => a.quantity)], ['22', '26', '288']);
});
test('Deck de tablas acepta separación en cm y valida el cero', () => {
  const p = piece(100, { width: 20, spacing: 50, spacingUnit: 'cm' });
  equivalent(option(quote('deck', [rect(1, 1)], p, 0)).accessories.map(a => a.quantity), ['3']);
  assert.match(quote('deck', [rect(1, 1)], { ...p, spacing: 0 }).errors[0], /mayor que cero/);
});
test('Panel obligatorio: 3 m de ancho por 2,4 m de alto, 16 × 290 cm', () => {
  const result = option(quote('panel', [rect('2,4', 3)], piece(290, { width: 16 }), 0));
  equivalent([result.purchase], ['19']);
  assert.equal(result.joins, false);
});
test('Panel: 5% una sola vez, comparación de sentidos y requisito de unión', () => {
  const result = quote('panel', [rect(3, 2)], piece(290, { width: 50, orientation: 'compare' }));
  equivalent([result.percentage, ...result.options.map(x => x.purchase)], ['5', '9', '7']);
  assert.ok(result.options.every(x => x.joins));
});
test('Panel: aberturas completas y terminaciones por longitud', () => {
  const p = piece(290, { width: 16, finishingLength: '4,1', finishingPiece: '2', accessories: { finishing: true } });
  const result = option(quote('panel', [rect(3, 2, { deduction: 6 })], p, 0));
  equivalent([result.purchase, result.accessories[0].quantity], ['0', '3']);
});
test('Piedras y cerámicos: caja por rendimiento y descuento', () => {
  const result = quote('ceramic', [rect(3, 2, { deduction: 2 })], byBox('2,2'));
  equivalent([result.net, option(result).purchase], ['4', '2']);
});
test('Piedra por pieza y esquinero sobre un límite exacto', () => {
  const p = { ...byPiece('0,5'), cornersLength: '4,01', cornersPiece: 200, cornersUnit: 'cm', accessories: { corners: true } };
  const result = option(quote('ceramic', [area(1)], p, 0));
  equivalent([result.purchase, result.accessories[0].quantity], ['2', '3']);
});
test('Cerco: tablas en cuadrícula y postes separados', () => {
  const p = piece(200, { width: 20, spacing: 2 });
  const result = quote('fence', [rect(4, '1,2')], p);
  equivalent([result.net, option(result).purchase, result.options[0].accessories[0].quantity], ['4', '13', '3']);
});
test('Cerco: un tramo corto requiere dos postes; altura cero no se acepta', () => {
  const p = piece(200, { width: 20, spacing: 2 });
  equivalent(option(quote('fence', [rect('0,5', '0,2')], p, 0)).accessories.map(x => x.quantity), ['2']);
  assert.ok(quote('fence', [rect(1, 0)], p).errors.length);
});
test('Lineal obligatorio: 12 ML, pieza de 2,4 m y 4 esquinas', () => {
  const result = quote('linear', [line(12)], { ...piece(240), cornerCount: 4 });
  equivalent([result.percentage, option(result).purchase], ['10', '10']);
});
test('Lineal con merma antes del techo y tramos independientes', () => {
  const spaces = [line(90, 'cm'), line('0.9')];
  const p = byPiece('2,4');
  equivalent([option(quote('linear', spaces, p)).purchase,
    option(quote('linear', spaces, { ...p, linearMethod: 'independent' })).purchase], ['1', '2']);
});
test('Lineal valida esquinas enteras y descuentos', () => {
  assert.match(quote('linear', [line(12)], { ...piece(240), cornerCount: '0,5' }).errors[0], /entero/);
  const result = quote('linear', [{ ...line(200, 'cm'), deduction: 200 }], piece(240));
  equivalent([option(result).purchase], ['0']);
});
test('Pasto obligatorio: 5 × 7, franjas de 4 m a lo largo de 7 m', () => {
  const result = quote('turf', [rect(7, 5)], { maxRoll: 10 }, 0);
  const a = option(result);
  equivalent([a.layouts[0].strips, a.purchase, a.acquired, a.accessories[0].quantity], ['2', '14', '56', '7']);
  assert.equal(result.options.length, 6);
});
test('Pasto mixto compara anchos y divide por el largo máximo', () => {
  const result = quote('turf', [rect(7, 5)], { maxRoll: 300, rollUnit: 'cm' }, 0);
  const a = result.options.find(x => x.recommended);
  equivalent([a.acquired, result.options[0].layouts[0].segments, result.options[0].layouts[0].last], ['40', '3', '1']);
  const mixed = result.options.find(x => x.widthMode === 'mixed' && x.direction === 'length');
  equivalent([mixed.ml4, mixed.ml2, mixed.acquired], ['7', '7', '42']);
});
test('Pasto: ancho múltiplo exacto, merma sin redondeo y largo máximo obligatorio', () => {
  const result = quote('turf', [rect('2,1', 4)], { maxRoll: 3 });
  equivalent([result.percentage, option(result).purchase, result.options[0].layouts[0].segments], ['5', '2,205', '1']);
  assert.match(quote('turf', [rect(2, 4)], { maxRoll: 0 }).errors[0], /mayor que cero/);
});
test('Separador obligatorio: vano 2 m, piezas 10 cm y espacio 5 cm', () => {
  equivalent([option(quote('divider', [line(2)], { width: 10, gap: 5, unit: 'cm' })).purchase], ['14']);
});
test('Separador: separación cero permitida y múltiplo exacto', () => {
  equivalent([option(quote('divider', [line(120, 'cm')], { width: 10, gap: 0, unit: 'cm' })).purchase], ['12']);
});
test('Separador rechaza piezas de ancho cero y separación negativa', () => {
  for (const p of [{ width: 0, gap: 5 }, { width: 10, gap: -5 }])
    assert.ok(quote('divider', [line(2)], p).errors.length);
});
test('Precios CLP con IVA y subtotal general cuando faltan precios', () => {
  const floor = option(quote('floor', [area(2)], { ...byBox(2), accessories: { foam: true } }, 0,
    { product: 10000, foam: 500 }));
  const tile = option(quote('tile', [area(1)], byPiece(1), 0, { product: 2500 }));
  assert.equal(formatCLP(floor.total), '$13.090');
  assert.equal(formatCLP(quoteTotal([floor, tile]).total), '$16.065');
  assert.equal(quoteTotal([floor, null]).partial, true);
});
test('Medidas atípicas emiten avisos y mantienen el cálculo', () => {
  const areaResult = quote('floor', [area(201)], byBox(6));
  option(areaResult);
  assert.equal(areaResult.warnings.length, 2);
  const pieceResult = quote('panel', [rect(3, 2)], piece(700, { width: 10, sale: 'box', boxSize: 51 }));
  option(pieceResult);
  assert.ok(pieceResult.warnings.some(x => x.includes('50 unidades')));
  assert.ok(pieceResult.warnings.some(x => x.includes('más de 6 m')));
});

test('Una abertura con un lado mayor que el espacio queda marcada', () => {
  const result = quote('panel', [rect(2, 2, { deductionMethod: 'dimensions', deductionHeight: 3, deductionWidth: '0,5' })],
    piece(240, { width: 30 }));
  assert.match(result.entries[0].error, /no caben/);
});

test('Panel conserva el aviso de unión al estimar cajas por m² netos', () => {
  const wall = rect(3, 2, { deduction: 1 });
  const product = piece(250, { width: 25, sale: 'box', boxSize: 5, openingMethod: 'net' });
  const result = option(quote('panel', [wall], product, 0));
  equivalent([result.purchase], ['2']);
  assert.equal(result.joins, true);
});

test('PDF 1: living-comedor, guardapolvos y muro de TV', () => {
  const floor = option(quote('floor', [rect('6,40', '4,20')], {
    ...byBox('1,90'), accessories: { skirting: true }, doorsWidth: '1,80', skirtingPiece: '2,40'
  }, 10));
  const wall = option(quote('panel', [rect('2,35', '3,60')], piece(240, { width: 16 }), 0));
  equivalent([floor.purchase, floor.accessories[0].quantity, wall.purchase], ['16', '9', '23']);
});

test('PDF 2: dos muros UV y paquetes de PVC con puerta y ventana', () => {
  const uv = option(quote('panel', [rect('2,40', '1,20'), rect('2,40', '0,90')], piece(244, { width: 122 }), 0));
  const pvc = quote('panel', [rect('2,35', '4,80', {
    deductionMethod: 'dimensions', deductionHeight: '0,60', deductionWidth: '0,80',
    extraOpenings: [{ height: '210', width: '75', unit: 'cm' }]
  })], piece(240, { width: 40, sale: 'box', boxSize: 10, openingMethod: 'net' }), 8);
  equivalent([uv.purchase, pvc.net, option(pvc).purchase], ['2', '9,225', '2']);
  assert.match(pvc.options[0].steps.join(' '), /11 piezas con merma/);
});

test('PDF 3: muro con banqueta parcial, planchas y perfiles separados', () => {
  const wall = rect('2,40', '5,80', { deductionMethod: 'corner', deductionHeight: '0,50', deductionWidth: '1,80' });
  const result = quote('panel', [wall], piece(240, {
    width: 120, accessories: { joining: true, finishing: true },
    joiningPiece: '2,40', finishingPiece: '2,40'
  }), 0);
  equivalent([result.net, option(result).purchase, ...result.options[0].accessories.map(x => x.quantity)],
    ['13,02', '5', '4', '7']);
});

test('PDF 4: siding horizontal por área neta total y perfiles de las tres caras', () => {
  const result = quote('panel', [
    rect('2,60', '5,20', { deductionMethod: 'dimensions', deductionHeight: '1,50', deductionWidth: '2,00' }),
    rect('2,60', '3,80'),
    rect('2,60', '3,80', { deduction: '1' })
  ], piece(380, {
    width: 38, orientation: 'horizontal', openingMethod: 'net',
    accessories: { starter: true, end: true, corners: true },
    starterPiece: 3, endPiece: 3, cornersLength: '5,20', cornersPiece: 3
  }), 12);
  equivalent([result.net, option(result).purchase, ...result.options[0].accessories.map(x => x.quantity)],
    ['29,28', '23', '5', '5', '2']);
  assert.match(result.options[0].steps.join(' '), /29,28 ÷ 1,444/);
});

test('PDF 5: cuatro partidas, con altura neta ajustada por zócalo de ancho completo', () => {
  const floor = option(quote('floor', [rect('8,50', 5)], byBox('1,90'), 10));
  const wall = option(quote('panel', [rect('2,40', '4,50')], piece(240, { width: 16 }), 0));
  const bamboo = option(quote('panel', [rect('2,40', '3,60')], piece(240, { width: 120 }), 0));
  const kitchen = quote('panel', Array.from({ length: 2 }, () => rect('2,60', '2,40', { baseHeight: '0,20' })),
    piece(244, { width: 122 }), 0);
  equivalent([floor.purchase, wall.purchase, bamboo.purchase, option(kitchen).purchase, kitchen.net],
    ['25', '29', '3', '4', '11,52']);
  assert.equal(kitchen.options[0].joins, false);
});

test('Aberturas múltiples y zócalo validan campos pendientes y exceso de área', () => {
  const fixtures = [
    [rect(2, 2, { baseHeight: 3 }), /zócalo supera/],
    [rect(2, 2, { extraOpenings: [{ height: 1 }] }), /ancho de la abertura/],
    [rect(2, 2, { deduction: 3, extraOpenings: [{ height: 1, width: 2 }] }), /descuento no puede superar/]
  ];
  for (const [space, error] of fixtures)
    assert.match(quote('panel', [space], piece(240, { width: 120 }), 0).entries[0].error, error);
});

test('KIP 1–3: descuento, redondeo al final, merma y eliminación de una abertura', () => {
  const material = byBox('2,5');
  const space = { ...area(20), deduction: 2, extraOpenings: [{ method: 'direct', area: 1 }] };
  const calc = (data, waste = 0) => quote('surface', [data], material, waste);
  equivalent([option(calc(area(20))).purchase], ['8']);
  equivalent([calc(space).net, option(calc(space)).purchase], ['17', '7']);
  const same = option(calc({ ...area(20), deduction: '0,8' }));
  equivalent([same.boxComparison.required, same.purchase], ['19,2', '8']);
  assert.match(same.boxComparison.reason, /7 cajas solo cubren 17,5 m²/);
  const waste = option(calc(space, 10));
  equivalent([waste.boxComparison.required, waste.purchase], ['18,7', '8']);
  equivalent([option(calc({ ...space, extraOpenings: [] }, 10)).boxComparison.required], ['19,8']);
});

test('KIP 4: distribución de paneles y estimación por el área descontada', () => {
  const panel = piece(240, { width: 21, confirmLayout: true, usefulWidthConfirmed: true });
  const grid = option(quote('surface', [rect('2,30', 13)], panel, 0));
  const net = option(quote('surface', [rect('2,30', 13, { deduction: 2 })], { ...panel, openingMethod: 'net' }, 0));
  equivalent([grid.purchase, net.purchase], ['62', '56']);
  assert.equal(grid.method, 'Distribución por piezas');
  assert.equal(net.estimated, true);
  assert.match(net.warnings.join(' '), /Revisa el despiece/);
});

test('KIP 5: cielo requiere uniones en ambos sentidos y bloquea la compra', () => {
  const p = piece(385, { width: 20, orientation: 'compare', seams: 'no', confirmLayout: true });
  const result = quote('surface', [rect(5, 5)], p, 0);
  assert.equal(result.options.length, 2);
  assert.ok(result.options.every(alternative => alternative.blocked && alternative.joins));
  assert.ok(result.options.every(alternative => alternative.warnings.some(w => /vertical como horizontal/.test(w))));
});

test('KIP 6: tiras en centímetros y aprovechamiento de cortes', () => {
  const p = { ...byPiece(240), coverageUnit: 'cm', quick: true };
  const spaces = [4, 3, 4, 3].map(value => line(value));
  equivalent([option(quote('linear', [line(60)], p, 0)).purchase,
    option(quote('linear', spaces, p, 0)).purchase,
    option(quote('linear', spaces, { ...p, linearMethod: 'independent' }, 0)).purchase], ['25', '6', '8']);
});

test('KIP pasto: solo 4 m de stock, sentido fijo o comparado, y juntas', () => {
  const p = { maxRoll: 10, rollWidths: ['4'], fiber: 'length', seams: 'yes' };
  const terrain = [rect('5,50', 6)];
  const single = quote('turf', terrain, p, 0);
  assert.equal(single.options.length, 1);
  const result = quote('turf', terrain, { ...p, fiber: 'compare' }, 0);
  assert.deepEqual(result.options.map(o => o.widthMode), ['4', '4']);
  const [long, across] = result.options;
  equivalent([long.layouts[0].strips, long.layouts[0].cut, long.purchase, long.acquired], ['2', '5,5', '11', '44']);
  equivalent([across.purchase, across.acquired], ['12', '48']);
  assert.equal(long.layouts[0].strips.n - 1n, 1n);
  const byArea = quote('turf', [area(33)], {}, 0);
  equivalent([byArea.areaReference], ['33']);
  assert.deepEqual(byArea.errors, []);
  assert.deepEqual(byArea.options, []);
  const withWaste = quote('turf', [{ ...area(33), deduction: 3 }], {}, 10);
  equivalent([withWaste.net, withWaste.areaReference], ['30', '33']);
  assert.deepEqual(withWaste.options, []);
  const mixed = quote('turf', [rect(2, 3), area(33)], p, 0);
  equivalent([mixed.areaReference], ['39']);
  assert.deepEqual(mixed.options, []);
  assert.ok(option(quote('turf', terrain, { ...p, seams: '' }, 0)).blocked);
  const short = option(quote('turf', terrain, { ...p, maxRoll: 5, seams: '' }, 0));
  assert.ok(short.blocked);
  assert.match(short.warnings.join(' '), /excede el largo máximo/);
});

test('KIP valida medidas pendientes, cero y aberturas que superan el espacio', () => {
  assert.ok(quote('surface', [rect('', 5)], byBox(2), 0).errors.length);
  assert.match(quote('surface', [area(20)], byBox(0), 0).errors[0], /mayor que cero/);
  assert.match(quote('surface', [{ ...area(20), deduction: 21 }], byBox(2), 0).entries[0].error, /no puede superar/);
});

test('KIP separa el formato de venta del rendimiento informado', () => {
  const unit = option(quote('surface', [area(9)], { ...byPiece('0,5'), sale: 'unit' }, 0));
  const box = option(quote('surface', [area(9)], { ...byPiece('0,5'), sale: 'box', boxSize: 5 }, 0));
  const yieldBox = option(quote('surface', [area(9)], { ...byBox('2,5'), sale: 'box' }, 0));
  equivalent([unit.purchase, box.purchase, box.piecesRequired, box.piecesPacked, yieldBox.purchase],
    ['18', '4', '18', '20', '4']);
  assert.equal(unit.unit, 'unidades');
  assert.equal(box.unit, 'cajas');
  assert.match(quote('surface', [area(9)], { ...byPiece('0,5'), sale: 'box' }, 0).errors[0], /unidades por caja/);
});

test('KIP vende tiras sueltas o cajas completas de tiras', () => {
  const p = { ...byPiece(240), coverageUnit: 'cm', quick: true };
  const loose = option(quote('linear', [line(60)], p, 0));
  const boxed = option(quote('linear', [line(60)], { ...p, sale: 'box', boxSize: 10 }, 0));
  assert.equal(loose.unit, 'tiras');
  assert.equal(boxed.unit, 'cajas');
  equivalent([loose.purchase, boxed.purchase, boxed.piecesPacked], ['25', '3', '30']);
});
