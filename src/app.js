import { calculate, fmt } from './math.js';
import { choices, drawDiagram, escape, field, help, icon } from './ui.js';

const $ = selector => document.querySelector(selector);
const units = [['m', 'Metros'], ['cm', 'Centímetros']];
const blankSpace = id => ({ id, method: 'dimensions', unit: 'm', name: '' });
let nextId;
let model;
let current;
let copiedText;
let dirty;
function reset() {
  nextId = 2;
  model = { mode: 'area', spaces: [blankSpace(1)], product: {
    method: 'yield', unit: 'cm', sale: 'unit', orientation: 'vertical', linearMethod: 'global'
  }, wasteChoice: '0', customWaste: '' };
  dirty = false;
}
reset();
document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
$('#calculator').addEventListener('submit', event => event.preventDefault());

function renderSpace(space, index) {
  const area = model.mode !== 'linear';
  const turf = model.mode === 'turf';
  const dimensions = space.method === 'dimensions';
  const scope = 'space' + space.id;
  const input = (key, title, options) => field(scope, key, title, space[key], options);
  const modeOptions = area ? [['dimensions', 'Ingresar dimensiones'], ['direct', 'Ingresar m²']]
    : [['direct', 'Ingresar longitud'], ['dimensions', 'Calcular perímetro']];
  const fields = dimensions
    ? input('length', area && !turf ? 'Largo o alto' : 'Largo', { placeholder: 'Ingresa la medida' }) +
      input('width', 'Ancho', { placeholder: 'Ingresa la medida' }) + input('unit', 'Unidad', { options: units })
    : area ? input('area', 'Superficie (m²)', { placeholder: 'Ingresa los m²', full: true })
      : input('length', 'Longitud', { placeholder: 'Ingresa la longitud' }) + input('unit', 'Unidad', { options: units });
  const deductionMethod = space.deductionMethod || 'direct';
  const deductionFields = area && deductionMethod === 'dimensions'
    ? '<div class="fields dimensions">' +
      input('deductionHeight', 'Alto de la abertura', { placeholder: 'Ingresa el alto' }) +
      input('deductionWidth', 'Ancho de la abertura', { placeholder: 'Ingresa el ancho' }) +
      field(scope, 'deductionUnit', 'Unidad de la abertura', space.deductionUnit || 'm', { options: units }) + '</div>'
    : '<div class="fields">' + input('deduction', area ? 'Superficie a descontar (m²)' : 'Longitud a descontar (' + space.unit + ')',
      { full: true, placeholder: 'Opcional' }) + '</div>';
  return `<article class="space" data-space="${space.id}">
    <div class="space-head"><h3 id="title-${scope}">${area ? 'Espacio' : 'Tramo'} ${index + 1}</h3><output id="net-${scope}"></output>
    <button type="button" class="remove" data-remove="${space.id}" aria-label="Eliminar ${area ? 'espacio' : 'tramo'} ${index + 1}">${icon('trash')}</button></div>
    ${turf ? '' : `<div role="group" aria-labelledby="title-${scope}">${choices(scope + '-method', modeOptions, space.method)}</div>`}
    <div class="fields">${input('name', 'Nombre <span class="optional">(opcional)</span>', { text: true, full: true, placeholder: area ? 'Ej. Living' : 'Ej. Pasillo' })}</div>
    <div class="fields ${dimensions ? 'dimensions' : ''}">${fields}</div>
    <details class="deduction" ${space.showDeduction ? 'open' : ''}><summary>${area ? 'Descontar puertas, ventanas u otras áreas' : 'Descontar puertas, pasos u otros sectores'}</summary>
    ${area ? `<fieldset class="group"><legend>¿Cómo quieres ingresar el descuento?</legend>${
      choices(scope + '-deductionMethod', [['direct', 'Ingresar m²'], ['dimensions', 'Calcular alto × ancho']], deductionMethod)
    }</fieldset>` : ''}
    ${deductionFields}
    ${area && deductionMethod === 'dimensions' ? `<output class="deduction-total" id="deduction-net-${scope}"></output>` : ''}
    </details>
    <p id="error-${scope}" class="error" hidden></p>
  </article>`;
}
function renderSpaces() {
  $('#spaces').innerHTML = model.spaces.map(renderSpace).join('');
  $('#spaces').querySelectorAll('.deduction').forEach(details => {
    details.addEventListener('toggle', () => {
      const id = Number(details.closest('[data-space]').dataset.space);
      const space = model.spaces.find(item => item.id === id);
      if (space && details.isConnected) space.showDeduction = details.open;
    });
  });
}
function renderProduct() {
  const area = model.mode === 'area';
  const product = model.product;
  const input = (key, title, options) => field('product', key, title, product[key], options);
  const group = (key, title, options, hint = '') => `<fieldset class="group"><legend>${title} ${hint}</legend>${choices('product-' + key, options, product[key])}</fieldset>`;
  $('#product-title + p').hidden = model.mode === 'turf';
  if (model.mode === 'turf') {
    $('#product').innerHTML = group('rollWidth', 'Ancho del rollo de pasto', [['2', '2 m de ancho'], ['4', '4 m de ancho']]) +
      '<p class="section-hint">El largo de cada corte se calcula a partir de las medidas del espacio.</p>' +
      `<fieldset class="group"><legend>Sentido de las franjas</legend>${choices('product-rollDirection', [
        ['length', 'A lo largo del espacio'], ['width', 'A lo ancho del espacio'], ['compare', 'Comparar ambos sentidos']
      ], product.rollDirection || 'length')}</fieldset>`;
    return;
  }
  let content = choices('product-method', [['yield', 'Rendimiento por caja'], ['dimensions', 'Dimensiones del producto']], product.method);
  if (product.method === 'yield') {
    content += '<div class="fields">' + input('coverage', 'Rendimiento de una caja (' + (area ? 'm²' : 'ML') + ')',
      { full: true, placeholder: 'Ingresa el rendimiento indicado en la caja', hint: 'Cantidad de superficie o longitud que cubre una caja completa.' }) + '</div>';
  } else {
    content += `<div class="fields ${area ? 'dimensions' : ''}">` +
      (area ? input('width', 'Ancho útil instalado', { placeholder: 'Ingresa el ancho', hint: 'Ancho que cubre una pieza una vez instalada. Considera el encaje o traslape que indica el fabricante.' }) : '') +
      input('length', area ? 'Largo o alto útil' : 'Longitud de cada pieza', { placeholder: 'Ingresa la medida' }) +
      input('unit', 'Unidad', { options: [...units].reverse() }) + '</div>';
    content += area ? group('orientation', 'Orientación de instalación', [
      ['vertical', 'Vertical'], ['horizontal', 'Horizontal'], ['compare', 'Comparar ambas orientaciones']
    ]) : group('linearMethod', 'Método de cálculo', [['global', 'Cálculo global'], ['independent', 'Independiente por tramo']]);
    content += group('sale', '¿Cómo se vende el producto?', [['unit', 'Por unidad'], ['box', 'Por caja']],
      help('sale', 'formato de comercialización', 'Indica si puedes comprar piezas sueltas o tienes que comprar cajas completas.'));
    if (product.sale === 'box') content += '<div class="fields">' + input('boxSize', 'Unidades por caja',
      { full: true, placeholder: 'Ingresa la cantidad de piezas' }) + '</div>';
    if (area && product.sale === 'box') {
      content += `<div id="opening-method" hidden><fieldset class="group">
        <legend>¿Cómo calcular las cajas con puertas o ventanas?</legend>
        ${choices('product-openingMethod', [['grid', 'Cuadrícula completa'], ['net', 'Estimar con los m² netos']],
          product.openingMethod || 'grid')}
        <p class="section-hint">La estimación por m² netos resta las aberturas. Revisa los cortes antes de usarla para la venta.</p>
      </fieldset></div>`;
    }
  }
  $('#product').innerHTML = content;
}
function renderWaste() {
  $('#waste').innerHTML = '<div class="label-text">Porcentaje de merma ' +
    help('waste', 'merma', 'Cantidad extra que decides sumar al cálculo para considerar pérdidas o imprevistos.') +
    '</div>' + choices('wasteChoice', [['0', '0%'], ['5', '5%'], ['10', '10%'], ['15', '15%'], ['20', '20%'], ['custom', 'Personalizado']],
      model.wasteChoice, 'waste-choices') + (model.wasteChoice === 'custom'
      ? '<div class="fields">' + field('custom', 'waste', 'Merma personalizada (%)', model.customWaste, { full: true, placeholder: 'Ingresa el porcentaje' }) + '</div>' : '');
}
function render() {
  $('#modes').innerHTML = choices('mode', [
    ['area', 'Superficie (m²)', 'Pisos, wall panel, placas UV y cielos', 'area'],
    ['linear', 'Longitud (ML)', 'Cornisas, guardapolvos y perfiles', 'line'],
    ['turf', 'Pasto', 'Rollos de 2 m o 4 m de ancho', 'grass']
  ], model.mode, 'mode-choices') + '<div class="label-text" style="margin-top:8px;margin-bottom:0">' +
    help('metric-area', 'metro cuadrado', 'Mide superficie. Un metro cuadrado equivale a un espacio de un metro de largo por un metro de ancho.') + ' m² ' +
    help('metric-linear', 'metro lineal', 'Mide longitud. Un metro lineal equivale a un metro a lo largo del tramo.') + ' ML</div>';
  renderSpaces();
  renderProduct();
  renderWaste();
  update();
}

const amount = (value, unit) => fmt(value) + ' ' + unit;
const orientationName = orientation => ({ vertical: 'Vertical', horizontal: 'Horizontal', length: 'A lo largo', width: 'A lo ancho' })[orientation] || '';
const stat = (label, value) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
function updateErrors(result) {
  result.entries.forEach((entry, index) => {
    const space = model.spaces[index];
    const scope = 'space' + space.id;
    const engaged = Boolean(space.name || space.length || space.width || space.area || space.deduction ||
      space.deductionHeight || space.deductionWidth);
    $('#title-' + scope).textContent = space.name.trim() || (model.mode === 'linear' ? 'Tramo ' : 'Espacio ') + (index + 1);
    $('#net-' + scope).textContent = entry.value ? amount(entry.value.net, result.unit) : '';
    const deductionTotal = $('#deduction-net-' + scope);
    if (deductionTotal) deductionTotal.textContent = entry.value?.deduction.n
      ? 'Superficie a descontar: ' + amount(entry.value.deduction, 'm²') : '';
    const message = $('#error-' + scope);
    message.hidden = !engaged || !entry.error;
    message.textContent = entry.error || '';
    const controls = [...document.querySelectorAll('[data-space="' + space.id + '"] [data-field]')];
    controls.forEach(control => {
      const invalid = !message.hidden && entry.field === control.dataset.field;
      control.setAttribute('aria-invalid', String(invalid));
      if (invalid) control.setAttribute('aria-describedby', message.id);
      else control.removeAttribute('aria-describedby');
    });
  });
  $('#space-total').textContent = result.net ? 'Total neto: ' + amount(result.net, result.unit) : '';
  ['coverage', 'width', 'length', 'boxSize', 'waste'].forEach(key => {
    const id = (key === 'waste' ? 'custom-' : 'product-') + key;
    const error = $('#error-' + id);
    if (!error) return;
    const text = result.errors[key];
    const control = $('#' + id);
    error.hidden = !text || (!control.value.trim() && !result.net && key !== 'waste');
    error.textContent = text || '';
    control.setAttribute('aria-invalid', String(!error.hidden));
    if (!error.hidden) control.setAttribute('aria-describedby', error.id);
    else control.removeAttribute('aria-describedby');
  });
}
function purchaseLabel(result, option) {
  if (result.turf) return amount(option.purchase, 'ML de pasto');
  const singular = option.purchase.n === 1n;
  return amount(option.purchase, result.boxed ? (singular ? 'caja' : 'cajas') : (singular ? 'unidad' : 'unidades'));
}
function operations(result, option) {
  const unit = result.unit;
  const steps = [];
  if (option.orientation) steps.push('Orientación ' + orientationName(option.orientation).toLowerCase() + '.');
  if (result.turf) {
    steps.push('Ancho del rollo: ' + amount(result.rollWidth, 'm') + '.');
    option.layouts.forEach((layout, index) => {
      const name = result.entries[index].value.name;
      steps.push(name + ': ' + (layout.strips.n
        ? amount(layout.across, 'm') + ' ÷ ' + amount(result.rollWidth, 'm') + ', redondeado hacia arriba → ' +
          fmt(layout.strips) + ' × ' + amount(layout.cut, 'm por franja') + ' = ' + amount(layout.linear, 'ML')
        : 'superficie neta de 0 m² → 0 ML') + '.');
    });
    steps.push(amount(option.base, 'ML') + ' × (1 + ' + fmt(result.percentage) + ' ÷ 100) = ' + purchaseLabel(result, option) + '.');
    steps.push(amount(option.purchase, 'ML') + ' × ' + amount(result.rollWidth, 'm') + ' = ' + amount(option.acquired, 'm² de pasto') + '.');
    return steps;
  }
  if (result.byYield) {
    steps.push(amount(result.required, unit) + ' ÷ ' + fmt(result.coverage) + ' = ' + fmt(option.quotient) + ' cajas antes de redondear.');
    if (result.boxesBeforeDeduction) steps.push('Sin descontar aberturas o sectores, la compra habría sido de ' +
      fmt(result.boxesBeforeDeduction) + (result.boxesBeforeDeduction.n === 1n ? ' caja.' : ' cajas.'));
  } else {
    const piece = result.width ? amount(result.width, 'm') + ' × ' + amount(result.length, 'm') + ' = ' : '';
    steps.push('Rendimiento teórico por pieza: ' + piece + amount(result.coverage, unit) + '.');
    if (option.global) steps.push('Cálculo global: ' + amount(result.net, unit) + ' ÷ ' + amount(result.coverage, unit) + ' = ' +
      fmt(option.quotient) + ' → ' + amount(option.base, 'piezas base') + '.');
    else option.layouts.forEach((layout, index) => {
      const row = result.entries[index].value;
      if (layout.columns) steps.push(row.name + ': ' + fmt(row.width) + ' ÷ ' + fmt(layout.pieceWidth) + ' → ' +
        amount(layout.columns, 'col.') + '; ' + fmt(row.length) + ' ÷ ' + fmt(layout.pieceLength) + ' → ' +
        amount(layout.lines, 'filas') + '. ' + fmt(layout.columns) + ' × ' + fmt(layout.lines) + ' = ' + amount(layout.count, 'piezas') + '.');
      else steps.push(row.name + ': ' + (result.estimateNetBoxes && row.width && row.deduction.n ? 'estimación por superficie neta. ' : '') +
        amount(row.net, unit) + ' ÷ ' + amount(result.coverage, unit) + ' = ' +
        fmt(layout.quotient) + ' → ' + amount(layout.count, 'piezas') + '.');
    });
    steps.push(fmt(option.base) + ' × (1 + ' + fmt(result.percentage) + ' ÷ 100) = ' + fmt(option.withWaste) +
      ' → ' + amount(option.pieces, 'piezas con merma') + '.');
    if (result.boxed) steps.push(fmt(option.pieces) + ' ÷ ' + fmt(result.boxSize) + ' → ' + purchaseLabel(result, option) +
      '. ' + fmt(option.purchase) + ' × ' + fmt(result.boxSize) + ' = ' + amount(option.boughtPieces, 'piezas compradas') + '.');
  }
  steps.push('Compra: ' + purchaseLabel(result, option) + '.');
  steps.push('Material adquirido: ' + fmt(result.byYield ? option.purchase : option.boughtPieces) + ' × ' +
    fmt(result.coverage) + ' = ' + amount(option.acquired, unit) + '.');
  steps.push('Excedente nominal: ' + fmt(option.acquired) + ' − ' + fmt(result.net) + ' = ' + amount(option.surplus, unit) + '.');
  return steps;
}
function diagrams(result) {
  const available = result.entries.map((entry, index) => ({ row: entry.value, index }))
    .filter(({ row }) => row?.length);
  if (!available.length) return '';
  const count = result.byYield ? 1 : result.options?.length || 1;
  return '<details id="schemes"><summary>Ver esquemas orientativos</summary>' +
    available.flatMap(({ row, index }) => Array.from({ length: count }, (_, optionIndex) => {
      const option = result.options?.[optionIndex];
      const layout = option?.layouts?.[index];
      const dimensions = (row.width ? amount(row.width, 'm') + ' × ' : '') + amount(row.length, 'm');
      const orientation = layout?.columns ? ' · ' + orientationName(option.orientation) + ' · ' +
        (result.turf ? fmt(layout.strips) + ' × ' + amount(layout.cut, 'm por franja')
          : amount(layout.columns, 'col.') + ' × ' + amount(layout.lines, 'filas')) : '';
      return '<figure class="diagram"><canvas width="330" height="48" role="img" aria-label="Esquema de ' +
        escape(row.name) + '" data-diagram="' + index + '" data-option="' + optionIndex + '"></canvas><figcaption>' +
        escape(row.name) + ' · ' + dimensions + orientation + '</figcaption></figure>';
    })).join('') + '<p class="section-hint">' + (result.turf
      ? 'El esquema muestra las franjas estimadas. Las aberturas y la merma adicional se indican en el cálculo.'
      : 'La cuadrícula representa las piezas. Los bordes más oscuros indican posibles recortes cuando la escala permite mostrarlos. En los tramos directos, el tono oscuro señala la proporción descontada.') + '</p></details>';
}

function update() {
  const result = calculate({ ...model, waste: model.wasteChoice === 'custom' ? model.customWaste : model.wasteChoice });
  current = result;
  const openingMethod = $('#opening-method');
  if (openingMethod) openingMethod.hidden = !result.canEstimateNetBoxes;
  updateErrors(result);
  const unit = result.unit;
  $('#copy').disabled = !result.options;
  $('#feedback').textContent = '';
  $('#copy-fallback').replaceChildren();
  copiedText = '';
  const mathOpen = $('#math-steps')?.open;
  const diagramsOpen = $('#schemes')?.open;
  let html = '';
  if (!result.options) {
    const pending = Object.values(result.errors);
    html = '<div class="empty"><div class="empty-icon">' + icon('calculator') + '</div><h3>' +
      (result.net ? 'Faltan datos para calcular' : 'Tu resultado aparecerá aquí') + '</h3><p>' +
      (result.net ? escape(pending.join(' ')) : 'Completa las medidas y la información del producto para calcular la compra.') + '</p></div>';
    if (result.net) html += '<dl class="stats">' + stat('Total bruto', amount(result.gross, unit)) +
      stat('Total neto', amount(result.net, unit)) + '</dl>';
  } else {
    const title = result.options.map(option => '<div class="purchase"><strong>' + purchaseLabel(result, option) +
      '</strong><span>' + (result.estimateNetBoxes ? 'Estimación con descuento de aberturas' +
        (result.options.length > 1 ? ' · ' + orientationName(option.orientation) : '')
        : option.orientation ? 'Instalación ' + orientationName(option.orientation).toLowerCase() : 'Compra estimada') +
      '</span></div>').join('');
    const common = '<dl class="stats">' + stat('Espacios ingresados', result.entries.length) +
      stat('Total bruto', amount(result.gross, unit)) + stat('Total neto', amount(result.net, unit)) +
      stat('Merma adicional', fmt(result.percentage) + '%') +
      (result.turf ? stat('Ancho del rollo', amount(result.rollWidth, 'm'))
        : result.byYield ? stat('Material requerido con merma', amount(result.required, unit)) +
        stat('Rendimiento por caja', amount(result.coverage, unit)) +
        (result.boxesBeforeDeduction ? stat('Cajas sin el descuento', fmt(result.boxesBeforeDeduction)) : '')
        : stat('Rendimiento teórico por pieza', amount(result.coverage, unit)) +
        (result.boxed ? stat('Unidades por caja', fmt(result.boxSize)) : '')) + '</dl>';
    const metrics = result.options.map(option => '<dl class="stats">' +
      (result.options.length > 1 ? stat('Orientación', orientationName(option.orientation)) : '') +
      (result.turf ? stat('Largo de rollo sin merma', amount(option.base, 'ML')) +
        option.layouts.map((layout, index) => stat(escape(result.entries[index].value.name),
          layout.strips.n ? fmt(layout.strips) + ' × ' + amount(layout.cut, 'm por franja') : '0 franjas')).join('')
        : result.byYield ? '' : stat('Piezas base', fmt(option.base)) + stat('Piezas con merma', fmt(option.pieces)) +
        (result.boxed ? stat('Piezas compradas', fmt(option.boughtPieces)) : '') +
        (option.layouts.some(layout => layout.columns) ? stat('Material de recorte en cuadrícula', amount(option.layoutExcess, unit)) : '')) +
      stat('Material adquirido', amount(option.acquired, unit)) +
      (result.boxed ? stat('Excedente por redondeo a cajas', amount(option.rounding, unit)) : '') +
      stat('Excedente nominal ' + help('excess-' + (option.orientation || 'only'), 'excedente',
        'Diferencia entre el material comprado y la medida neta. Puede incluir merma, recortes y redondeos.'),
      amount(option.surplus, unit)) + '</dl>').join('');
    const spaceSteps = result.entries.map(({ value }) => value.name + ': ' + value.detail);
    const totalSteps = ['Total bruto: ' + amount(result.gross, unit), 'Total neto: ' + amount(result.net, unit)];
    if (result.byYield) totalSteps.push(fmt(result.net) + ' × (1 + ' + fmt(result.percentage) + ' ÷ 100) = ' + amount(result.required, unit));
    const steps = [...spaceSteps, ...totalSteps, ...result.options.flatMap(option => operations(result, option))];
    const list = strings => strings.map(line => '<li>' + escape(line) + '</li>').join('');
    html = title + common + metrics + '<details id="math-steps"><summary>¿Cómo se calculó este resultado?</summary><ol class="operations">' +
      list(steps) + '</ol></details>' + '<ul class="warnings">' + list(result.warnings) + '</ul>';
    copiedText = ['Calculadora de Materiales', '', ...spaceSteps, ...totalSteps,
      result.turf ? 'Ancho del rollo: ' + amount(result.rollWidth, 'm')
        : 'Rendimiento ' + (result.byYield ? 'por caja: ' : 'por pieza: ') + amount(result.coverage, unit),
      'Merma adicional: ' + fmt(result.percentage) + '%', '',
      ...result.options.flatMap(option => operations(result, option)), '', ...result.warnings.map(warning => '• ' + warning)].join('\n');
  }
  $('#output').innerHTML = html + diagrams(result);
  if (mathOpen && $('#math-steps')) $('#math-steps').open = true;
  if (diagramsOpen && $('#schemes')) $('#schemes').open = true;
  $('#output').querySelectorAll('canvas').forEach(canvas => {
    const index = Number(canvas.dataset.diagram);
    drawDiagram(canvas, current.entries[index].value, current.options?.[Number(canvas.dataset.option)]?.layouts?.[index], model.mode === 'linear');
  });
}

$('#calculator').addEventListener('input', event => {
  const target = event.target;
  const key = target.dataset.field;
  if (!key || target.tagName !== 'INPUT') return;
  const space = target.closest('[data-space]');
  if (space) model.spaces.find(item => item.id === Number(space.dataset.space))[key] = target.value;
  else if (key === 'waste') model.customWaste = target.value;
  else model.product[key] = target.value;
  dirty = true;
  update();
});
$('#calculator').addEventListener('change', event => {
  const target = event.target;
  if (target.type !== 'radio' && target.tagName !== 'SELECT') return;
  dirty = true;
  const { name, value } = target;
  const article = target.closest('[data-space]');
  if (name === 'mode') {
    // Cada modalidad conserva sus datos durante la sesión.
    const other = model.alternatives?.[value];
    const alternatives = { ...model.alternatives, [model.mode]: { spaces: model.spaces, product: model.product } };
    model.mode = value;
    model.alternatives = alternatives;
    model.spaces = other?.spaces ?? [{ ...blankSpace(nextId++), method: value === 'linear' ? 'direct' : 'dimensions' }];
    model.product = other?.product ?? { method: 'yield', unit: 'cm', sale: 'unit', orientation: 'vertical', linearMethod: 'global' };
    render();
  } else if (article) {
    const space = model.spaces.find(item => item.id === Number(article.dataset.space));
    space.showDeduction = article.querySelector('.deduction').open;
    space[target.dataset.field || name.slice(('space' + space.id + '-').length)] = value;
    renderSpaces();
    update();
  } else if (name === 'wasteChoice') {
    model.wasteChoice = value;
    renderWaste();
    update();
  } else {
    model.product[target.dataset.field || name.slice('product-'.length)] = value;
    renderProduct();
    update();
  }
  const replacement = target.id ? document.getElementById(target.id)
    : [...document.getElementsByName(name)].find(control => control.value === value);
  replacement?.focus();
});
document.addEventListener('click', event => {
  const trigger = event.target.closest('.help');
  if (!trigger) return;
  const popover = document.getElementById(trigger.getAttribute('popovertarget'));
  if (!popover) return;
  const rect = trigger.getBoundingClientRect();
  popover.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - 312)) + 'px';
  popover.style.top = (rect.bottom + 6) + 'px';
});
$('#add').addEventListener('click', () => {
  const id = nextId++;
  model.spaces.push({ ...blankSpace(id), method: model.mode === 'linear' ? 'direct' : 'dimensions' });
  dirty = true;
  renderSpaces();
  update();
  $('#space' + id + '-name').focus();
});
$('#spaces').addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  model.spaces = model.spaces.filter(space => space.id !== Number(button.dataset.remove));
  dirty = true;
  renderSpaces();
  update();
  $('#add').focus();
});
$('#clear').addEventListener('click', () => {
  if (dirty && !window.confirm('¿Quieres limpiar el cálculo y borrar las medidas ingresadas?')) return;
  reset();
  render();
});
$('#copy').addEventListener('click', async () => {
  if (!copiedText) return;
  try {
    await navigator.clipboard.writeText(copiedText);
    $('#feedback').textContent = 'Resultado copiado.';
  } catch {
    const area = document.createElement('textarea');
    area.readOnly = true;
    area.setAttribute('aria-label', 'Resumen del cálculo para copiar');
    area.value = copiedText;
    $('#copy-fallback').replaceChildren(area);
    area.focus();
    area.select();
    const done = document.execCommand('copy');
    if (done) $('#copy-fallback').replaceChildren();
    $('#feedback').textContent = done ? 'Resultado copiado.' : 'Usa la opción Copiar de tu dispositivo con el texto seleccionado.';
  }
});
render();
