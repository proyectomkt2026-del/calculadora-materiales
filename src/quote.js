import { Decimal, fmt, measure, read } from './math.js';

const d = n => new Decimal(BigInt(n));
const zero = d(0);
const one = d(1);
const hundred = d(100);
const sum = values => values.reduce((total, value) => total.add(value), zero);
const greater = (a, b) => a.sub(b).n > 0n;
const amount = (n, unit) => fmt(n) + ' ' + unit;
const rate = n => one.add(n.div(hundred));
const metres = (value, label, unit, options) => read(value, label, options).div(unit === 'cm' ? hundred : one);
const times = (a, b, result, unit) => fmt(a) + ' × ' + fmt(b) + ' = ' + amount(result, unit);
const ceiling = (a, b, result) => 'techo(' + fmt(a) + ' ÷ ' + fmt(b) + ') = ' + fmt(result);

export const types = {
  surface: { name: 'Superficie', waste: 0, geometry: 'area' },
  floor: { name: 'Piso', waste: 10, geometry: 'area' },
  tile: { name: 'Baldosa deck', waste: 5, geometry: 'area' },
  deck: { name: 'Deck de tablas', waste: 10, geometry: 'rectangle' },
  panel: { name: 'Paneles de muro y cielo', waste: 5, geometry: 'area' },
  ceramic: { name: 'Piedras y cerámicos', waste: 10, geometry: 'area' },
  fence: { name: 'Cerco', waste: 5, geometry: 'rectangle' },
  linear: { name: 'Lineales', waste: 10, geometry: 'linear' },
  turf: { name: 'Pasto sintético', waste: 5, geometry: 'rectangle' },
  divider: { name: 'Separador de ambientes', waste: 0, geometry: 'width' }
};
export function suggestedWaste(type, installation) {
  return type === 'floor' && ['diagonal', 'herringbone'].includes(installation) ? 15 : types[type].waste;
}

export const orientations = { vertical: 'Vertical', horizontal: 'Horizontal',
  length: 'A lo largo', width: 'A lo ancho', '4': 'Solo 4 m', '2': 'Solo 2 m', mixed: '4 m + 2 m' };

function packaging(quantity, p, coverage, directBox = false) {
  const pack = p.sale === 'box' && !directBox;
  const boxSize = pack ? read(p.boxSize, 'las unidades por caja', { integer: true }) : one;
  const purchase = pack ? quantity.div(boxSize).ceil() : quantity;
  const acquired = purchase.mul(boxSize).mul(coverage);
  const steps = pack ? [ceiling(quantity, boxSize, purchase) + ' cajas'] : [];
  return { purchase, acquired, boxSize, unit: pack || directBox ? 'cajas' : 'unidades', steps,
    ...(pack ? { piecesRequired: quantity, piecesPacked: purchase.mul(boxSize) } : {}) };
}

function coverageOf(p, geometry) {
  if (p.method === 'yield') {
    const box = p.yieldUnit === 'box';
    return { coverage: geometry === 'linear' ? metres(p.coverage, 'el largo de la tira', p.coverageUnit) : read(p.coverage, box ? 'el rendimiento por caja' : 'el rendimiento por pieza'), directBox: box };
  }
  const length = metres(p.length, 'el largo de la pieza', p.unit);
  const width = geometry === 'linear' ? null : metres(p.width, 'el ancho útil de la pieza', p.unit);
  return { length, width, coverage: width ? width.mul(length) : length, directBox: false };
}

function addAccessory(option, id, name, quantity, unit, operation) {
  option.accessories.push({ id, name, quantity, unit });
  option.steps.push(name + ': ' + operation);
}

function accessoriesFor(type, option, rows, net, p) {
  const enabled = id => p.accessories?.[id];
  const linearAccessory = (id, name, suggested = null) => {
    if (!enabled(id)) return;
    const length = suggested && !String(p[id + 'Length'] ?? '').trim() ? suggested : read(p[id + 'Length'], 'los ML de ' + name.toLowerCase(), { allowZero: true });
    const piece = metres(p[id + 'Piece'], 'el largo de la pieza de ' + name.toLowerCase(), p[id + 'Unit']);
    const count = length.div(piece).ceil();
    addAccessory(option, id, name, count, 'unidades', ceiling(length, piece, count));
  };
  if (type === 'floor') {
    if (enabled('foam')) addAccessory(option, 'foam', 'Espuma niveladora', net, 'm²', amount(net, 'm² netos'));
    if (enabled('skirting')) {
      const usingDimensions = rows.every(row => row.width);
      const perimeter = p.perimeter?.trim()
        ? read(p.perimeter, 'el perímetro total')
        : usingDimensions ? sum(rows.map(row => row.width.add(row.length).mul(d(2))))
          : read('', 'el perímetro total en ML');
      const doors = read(p.doorsWidth, 'el ancho total de puertas', { optional: true, allowZero: true });
      if (greater(doors, perimeter)) throw Error('El ancho total de puertas supera el perímetro.');
      const piece = metres(p.skirtingPiece, 'el largo del guardapolvo', p.skirtingUnit);
      const required = perimeter.sub(doors).mul(rate(d(10)));
      addAccessory(option, 'skirting', 'Guardapolvo', required.div(piece).ceil(), 'unidades',
        '(' + fmt(perimeter) + ' − ' + fmt(doors) + ') × 1,10 = ' + amount(required, 'ML') +
        '. ' + ceiling(required, piece, required.div(piece).ceil()));
    }
    if (enabled('transition')) {
      const doors = read(p.doors, 'la cantidad de puertas', { allowZero: true, integer: true });
      addAccessory(option, 'transition', 'Perfiles de transición', doors, 'unidades', fmt(doors) + ' puertas × 1');
    }
  }
  if (type === 'panel') {
    const covered = rows.filter(row => row.net.n);
    const rectangular = covered.every(row => row.width);
    const span = rectangular ? sum(covered.map(row => row.width)) : null;
    const hasOtherOpenings = covered.some(row => row.partialDeduction.n &&
      (!row.cornerNotch || row.partialDeduction.sub(row.cornerNotch.width.mul(row.cornerNotch.height)).n));
    const perimeter = rectangular && !hasOtherOpenings
      ? sum(covered.map(row => row.width.add(row.coveredLength).mul(d(2)))) : null;
    const vertical = option.orientation === 'vertical' && option.layouts.length === covered.length &&
      option.layouts.every(layout => layout.lines.n === 1n);
    const joints = vertical && !hasOtherOpenings ? sum(option.layouts.map(({ row, columns, pieceWidth }) => {
      const full = columns.sub(one);
      const notch = row.cornerNotch;
      if (!notch) return full.mul(row.coveredLength);
      const shortened = columns.sub(row.width.sub(notch.width).div(pieceWidth).ceil());
      return full.mul(row.coveredLength).sub(shortened.mul(notch.height));
    })) : null;
    linearAccessory('joining', 'Perfiles de unión', joints);
    linearAccessory('finishing', 'Terminaciones', perimeter);
    linearAccessory('starter', 'Perfiles de inicio', span);
    linearAccessory('end', 'Perfiles de término', span);
  }
  if (type === 'panel' || type === 'ceramic') linearAccessory('corners', 'Esquineros');
  if (type === 'deck') {
    const spacing = metres(p.spacing, 'la separación entre listones', p.spacingUnit);
    const lengths = rows.map(row => row.net.n ? row.length.div(spacing).ceil().add(one).mul(row.width) : zero);
    addAccessory(option, 'joists', 'Listones', sum(lengths), 'ML', rows.map((row, i) => row.name + ' (' +
      (row.net.n ? '(techo(' + fmt(row.length) + ' ÷ ' + fmt(spacing) + ') + 1) × ' + fmt(row.width) : '0') +
      ' = ' + amount(lengths[i], 'ML') + ')').join(' + '));
    if (enabled('clips')) {
      const density = read(p.clipsRate, 'los clips por m²');
      const count = net.mul(density).ceil();
      addAccessory(option, 'clips', 'Clips', count, 'unidades', 'techo(' + fmt(net) + ' × ' + fmt(density) + ') = ' + fmt(count));
    }
  }
  if (type === 'fence') {
    const spacing = metres(p.spacing, 'la separación entre postes', p.spacingUnit);
    const counts = rows.map(row => row.length.div(spacing).ceil().add(one));
    addAccessory(option, 'posts', 'Postes', sum(counts), 'unidades', rows.map((row, i) => row.name +
      ' (techo(' + fmt(row.length) + ' ÷ ' + fmt(spacing) + ') + 1 = ' + fmt(counts[i]) + ')').join(' + '));
  }
}

function standardOptions(type, p, rows, net, factor, warnings) {
  const linear = type === 'linear';
  const panel = type === 'panel' || (type === 'surface' && p.method === 'dimensions');
  const { coverage, length, width, directBox } = coverageOf(p, linear ? 'linear' : 'area');
  const byGrid = (panel || ['deck', 'fence'].includes(type)) && Boolean(width);
  const netOpenings = panel && p.openingMethod === 'net';
  if (type === 'floor' && !directBox && p.sale !== 'box') throw Error('Indica el rendimiento por caja o las unidades por caja.');
  if (directBox && greater(coverage, d(5))) warnings.push('El rendimiento supera los 5 m² por caja. Revisa el dato.');
  if ((length && greater(length, d(6))) || (width && greater(width, d(6))) || (linear && greater(coverage, d(6))))
    warnings.push('Una pieza mide más de 6 m. Revisa la unidad ingresada.');
  if (byGrid && rows.some(row => !row.width)) warnings.push('Los espacios sin dimensiones se estiman por m² netos. Para calcular la cuadrícula, ingresa sus lados.');
  if (byGrid && rows.some(row => row.width && row.net.n && row.partialDeduction.n))
    warnings.push(netOpenings ? 'La cantidad de paneles se estima por los m² netos totales. Revisa el despiece antes de vender.'
      : 'La cuadrícula conserva el rectángulo en espacios con aberturas parciales. Revisa dónde quedan los cortes.');
  if (panel && !byGrid) warnings.push('El rendimiento da una estimación por superficie. Ingresa las dimensiones de la pieza para comprobar la cuadrícula y las uniones.');
  if (linear && p.linearMethod !== 'independent' && rows.length > 1)
    warnings.push('El cálculo global supone que puedes aprovechar sobrantes entre tramos.');

  const directions = panel && byGrid
    ? (p.orientation === 'compare' ? ['vertical', 'horizontal'] : [p.orientation || 'vertical']) : [''];
  return directions.map((orientation, index) => {
    const steps = [];
    let count;
    let joins = false;
    let endJoins = false;
    const layouts = [];
    if (linear) {
      const corners = read(p.cornerCount, 'la cantidad de esquinas', { optional: true, allowZero: true, integer: true });
      const lengths = p.linearMethod === 'independent' ? rows.map(row => row.net) : [net];
      const counts = lengths.map(value => value.mul(factor).div(coverage).ceil());
      steps.push(...lengths.map((value, i) => (p.linearMethod === 'independent' ? rows[i].name : 'Longitud total') +
        ': techo(' + fmt(value) + ' × ' + fmt(factor) + ' ÷ ' + fmt(coverage) + ') = ' + fmt(counts[i])));
      count = sum(counts).add(corners);
      steps.push(fmt(sum(counts)) + ' + ' + fmt(corners) + ' por esquinas = ' + amount(count, 'unidades'));
    } else if (byGrid) {
      const pieceWidth = orientation === 'horizontal' ? length : width;
      const pieceLength = orientation === 'horizontal' ? width : length;
      let grid = zero;
      let direct = zero;
      for (const row of rows) {
        if (panel && row.width && row.net.n) {
          if (greater(row.coveredLength, pieceLength)) joins = true;
          if (greater(orientation === 'horizontal' ? row.width : row.coveredLength, length)) endJoins = true;
        }
        if (row.width && row.net.n && !netOpenings) {
          const columns = row.width.div(pieceWidth).ceil();
          const lines = row.coveredLength.div(pieceLength).ceil();
          const base = columns.mul(lines);
          grid = grid.add(base);
          layouts.push({ row: { ...row, length: row.coveredLength }, columns, lines, pieceWidth, pieceLength });
          steps.push(row.name + ': ' + ceiling(row.width, pieceWidth, columns) + ' columnas y ' +
            ceiling(row.coveredLength, pieceLength, lines) + ' filas. ' + times(columns, lines, base, 'piezas base'));
        } else if (!row.width || netOpenings) direct = direct.add(row.net);
      }
      count = grid.add(direct.div(coverage)).mul(factor).ceil();
      steps.push('techo((' + fmt(grid) + ' + ' + fmt(direct) + ' ÷ ' + fmt(coverage) + ') × ' + fmt(factor) + ') = ' +
        amount(count, 'piezas con merma'));
    } else {
      count = net.mul(factor).div(coverage).ceil();
      steps.push('techo(' + fmt(net) + ' × ' + fmt(factor) + ' ÷ ' + fmt(coverage) + ') = ' +
        amount(count, directBox ? 'cajas' : 'unidades'));
    }
    const packaged = packaging(count, p, coverage, directBox);
    let boxComparison;
    if (!linear && (directBox || (!byGrid && p.sale === 'box'))) {
      const boxCoverage = coverage.mul(packaged.boxSize);
      const before = sum(rows.map(row => row.gross)).mul(factor).div(boxCoverage).ceil();
      const required = net.mul(factor);
      const reason = before.n === packaged.purchase.n && rows.some(row => row.deduction.n) && packaged.purchase.n
        ? amount(packaged.purchase.sub(one), packaged.purchase.n === 2n ? 'caja' : 'cajas') +
          (packaged.purchase.n === 2n ? ' solo cubre ' : ' solo cubren ') + amount(packaged.purchase.sub(one).mul(boxCoverage), 'm²') +
          '. Se necesitan ' + amount(required, 'm²') + ' con la merma aplicada.' : '';
      boxComparison = { before, after: packaged.purchase, reason, required };
      steps.push('Sin descuento: ' + amount(before, 'cajas') + ' / Con descuento: ' + amount(packaged.purchase, 'cajas'));
    }
    if (!index && (greater(packaged.boxSize, d(50)))) warnings.push('Ingresaste más de 50 unidades por caja. Revisa el dato.');
    if (!index && !linear && !directBox && p.sale === 'box' && greater(coverage.mul(packaged.boxSize), d(5)))
      warnings.push('El rendimiento calculado supera los 5 m² por caja. Revisa las medidas y las unidades por caja.');
    const option = { ...packaged, orientation, joins: p.confirmLayout ? endJoins : joins, layouts, boxComparison,
      method: linear ? (p.linearMethod === 'independent' ? 'Por tramo independiente' : 'Global con aprovechamiento de cortes')
        : byGrid && !netOpenings && layouts.length ? 'Distribución por piezas' : 'Estimación por m² netos',
      accessories: [], warnings: [], steps: [...steps, ...packaged.steps] };
    if (linear && p.quick && option.unit === 'unidades') option.unit = 'tiras';
    if (panel && p.confirmLayout) {
      option.estimated = netOpenings || !p.usefulWidthConfirmed || rows.some(row => !row.width);
      if (!p.usefulWidthConfirmed) option.warnings.push('Confirma el ancho útil de la pieza y el sentido de instalación antes de vender.');
      if (netOpenings || rows.some(row => row.partialDeduction.n))
        option.warnings.push(netOpenings ? 'Estimación por m² netos. El área descontada no confirma qué piezas se pueden ahorrar. Revisa el despiece.'
          : 'La abertura baja los m² netos. Sin su posición no se puede asegurar que libere una pieza completa.');
      if (byGrid && rows.some(row => row.width && row.net.n && greater(row.width, length) && greater(row.coveredLength, length)))
        option.warnings.push('Las medidas requieren uniones tanto en sentido vertical como horizontal.');
      if (endJoins) {
        option.warnings.push(p.seams === 'yes' ? 'Requiere unión de piezas en el sentido elegido.'
          : p.seams === 'no' ? 'Requiere unión de piezas y este producto no admite uniones.'
            : 'Requiere unión de piezas. Confirma si el producto las admite.');
        option.blocked = p.seams !== 'yes';
      }
    }
    accessoriesFor(type, option, rows, net, p);
    return option;
  });
}

function turfOptions(rows, p, factor, warnings) {
  const restricted = Array.isArray(p.rollWidths);
  if (rows.some(row => !row.width || !row.length)) throw Error('Ingresa largo y ancho del terreno. Los m² por sí solos no permiten calcular los cortes.');
  const modes = restricted ? ['4', '2', 'mixed'].filter(mode => mode === 'mixed'
    ? p.rollWidths.includes('2') && p.rollWidths.includes('4') : p.rollWidths.includes(mode)) : ['4', '2', 'mixed'];
  if (!modes.length) throw Error('Selecciona al menos un ancho de rollo disponible.');
  if (restricted && !['length', 'width', 'compare'].includes(p.fiber)) throw Error('Indica el sentido de las fibras.');
  const directions = !restricted || p.fiber === 'compare' ? ['length', 'width'] : [p.fiber];
  const max = metres(p.maxRoll, 'el largo máximo del rollo', p.rollUnit);
  if (rows.some(row => row.net.n && row.deduction.n)) warnings.push('Las aberturas parciales mantienen las franjas completas. Revisa su ubicación antes de vender.');
  const options = [];
  for (const direction of directions) {
    for (const widthMode of modes) {
      const layouts = rows.map(row => {
        const cut = direction === 'length' ? row.length : row.width;
        const across = direction === 'length' ? row.width : row.length;
        let wide = zero;
        let narrow = zero;
        if (row.net.n && widthMode === '4') wide = across.div(d(4)).ceil();
        if (row.net.n && widthMode === '2') narrow = across.div(d(2)).ceil();
        if (row.net.n && widthMode === 'mixed') {
          const quotient = across.div(d(4));
          wide = new Decimal(quotient.n / quotient.d);
          const rest = across.sub(wide.mul(d(4)));
          if (greater(rest, d(2))) wide = wide.add(one);
          else if (rest.n) narrow = one;
        }
        const strips = wide.add(narrow);
        const segments = strips.n ? cut.div(max).ceil() : zero;
        const last = segments.n ? cut.sub(max.mul(segments.sub(one))) : zero;
        const tape = strips.n ? strips.sub(one).mul(cut) : zero;
        return { row, cut, across, wide, narrow, strips, segments, last, tape };
      });
      const ml4 = sum(layouts.map(x => x.wide.mul(x.cut))).mul(factor);
      const ml2 = sum(layouts.map(x => x.narrow.mul(x.cut))).mul(factor);
      const acquired = ml4.mul(d(4)).add(ml2.mul(d(2)));
      const tape = sum(layouts.map(x => x.tape));
      const option = { direction, widthMode, layouts, ml4, ml2, max, acquired, purchase: ml4.add(ml2), unit: 'ML',
        accessories: [], steps: layouts.map(x => x.row.name + ': ' + amount(x.across, 'm transversales') +
          ' → ' + fmt(x.wide) + ' franjas de 4 m y ' + fmt(x.narrow) + ' de 2 m. ' +
          (x.strips.n ? ceiling(x.cut, max, x.segments) + ' cortes por franja (' +
            fmt(x.segments.sub(one)) + ' × ' + amount(max, 'm') + ' + ' + amount(x.last, 'm') + ')' : 'Sin cortes')) };
      option.steps.push('ML de 4 m = suma de sus cortes × ' + fmt(factor) + ' = ' + fmt(ml4) +
        '. ML de 2 m = suma de sus cortes × ' + fmt(factor) + ' = ' + fmt(ml2));
      option.steps.push(fmt(ml4) + ' × 4 + ' + fmt(ml2) + ' × 2 = ' + amount(acquired, 'm²'));
      addAccessory(option, 'tape', 'Cinta de unión', tape, 'ML', layouts.map(x =>
        x.row.name + ' (' + (x.strips.n ? '(' + fmt(x.strips) + ' − 1) × ' + fmt(x.cut) : '0') +
        ' = ' + amount(x.tape, 'ML') + ')').join(' + '));
      option.method = 'Por franjas, sin reutilizar recortes';
      option.warnings = [];
      const transverse = layouts.some(layout => greater(layout.segments, one));
      const lateral = layouts.some(layout => greater(layout.strips, one));
      if (restricted && (transverse || lateral) && p.seams !== 'yes') {
        option.blocked = true;
        option.warnings.push(p.seams === 'no' ? 'El montaje necesita uniones y la instalación no las admite.'
          : 'Confirma que la instalación admite las uniones antes de cotizar.');
      }
      if (transverse) option.warnings.push('El corte excede el largo máximo del rollo. Valida los empalmes transversales antes de cotizar.');
      options.push(option);
    }
  }
  const allowed = options.filter(option => !option.blocked);
  const best = allowed.reduce((selected, option) => !selected || greater(selected.acquired, option.acquired) ? option : selected, null);
  if (best) best.recommended = true;
  if (options.some(option => option.layouts.some(layout => greater(layout.segments, one))))
    warnings.push('Algunas franjas necesitan cortes adicionales por el largo máximo del rollo. Confirma la cinta extra para las uniones transversales.');
  return options;
}

export function formatCLP(value) {
  const rounded = value.add(new Decimal(1n, 2n));
  return '$' + (rounded.n / rounded.d).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function priceOption(option, prices, type) {
  const entries = [{ id: 'product', quantity: type === 'turf' ? option.acquired : option.purchase }, ...option.accessories];
  const pricesSet = entries.filter(entry => String(prices[entry.id] ?? '').trim());
  if (!pricesSet.length) return;
  option.pricePartial = pricesSet.length < entries.filter(entry => entry.quantity.n || pricesSet.includes(entry)).length;
  const net = sum(pricesSet.map(entry => {
    const unitPrice = read(prices[entry.id], 'el precio unitario de ' + (entry.name || 'producto'), { allowZero: true });
    return entry.quantity.mul(unitPrice);
  }));
  option.total = net.mul(rate(d(19)));
  option.steps.push('Precios ingresados sin IVA: ' + formatCLP(net) + ' × 1,19 = ' + formatCLP(option.total));
}

export function calculateProduct({ type, spaces, product: p, waste, prices = {} }) {
  const profile = types[type];
  const result = { type, warnings: [], entries: [], errors: [], options: [] };
  if (!profile) return result;
  const geometry = profile.geometry;
  const spaceMode = geometry === 'linear' || geometry === 'width' ? 'linear' : 'area';
  result.unit = type === 'fence' ? 'ML' : geometry === 'width' ? 'm' : spaceMode === 'linear' ? 'ML' : 'm²';
  for (const [index, space] of spaces.entries()) {
    try {
      if (geometry === 'rectangle' && type !== 'turf' && space.method !== 'dimensions') throw Error('Ingresa las dos medidas del espacio.');
      result.entries.push({ value: measure(space, spaceMode, index) });
    } catch (error) {
      result.entries.push({ error: error.message, field: error.field });
    }
  }
  if (result.entries.some(entry => entry.error) || !result.entries.length) {
    result.errors.push('Completa las medidas de cada espacio.');
    return result;
  }
  const rows = result.entries.map(entry => entry.value);
  const net = sum(rows.map(row => row.net));
  result.gross = sum(rows.map(row => row.gross));
  result.net = type === 'fence' ? sum(rows.map(row => row.length)) : net;
  if (spaceMode === 'area' && rows.some(row => greater(row.gross, d(200))))
    result.warnings.push('Un espacio supera los 200 m². Revisa las medidas.');
  try {
    const percentage = type === 'divider' ? zero : read(waste ?? suggestedWaste(type, p.installation), 'la merma', { allowZero: true });
    result.percentage = percentage;
    const factor = rate(percentage);
    let options;
    if (type === 'turf') options = turfOptions(rows, p, factor, result.warnings);
    else if (type === 'divider') {
      const piece = metres(p.width, 'el ancho de la pieza', p.unit);
      const gap = metres(p.gap, 'la separación', p.unit, { allowZero: true });
      const counts = rows.map(row => row.net.add(gap).div(piece.add(gap)).ceil());
      if (greater(piece, d(6))) result.warnings.push('Una pieza mide más de 6 m. Revisa la unidad ingresada.');
      const span = sum(counts.map(count => count.mul(piece.add(gap)).sub(gap)));
      options = [{ purchase: sum(counts), unit: 'unidades', acquired: span, accessories: [],
        steps: rows.map((row, i) => row.name + ': techo((' + fmt(row.net) + ' + ' + fmt(gap) + ') ÷ (' +
          fmt(piece) + ' + ' + fmt(gap) + ')) = ' + amount(counts[i], 'unidades')) }];
    } else options = standardOptions(type, p, rows, net, factor, result.warnings);
    for (const option of options) {
      // Las tablas de cerco cubren superficie; el largo del cerco se informa por separado.
      option.coverageUnit = type === 'fence' ? 'm²' : result.unit;
      option.surplus = option.acquired.sub(net);
      if (!option.blocked) priceOption(option, prices, type);
    }
    result.options = options;
  } catch (error) {
    result.errors.push(error.message);
  }
  return result;
}

export function quoteTotal(options) {
  const priced = options.filter(option => option?.total);
  return { total: priced.length ? sum(priced.map(option => option.total)) : null,
    partial: priced.length < options.length || priced.some(option => option.pricePartial) };
}
