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
