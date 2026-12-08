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
