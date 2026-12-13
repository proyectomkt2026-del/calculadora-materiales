// Fracciones decimales exactas: incluso los límites de redondeo son exactos.
export class Decimal {
  constructor(n, d = 1n) {
    if (d === 0n) throw new RangeError('División por cero');
    let a = n < 0n ? -n : n;
    let b = d;
    while (b) [a, b] = [b, a % b];
    this.n = n / a;
    this.d = d / a;
  }
  add(x) { return new Decimal(this.n * x.d + x.n * this.d, this.d * x.d); }
  sub(x) { return new Decimal(this.n * x.d - x.n * this.d, this.d * x.d); }
  mul(x) { return new Decimal(this.n * x.n, this.d * x.d); }
  div(x) { return new Decimal(this.n * x.d, this.d * x.n); }
  ceil() { return new Decimal(this.n / this.d + (this.n % this.d > 0n ? 1n : 0n)); }
  number() { return Number(this.n) / Number(this.d); }
}
const zero = new Decimal(0n);
const one = new Decimal(1n);
const two = new Decimal(2n);
const hundred = new Decimal(100n);
const sum = values => values.reduce((total, value) => total.add(value), zero);
export const fmt = x => {
  const whole = x.n / x.d;
  const remainder = x.n % x.d;
  if (!remainder) return whole.toLocaleString('es-CL');
  const scale = 1000000000000n;
  const scaled = (remainder * scale * 2n + x.d) / (2n * x.d);
  if (!scaled) return whole === 0n ? '< 0,000000000001' : '≈ ' + whole.toLocaleString('es-CL');
  if (scaled === scale) return '≈ ' + (whole + 1n).toLocaleString('es-CL');
  return (remainder * scale % x.d ? '≈ ' : '') + whole.toLocaleString('es-CL') + ',' +
    String(scaled).padStart(12, '0').replace(/0+$/, '');
};

export function read(raw, label, { optional = false, allowZero = false, integer = false } = {}) {
  const value = String(raw ?? '').trim();
  if (!value && optional) return zero;
  if (!value) throw Error('Ingresa ' + label + '.');
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value) || value.length > 32)
    throw Error('Ingresa un número válido para ' + label + ', con hasta 32 caracteres y sin separador de miles.');
  const [whole, fraction = ''] = value.replace(',', '.').split('.');
  const number = new Decimal(BigInt(whole + fraction), 10n ** BigInt(fraction.length));
  if ((!allowZero && !number.n) || (integer && number.d !== 1n))
    throw Error('Ingresa ' + label + (integer ? ' como un número entero mayor que cero.' : ' mayor que cero.'));
  return number;
}

export function measure(space, mode, index = 0) {
  const name = space.name?.trim() || (mode === 'area' ? 'Espacio ' : 'Tramo ') + (index + 1);
  const area = mode !== 'linear';
  const unit = area ? 'm²' : 'ML';
  const input = (field, label, options, raw = space[field]) => {
    try { return read(raw, label, options); }
    catch (error) { error.field = field; throw error; }
  };
  const factor = space.unit === 'cm' ? hundred : one;
  const length = space.method === 'dimensions' || mode === 'linear'
    ? input('length', space.method === 'dimensions' ? 'el largo o alto' : 'la longitud').div(factor) : null;
  const width = space.method === 'dimensions' ? input('width', 'el ancho').div(factor) : null;
  const gross = width ? (area ? length.mul(width) : length.add(width).mul(two))
    : length ?? input('area', 'la superficie en m²');
  let deduction;
  let deductionFormula = '';
  let deductionField = 'deduction';
  let openingTooLarge = false;
  let cornerNotch = null;
  if (area && ['dimensions', 'corner'].includes(space.deductionMethod)) {
    deduction = zero;
    deductionField = 'deductionWidth';
    if (space.deductionHeight?.toString().trim() || space.deductionWidth?.toString().trim()) {
      const divisor = space.deductionUnit === 'cm' ? hundred : one;
      const height = input('deductionHeight', 'el alto de la abertura').div(divisor);
      const openingWidth = input('deductionWidth', 'el ancho de la abertura').div(divisor);
      deduction = height.mul(openingWidth);
      openingTooLarge = Boolean(width && (length.sub(height).n < 0n || width.sub(openingWidth).n < 0n) &&
        (width.sub(height).n < 0n || length.sub(openingWidth).n < 0n));
      if (space.deductionMethod === 'corner') {
        cornerNotch = { height, width: openingWidth };
        openingTooLarge = Boolean(!width || length.sub(height).n <= 0n || width.sub(openingWidth).n <= 0n);
      }
      deductionFormula = ' (' + fmt(height) + ' m × ' + fmt(openingWidth) + ' m)';
    }
  } else {
    deduction = input('deduction', area ? 'la superficie a descontar' : 'la longitud a descontar',
      { optional: true, allowZero: true });
    if (!area) deduction = deduction.div(factor);
  }
  const baseHeight = area && width ? input('baseHeight', 'el alto del zócalo', { optional: true, allowZero: true }).div(factor) : zero;
  if (baseHeight.sub(length ?? zero).n > 0n)
    throw Object.assign(Error('El zócalo supera la altura del muro.'), { field: 'baseHeight' });
  const coveredLength = length?.sub(baseHeight);
  if (cornerNotch && (!coveredLength || coveredLength.sub(cornerNotch.height).n <= 0n)) openingTooLarge = true;
  if (baseHeight.n) {
    const baseArea = baseHeight.mul(width);
    deduction = deduction.add(baseArea);
    deductionFormula += ' (zócalo: ' + fmt(baseHeight) + ' m × ' + fmt(width) + ' m)';
    deductionField = 'baseHeight';
  }
  if (area) for (const [i, opening] of (space.extraOpenings ?? []).entries()) {
    const field = 'opening-' + i + '-';
    if (opening.method === 'direct') {
      const area = input(field + 'area', 'los m² de la abertura ' + (i + 2), {}, opening.area);
      deduction = deduction.add(area);
      deductionFormula += ' (abertura ' + (i + 2) + ': ' + fmt(area) + ' m²)';
      deductionField = field + 'area';
      continue;
    }
    const divisor = opening.unit === 'cm' ? hundred : one;
    const height = input(field + 'height', 'el alto de la abertura ' + (i + 2), {}, opening.height).div(divisor);
    const openingWidth = input(field + 'width', 'el ancho de la abertura ' + (i + 2), {}, opening.width).div(divisor);
    if (width && (coveredLength.sub(height).n < 0n || width.sub(openingWidth).n < 0n))
      throw Object.assign(Error('Las medidas de la abertura ' + (i + 2) + ' superan las del muro a cubrir.'), { field: field + 'width' });
    deduction = deduction.add(height.mul(openingWidth));
    deductionFormula += ' (abertura ' + (i + 2) + ': ' + fmt(height) + ' m × ' + fmt(openingWidth) + ' m)';
    deductionField = field + 'width';
  }
  const net = gross.sub(deduction);
  if (net.n < 0n) {
    throw Object.assign(Error('El descuento no puede superar ' + (area ? 'la superficie' :
      'la longitud') + ' bruta (' + fmt(gross) + ' ' + unit + ').'), { field: deductionField });
  }
  if (openingTooLarge) throw Object.assign(Error('Las medidas de la abertura no caben dentro del espacio.'), { field: deductionField });
  const operation = width ? (area ? fmt(length) + ' × ' + fmt(width)
    : '(' + fmt(length) + ' + ' + fmt(width) + ') × 2') + ' = ' + fmt(gross) : fmt(gross);
  return { name, length, coveredLength, width, gross, deduction, cornerNotch, partialDeduction: deduction.sub(baseHeight.mul(width ?? zero)), net, detail: operation + ' ' + unit +
    (deduction.n ? ' − ' + fmt(deduction) + ' ' + unit + deductionFormula + ' = ' + fmt(net) + ' ' + unit : '') };
}

function calculateTurf(result, rows, product, factor) {
  const { rollWidth, rollDirection } = product;
  if (!['2', '4'].includes(rollWidth)) result.errors.rollWidth = 'Selecciona un ancho de rollo de 2 m o 4 m.';
  if (rows.some(row => !row.width)) result.errors.spaces = 'Ingresa el largo y el ancho de cada espacio para calcular las franjas de pasto.';
  if (Object.keys(result.errors).length) return;

  const width = new Decimal(BigInt(rollWidth));
  const directions = rollDirection === 'compare' ? ['length', 'width'] : [rollDirection === 'width' ? 'width' : 'length'];
  result.rollWidth = width;
  result.warnings.push('Estimación por franjas completas, sin reutilizar recortes entre espacios. Confirma el sentido de la fibra, el largo disponible y la forma de venta antes de comprar.');
  if (rows.some(row => row.net.n && row.deduction.n))
    result.warnings.push('Las aberturas parciales reducen el área neta. La estimación conserva las franjas completas porque importa la ubicación de cada abertura.');
  result.options = directions.map(orientation => {
    const alongWidth = orientation === 'width';
    const layouts = rows.map(row => {
      const cut = alongWidth ? row.width : row.length;
      const across = alongWidth ? row.length : row.width;
      const strips = row.net.n ? across.div(width).ceil() : zero;
      return { cut, across, strips, linear: strips.mul(cut),
        columns: strips.n ? (alongWidth ? one : strips) : null,
        lines: alongWidth ? strips : one,
        pieceWidth: alongWidth ? cut : width,
        pieceLength: alongWidth ? width : cut };
    });
    const base = sum(layouts.map(layout => layout.linear));
    const purchase = base.mul(factor);
    const acquired = purchase.mul(width);
    return { orientation, layouts, base, purchase, acquired, surplus: acquired.sub(result.net) };
  });
}

export function calculate({ mode, spaces, product, waste }) {
  const unit = mode === 'linear' ? 'ML' : 'm²';
  const turf = mode === 'turf';
  const entries = spaces.map((space, index) => {
    try { return { value: measure(space, turf ? 'area' : mode, index) }; }
    catch (error) { return { error: error.message, field: error.field }; }
  });
  const result = { entries, unit, turf, warnings: [], errors: {} };
  if (entries.some(entry => entry.error) || !entries.length)
    result.errors.spaces = 'Completa las medidas de todos los espacios.';
  else {
    result.gross = sum(entries.map(entry => entry.value.gross));
    result.net = sum(entries.map(entry => entry.value.net));
  }
  const validate = (key, action) => {
    try { return action(); }
    catch (error) { result.errors[key] = error.message; return null; }
  };
  const percentage = validate('waste', () => read(waste, 'el porcentaje de merma', { allowZero: true }));
  const factor = percentage?.div(hundred).add(one);
  if (turf) {
    result.percentage = percentage;
    calculateTurf(result, entries.flatMap(entry => entry.value ? [entry.value] : []), product, factor);
    return result;
  }
  const byYield = product.method === 'yield';
  const boxed = byYield || product.sale === 'box';
  const conversion = product.unit === 'cm' ? hundred : one;
  const length = byYield ? null : validate('length', () => read(product.length, mode === 'area'
    ? 'el largo o alto útil del producto' : 'la longitud de la pieza').div(conversion));
  const width = byYield || mode === 'linear' ? null
    : validate('width', () => read(product.width, 'el ancho útil instalado').div(conversion));
  const boxSize = boxed && !byYield ? validate('boxSize', () => read(product.boxSize,
    'la cantidad de unidades por caja', { integer: true })) : null;
  const coverage = byYield ? validate('coverage', () => read(product.coverage, 'el rendimiento por caja'))
    : mode === 'area' ? length && width && length.mul(width) : length;
  Object.assign(result, { boxed, byYield, coverage, percentage, boxSize, length, width });
  result.canEstimateNetBoxes = mode === 'area' && boxed && !byYield &&
    entries.some(({ value }) => value?.width && value.net.n && value.deduction.n);
  result.estimateNetBoxes = result.canEstimateNetBoxes && product.openingMethod === 'net';
  if (mode === 'area') result.warnings.push('Para rollos de ancho fijo, como algunos pastos sintéticos, revisa el ancho del rollo y la distribución de cortes antes de comprar.');
  if (Object.keys(result.errors).length) return result;

  const rows = entries.map(entry => entry.value);
  result.required = result.net.mul(factor);
  if (byYield) {
    const quotient = result.required.div(coverage);
    const purchase = quotient.ceil();
    const acquired = purchase.mul(coverage);
    if (result.gross.n !== result.net.n || result.gross.d !== result.net.d) {
      result.boxesBeforeDeduction = result.gross.mul(factor).div(coverage).ceil();
      if (result.boxesBeforeDeduction.n === purchase.n)
        result.warnings.push('El descuento reduce el material requerido, pero la cantidad de cajas se mantiene al redondear a cajas completas.');
    }
    result.options = [{ purchase, acquired, quotient, rounding: acquired.sub(result.required),
      surplus: acquired.sub(result.net) }];
    return result;
  }

  const orientations = mode === 'linear' ? [null] : product.orientation === 'compare'
    ? ['vertical', 'horizontal'] : [product.orientation || 'vertical'];
  const global = mode === 'linear' && product.linearMethod !== 'independent';
  if (mode === 'linear') result.warnings.push(global
    ? 'El cálculo global estima el aprovechamiento de los sobrantes. La distribución real por tramo puede requerir unidades adicionales.'
    : 'Cada espacio ingresado se calcula como un tramo independiente. Si hay varios tramos en un perímetro, ingrésalos por separado para estimarlos individualmente.');
  if (mode === 'area') {
    if (rows.some(row => row.width)) result.warnings.push('La cuadrícula es una estimación conservadora sin reutilización de recortes.');
    if (rows.some(row => !row.width)) result.warnings.push('Los espacios ingresados solo en m² se estiman por superficie. La distribución física no está comprobada.');
    if (result.estimateNetBoxes) result.warnings.push('Las cajas para espacios con aberturas se estiman usando sus m² netos. Verifica la posición de las aberturas y el despiece antes de vender.');
    else if (rows.some(row => row.width && row.net.n && row.deduction.n)) result.warnings.push(result.canEstimateNetBoxes
      ? 'La cuadrícula conserva las piezas del rectángulo completo. En Información del producto puedes elegir una estimación de cajas por m² netos.'
      : 'Las aberturas reducen la superficie neta. La cuadrícula conserva las piezas del rectángulo completo porque la posición de las aberturas afecta los cortes.');
    if (orientations.length === 2) result.warnings.push('Confirma qué orientaciones admite el producto antes de elegir una alternativa.');
  }
  result.options = orientations.map(orientation => {
    const pieceWidth = orientation === 'horizontal' ? length : width;
    const pieceLength = orientation === 'horizontal' ? width : length;
    const layouts = rows.map(row => {
      const useNet = result.estimateNetBoxes && Boolean(row.deduction.n);
      if (mode === 'area' && row.width && row.net.n && !useNet) {
        const columns = row.width.div(pieceWidth).ceil();
        const lines = row.length.div(pieceLength).ceil();
        return { columns, lines, pieceWidth, pieceLength, count: columns.mul(lines) };
      }
      return { count: row.net.div(coverage).ceil(), quotient: row.net.div(coverage) };
    });
    const quotient = result.net.div(coverage);
    const base = global ? quotient.ceil() : sum(layouts.map(layout => layout.count));
    const withWaste = base.mul(factor);
    const pieces = withWaste.ceil();
    const purchase = boxed ? pieces.div(boxSize).ceil() : pieces;
    const boughtPieces = boxed ? purchase.mul(boxSize) : pieces;
    const acquired = boughtPieces.mul(coverage);
    const layoutExcess = sum(layouts.map((layout, index) => layout.columns
      ? layout.count.mul(coverage).sub(rows[index].gross) : zero));
    return { orientation, layouts, global, quotient, base, withWaste, pieces, purchase, boughtPieces,
      acquired, layoutExcess, rounding: boughtPieces.sub(pieces).mul(coverage),
      surplus: acquired.sub(result.net) };
  });
  return result;
}
