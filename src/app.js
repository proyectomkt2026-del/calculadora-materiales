import { fmt } from './math.js';
import { calculateProduct, formatCLP, orientations, quoteTotal, suggestedWaste, types } from './quote.js';
import { choices, drawDiagram, escape, field, icon } from './ui.js';

const $ = selector => document.querySelector(selector);
const units = [['m', 'Metros'], ['cm', 'Centímetros']];
const amount = (value, unit) => fmt(value) + ' ' + unit;
const stat = (label, value) => '<div><dt>' + escape(label) + '</dt><dd>' + escape(value) + '</dd></div>';
const list = lines => lines.map(line => '<li>' + escape(line) + '</li>').join('');
const accessoryNames = {
  foam: 'Espuma niveladora', skirting: 'Guardapolvo', transition: 'Perfiles de transición',
  joists: 'Listones', clips: 'Clips', finishing: 'Terminaciones', corners: 'Esquineros',
  posts: 'Postes', tape: 'Cinta de unión', joining: 'Perfiles de unión',
  starter: 'Perfiles de inicio', end: 'Perfiles de término'
};
const accessoryTypes = {
  floor: ['foam', 'skirting', 'transition'], deck: ['joists', 'clips'],
  panel: ['joining', 'finishing', 'starter', 'end', 'corners'], ceramic: ['corners'], fence: ['posts'], turf: ['tape']
};
const automatic = ['joists', 'posts', 'tape'];
let items;
let active;
let nextSpace;
let dirty;
let copiedText = '';
const item = () => items[active];
const profile = () => types[item().type];
const itemName = data => data.title?.trim() || types[data.type]?.name || 'Producto';

function blankSpace(type) {
  return { id: nextSpace++, unit: 'm', deductionUnit: 'm', name: '',
    method: ['linear', 'divider'].includes(type) ? 'direct' : 'dimensions' };
}
function blankItem(type = '') {
  const dimensions = ['deck', 'fence', 'panel', 'divider'].includes(type);
  return { type, spaces: [blankSpace(type)], prices: {},
    product: { method: dimensions ? 'dimensions' : 'yield', unit: 'cm', rollUnit: 'm',
      spacingUnit: 'm', installation: 'straight', sale: type === 'floor' ? 'box' : 'unit',
      yieldUnit: ['floor', 'ceramic'].includes(type) ? 'box' : 'piece',
      orientation: 'vertical', linearMethod: 'global', accessories: {} },
    waste: type ? String(suggestedWaste(type, 'straight')) : '', alternative: null };
}
function reset() {
  nextSpace = 1;
  items = [blankItem()];
  active = 0;
  dirty = false;
}
reset();

document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
$('#calculator').addEventListener('submit', event => event.preventDefault());

function group(id, title, options, value) {
  return `<fieldset class="group"><legend>${title}</legend>${choices(id, options, value)}</fieldset>`;
}
const sectionFields = content => '<div class="fields">' + content + '</div>';

function renderSpace(space, index) {
  const { type } = item();
  const { geometry } = profile();
  const linear = geometry === 'linear';
  const divider = geometry === 'width';
  const rect = space.method === 'dimensions';
  const scope = 'space' + space.id;
  const input = (key, title, options) => field(scope, key, title, space[key], options);
  const unit = input('unit', 'Unidad de medida', { options: units });
  const firstLabel = type === 'panel' ? 'Alto o largo' : type === 'fence' ? 'Largo del cerco' : 'Largo';
  const sizes = rect
    ? '<div class="fields dimensions">' + input('length', firstLabel) +
      input('width', type === 'fence' ? 'Altura del cerco' : 'Ancho') + unit + '</div>'
    : linear || divider ? sectionFields(input('length', divider ? 'Ancho del vano' : 'Longitud del tramo') + unit)
      : sectionFields(input('area', 'Superficie (m²)', { full: true }));
  const methods = linear ? [['direct', 'Ingresar longitud'], ['dimensions', 'Calcular perímetro']]
    : [['dimensions', 'Ingresar dimensiones'], ['direct', 'Ingresar m²']];
  const deductionMethod = space.deductionMethod || 'direct';
  const deductionFields = linear || deductionMethod === 'direct'
    ? sectionFields(input('deduction', linear ? 'Longitud a descontar (' + space.unit + ')' : 'Superficie a descontar (m²)', { full: true, placeholder: 'Opcional' }))
    : '<div class="fields dimensions">' + input('deductionHeight', 'Alto de la abertura') +
      input('deductionWidth', 'Ancho de la abertura') + input('deductionUnit', 'Unidad de la abertura', { options: units }) + '</div>';
  const openings = !linear ? (space.extraOpenings ?? []).map((opening, i) =>
    `<div class="space extra-opening"><div class="space-head"><h3>Abertura adicional ${i + 1}</h3>
      <button type="button" class="remove" data-remove-opening="${i}" aria-label="Eliminar abertura adicional ${i + 1}">${icon('trash')}</button></div>
      <div class="fields dimensions">${field(scope, 'opening-' + i + '-height', 'Alto', opening.height)}
      ${field(scope, 'opening-' + i + '-width', 'Ancho', opening.width)}
      ${field(scope, 'opening-' + i + '-unit', 'Unidad', opening.unit, { options: units })}</div>
    </div>`).join('') : '';
  return `<article class="space" data-space="${space.id}">
    <div class="space-head"><h3>${linear ? 'Tramo' : divider ? 'Vano' : 'Espacio'} ${index + 1}</h3><output id="net-${scope}"></output>
      <button type="button" class="remove" data-remove-space="${space.id}" aria-label="Eliminar espacio ${index + 1}">${icon('trash')}</button></div>
    ${['area', 'linear'].includes(geometry) ? group(scope + '-method', 'Forma de ingreso', methods, space.method) : ''}
    ${sectionFields(input('name', 'Nombre del espacio (opcional)', { text: true, full: true, placeholder: 'Ej. Living' }))}
    ${sizes}
    ${divider || type === 'fence' ? '' : `<details data-opening ${space.showDeduction ? 'open' : ''}>
      <summary>${linear ? 'Descontar puertas, pasos u otros sectores' : 'Descontar puertas, ventanas u otras áreas'}</summary>
      ${linear ? '' : group(scope + '-deductionMethod', 'Forma de ingreso del descuento',
        [['direct', 'Ingresar m²'], ['dimensions', 'Calcular alto × ancho'],
          ...(type === 'panel' && rect ? [['corner', 'Banqueta en esquina inferior derecha']] : [])], deductionMethod)}
      ${deductionFields}${openings}
      ${linear ? '' : '<button type="button" class="outline add-opening" data-add-opening>+ Agregar otra abertura</button>'}
      ${type === 'panel' && rect ? sectionFields(input('baseHeight', 'Alto del zócalo en toda la base (' + space.unit + ')',
        { full: true, placeholder: 'Opcional' })) : ''}
      <output class="deduction-total" id="deduction-net-${scope}"></output>
    </details>`}
    <p id="error-${scope}" class="error" hidden></p>
  </article>`;
}

function renderProduct() {
  const { type, product: p } = item();
  const input = (key, title, opts) => field('product', key, title, p[key], opts);
  const select = (key, title, options) => input(key, title, { options });
  const radio = (key, title, options) => group('product-' + key, title, options, p[key]);
  const unit = select('unit', 'Unidad de la pieza', [...units].reverse());
  if (type === 'turf') {
    $('#product').innerHTML = sectionFields(input('maxRoll', 'Largo máximo del rollo') +
      select('rollUnit', 'Unidad del largo', units)) +
      '<p class="section-hint">Se comparan los anchos de 2 m y 4 m en ambos sentidos.</p>';
    return;
  }
  if (type === 'divider') {
    $('#product').innerHTML = '<p class="section-hint">Altura fija 2,40 m</p>' +
      sectionFields(input('width', 'Ancho de la pieza') + input('gap', 'Separación entre piezas') + unit);
    return;
  }
  const linear = type === 'linear';
  const fixedGrid = ['deck', 'fence'].includes(type);
  const byYield = !fixedGrid && p.method === 'yield';
  const directBox = byYield && p.yieldUnit === 'box';
  let html = fixedGrid ? '' : radio('method', '¿Qué información tienes del producto?',
    [['yield', 'Rendimiento'], ['dimensions', 'Dimensiones de la pieza']]);
  if (type === 'floor') html += sectionFields(select('installation', 'Tipo de instalación',
    [['straight', 'Recta'], ['diagonal', 'Diagonal'], ['herringbone', 'Espina de pez']]));
  if (byYield) {
    if (!linear && !['tile'].includes(type)) html += radio('yieldUnit', 'Rendimiento informado',
      [['box', 'Por caja'], ['piece', 'Por pieza']]);
    html += sectionFields(input('coverage', linear ? 'Rendimiento (ML por pieza)' :
      directBox ? 'Rendimiento (m² por caja)' : 'Rendimiento (m² por pieza)', { full: true }));
  } else {
    html += sectionFields((linear ? '' : input('width', 'Ancho útil de la pieza')) + input('length', 'Largo de la pieza') + unit);
  }
  if (!linear && type !== 'floor' && !directBox) html += radio('sale', 'Formato de venta', [['unit', 'Por unidad'], ['box', 'Por caja']]);
  if (!directBox && p.sale === 'box') html += sectionFields(input('boxSize', 'Unidades por caja', { full: true }));
  if (fixedGrid) html += sectionFields(input('spacing', type === 'deck' ? 'Separación entre listones' : 'Separación entre postes') +
    select('spacingUnit', 'Unidad de la separación', units));
  if (type === 'panel' && !byYield) html += radio('orientation', 'Orientación', [['vertical', 'Vertical'], ['horizontal', 'Horizontal'], ['compare', 'Comparar ambas']]);
  if (type === 'panel' && !byYield) html += '<div id="opening-method" hidden>' +
    group('product-openingMethod', 'Forma de calcular los paneles',
      [['grid', 'Cuadrícula completa'], ['net', 'Estimar por m² netos totales']], p.openingMethod || 'grid') + '</div>';
  if (linear) html += radio('linearMethod', 'Método de cálculo', [['global', 'Global'], ['independent', 'Por tramo independiente']]) +
    sectionFields(input('cornerCount', 'Cantidad de esquinas (opcional)'));
  $('#product').innerHTML = html;
}

function renderAccessories() {
  const { type, product: p } = item();
  const ids = accessoryTypes[type] || [];
  const input = (key, title, opts) => field('product', key, title, p[key], opts);
  const pieceUnit = key => field('product', key, 'Unidad de la pieza', p[key] || 'm', { options: units });
  const fields = {
    skirting: () => input('perimeter', 'Perímetro total (ML)') + input('doorsWidth', 'Ancho total de puertas (m)') +
      input('skirtingPiece', 'Largo del guardapolvo') + pieceUnit('skirtingUnit'),
    transition: () => input('doors', 'Cantidad de puertas', { full: true }),
    clips: () => input('clipsRate', 'Clips por m²', { full: true }),
    joining: () => input('joiningLength', 'Metros lineales de juntas entre placas', { placeholder: 'Automático en cuadrícula vertical de una fila' }) + input('joiningPiece', 'Largo de la tira') + pieceUnit('joiningUnit'),
    starter: () => input('starterLength', 'Metros lineales de inicio', { placeholder: 'Ancho total de los muros' }) +
      input('starterPiece', 'Largo de la tira') + pieceUnit('starterUnit'),
    end: () => input('endLength', 'Metros lineales de término', { placeholder: 'Ancho total de los muros' }) +
      input('endPiece', 'Largo de la tira') + pieceUnit('endUnit'),
    finishing: () => input('finishingLength', 'Metros lineales de terminaciones', { placeholder: 'Automático si se conoce el contorno' }) + input('finishingPiece', 'Largo de la terminación') + pieceUnit('finishingUnit'),
    corners: () => input('cornersLength', 'Metros lineales de esquinas') + input('cornersPiece', 'Largo del esquinero') + pieceUnit('cornersUnit')
  };
  $('#accessory-card').hidden = !ids.length;
  $('#accessories').innerHTML = ids.map(id => automatic.includes(id)
    ? '<p class="section-hint">' + accessoryNames[id] + ' se calculan con las medidas ingresadas.</p>'
    : `<div class="accessory-option"><label class="option"><input type="checkbox" data-accessory="${id}"
        ${p.accessories[id] ? 'checked' : ''}>${accessoryNames[id]}</label>
      ${p.accessories[id] && fields[id] ? sectionFields(fields[id]()) : ''}
      ${id === 'skirting' && p.accessories[id] ? '<p class="section-hint">Deja el perímetro vacío si ingresaste los lados de todos los espacios.</p>' : ''}
      </div>`).join('');
}

function priceUnit(type, p) {
  if (type === 'turf') return 'm² de pasto';
  return p.sale === 'box' || (p.method === 'yield' && p.yieldUnit === 'box') ? 'caja' : 'unidad';
}
function renderPrices() {
  const { type, product: p, prices } = item();
  const priced = (accessoryTypes[type] || []).filter(id => automatic.includes(id) || p.accessories[id]);
  const unit = priceUnit(type, p);
  $('#prices').innerHTML = sectionFields(field('price', 'product', 'Precio por ' + unit + ' ($)', prices.product, { placeholder: 'Opcional' }) +
    priced.map(id => field('price', id, 'Precio unitario · ' + accessoryNames[id] + ' ($)', prices[id], { placeholder: 'Opcional' })).join(''));
}

function render() {
  const data = item();
  const labels = [['', 'Selecciona un tipo de producto'], ...Object.entries(types).map(([key, value]) => [key, value.name])];
  $('#quote-items').innerHTML = '<div class="quote-tabs">' + items.map((entry, index) =>
    `<button type="button" class="outline quote-tab" data-item="${index}" aria-pressed="${index === active}">
      ${index + 1}. ${escape(itemName(entry))}</button>`).join('') +
    '</div><button type="button" class="outline" data-add-item>+ Agregar producto</button>' +
    (items.length > 1 ? '<button type="button" class="quiet" data-remove-item>Quitar este producto</button>' : '');
  $('#modes').innerHTML = sectionFields(field('quote', 'type', 'Tipo de producto (obligatorio)', data.type, { options: labels, full: true }) + (data.type
    ? field('quote', 'title', 'Nombre del producto o zona (opcional)', data.title,
      { full: true, text: true, placeholder: 'Ej. Placa UV · Zona de ducha' }) : ''));
  $('#quote-type').required = true;
  ['space-card', 'product-card', 'waste-card', 'price-card'].forEach(id => { $('#' + id).hidden = !data.type; });
  $('#accessory-card').hidden = true;
  if (data.type) {
    $('#spaces').innerHTML = data.spaces.map(renderSpace).join('');
    $('#product-title + p').hidden = true;
    renderProduct();
    $('#waste-card').hidden = data.type === 'divider';
    $('#waste').innerHTML = sectionFields(field('quote', 'waste', 'Merma (%)', data.waste) +
      `<p class="section-hint">Sugerida ${suggestedWaste(data.type, data.product.installation)}%</p>`);
    renderAccessories();
    renderPrices();
  }
  update();
}

function selected(result, data) {
  return result.options[data.alternative ?? Math.max(0, result.options.findIndex(option => option.recommended))];
}
function optionName(option) {
  return option.direction ? orientations[option.direction] + ' · ' + orientations[option.widthMode] :
    orientations[option.orientation] || '';
}
function saleText(option) {
  const unit = option.unit === 'cajas' && option.purchase.n === 1n ? 'caja'
    : option.unit === 'unidades' && option.purchase.n === 1n ? 'unidad' : option.unit;
  return 'Vender: ' + amount(option.purchase, unit);
}
function priceText(option) {
  return option.total ? formatCLP(option.total) + (option.pricePartial ? ' (subtotal con IVA)' : ' (IVA incluido)') : '';
}

function spaceFeedback(result) {
  result.entries.forEach((entry, index) => {
    const space = item().spaces[index];
    const scope = 'space' + space.id;
    const measured = entry.value;
    const engaged = ['length', 'width', 'area', 'deduction', 'deductionHeight', 'deductionWidth'].some(key => space[key]);
    const message = $('#error-' + scope);
    message.hidden = !engaged || !entry.error;
    message.textContent = entry.error || '';
    const input = $('#' + scope + '-' + entry.field);
    document.querySelectorAll('#spaces [data-field][aria-invalid]').forEach(control => {
      if (control.id.startsWith(scope + '-')) control.removeAttribute('aria-invalid');
    });
    if (input && !message.hidden) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', message.id);
    }
    const unit = result.unit;
    const spaceMeasure = item().type === 'fence' ? measured?.length : measured?.net;
    $('#net-' + scope).textContent = spaceMeasure ? amount(spaceMeasure, unit) : '';
    const deduction = $('#deduction-net-' + scope);
    if (deduction) deduction.textContent = measured?.deduction.n ? 'Descuento: ' + amount(measured.deduction, unit) : '';
  });
  $('#space-total').textContent = result.net ? 'Total neto: ' + amount(result.net, result.unit) : '';
}

function renderAlternatives(result, option) {
  if (result.options.length < 2) return '';
  return `<div class="alternatives"><div class="label-text"><label for="alternative">Alternativa para la cotización</label></div>
    <div class="field"><select id="alternative">${result.options.map((candidate, index) =>
      `<option value="${index}" ${candidate === option ? 'selected' : ''}>${escape(optionName(candidate))} ·
        ${escape(candidate.direction ? amount(candidate.acquired, 'm²') : amount(candidate.purchase, candidate.unit))}
        ${candidate.recommended ? ' · menor m²' : ''}</option>`).join('')}</select></div>
    <details id="alternatives"><summary>Comparar alternativas</summary><dl class="stats">${result.options.map(candidate =>
      stat(optionName(candidate) + (candidate.recommended ? ' · menor m²' : ''), candidate.direction
        ? amount(candidate.acquired, 'm²') + ' · ' + amount(candidate.purchase, 'ML') + ' · cinta ' + amount(candidate.accessories[0].quantity, 'ML')
        : amount(candidate.purchase, candidate.unit) + (candidate.joins ? ' · requiere unión' : ''))).join('')}</dl></details></div>`;
}

function renderOption(result, option) {
  let html = '<div class="purchase"><strong>' + escape(saleText(option)) + '</strong>' +
    (optionName(option) ? '<span>' + escape(optionName(option)) + '</span>' : '') + '</div>';
  const measuredLabel = result.unit === 'm²' ? 'Superficie a cubrir' : result.type === 'divider' ? 'Ancho del vano' : 'Longitud a cubrir';
  html += '<dl class="stats">' + stat(measuredLabel, amount(result.net, result.unit)) +
    (result.type === 'divider' ? '' : stat('Merma adicional', fmt(result.percentage) + '%')) +
    (result.type === 'fence' ? stat('Superficie del cerco', amount(result.gross, 'm²')) : '') +
    (option.direction ? stat('Rollo de 4 m', amount(option.ml4, 'ML')) + stat('Rollo de 2 m', amount(option.ml2, 'ML')) : '') +
    (result.type === 'divider' ? stat('Altura fija de las piezas', '2,40 m') : '') +
    stat(result.type === 'divider' ? 'Ancho teórico con separaciones' : 'Material vendido', amount(option.acquired, option.coverageUnit)) +
    stat('Sobrante estimado', amount(option.surplus, option.coverageUnit)) +
    option.accessories.map(accessory => stat(accessory.name, amount(accessory.quantity, accessory.unit))).join('') +
    (option.total ? stat('Total de este producto', priceText(option)) : '') + '</dl>';
  const details = result.entries.map(({ value }) => value.name + ': ' + value.detail);
  html += renderAlternatives(result, option);
  html += '<details id="math-steps"><summary>¿Cómo se calculó?</summary><ol class="operations">' +
    list([...details, ...option.steps.map(step => step.replaceAll('techo(', 'redondear hacia arriba ('))]) +
    '</ol></details>';
  const warnings = [...result.warnings, ...(option.joins ? ['Requiere unión de piezas'] : [])];
  if (warnings.length) html += '<ul class="warnings">' + list(warnings) + '</ul>';
  if (option.layouts?.some(layout => layout.columns)) html += '<details id="schemes"><summary>Ver esquemas orientativos</summary>' +
    option.layouts.map((layout, index) => layout.columns
      ? `<figure class="diagram"><canvas width="330" height="48" data-diagram="${index}" role="img" aria-label="Cuadrícula de ${escape(layout.row.name)}"></canvas><figcaption>${escape(layout.row.name)} · ${fmt(layout.columns)} × ${fmt(layout.lines)}</figcaption></figure>` : '').join('') + '</details>';
  return html;
}

function quoteText(results, chosen, total) {
  const lines = ['Cotización de materiales'];
  results.forEach((result, index) => {
    const option = chosen[index];
    if (!option) return;
    lines.push('', itemName(items[index]) + (optionName(option) ? ' · ' + optionName(option) : ''),
      ...result.entries.map(({ value }) => value.name + ': ' + value.detail), saleText(option));
    if (option.direction) lines.push('Rollo de 4 m: ' + amount(option.ml4, 'ML') + ' · Rollo de 2 m: ' + amount(option.ml2, 'ML'));
    option.accessories.forEach(accessory => lines.push(accessory.name + ': ' + amount(accessory.quantity, accessory.unit)));
    if (option.joins) lines.push('Requiere unión de piezas');
    if (option.total) lines.push(priceText(option));
  });
  if (total.total) lines.push('', (total.partial ? 'Subtotal general' : 'Total general') + ' con IVA: ' + formatCLP(total.total));
  return lines.join('\n');
}

function update() {
  $('#quote-items').querySelectorAll('[data-item]').forEach(button => {
    const index = Number(button.dataset.item);
    button.textContent = (index + 1) + '. ' + itemName(items[index]);
  });
  const results = items.map(calculateProduct);
  const chosen = results.map((result, index) => selected(result, items[index]));
  const result = results[active];
  const option = chosen[active];
  if (item().type) spaceFeedback(result);
  const openingMethod = $('#opening-method');
  if (openingMethod) openingMethod.hidden = !result.entries.some(({ value }) => value?.width && value.net.n && value.partialDeduction.n);
  const total = quoteTotal(chosen);
  const open = ['math-steps', 'alternatives', 'schemes'].filter(id => $('#' + id)?.open);
  const alternativeFocused = document.activeElement?.id === 'alternative';
  const output = option ? renderOption(result, option) : '<div class="empty"><h3>' + (item().type ? 'Completa los datos' : 'Selecciona un producto') +
    '</h3><p>' + escape(result.errors.join(' ') || 'Elige un tipo de producto para empezar la cotización.') + '</p></div>';
  const quoteOverview = items.length > 1 ? '<dl class="stats quote-summary">' + items.map((entry, index) =>
    stat((index + 1) + '. ' + itemName(entry), chosen[index]
      ? amount(chosen[index].purchase, chosen[index].unit) + (chosen[index].total ? ' · ' + priceText(chosen[index]) : '')
      : 'Por completar')).join('') + '</dl>' : '';
  $('#output').innerHTML = output + quoteOverview + (total.total
    ? '<div class="quote-total">' + escape(total.partial ? 'Subtotal general con IVA' : 'Total general con IVA') +
      '<strong>' + formatCLP(total.total) + '</strong></div>' : '');
  open.forEach(id => { if ($('#' + id)) $('#' + id).open = true; });
  if (alternativeFocused) $('#alternative')?.focus();
  if (option) $('#output').querySelectorAll('[data-diagram]').forEach(canvas => {
    const layout = option.layouts[Number(canvas.dataset.diagram)];
    drawDiagram(canvas, layout.row, layout);
  });
  $('#copy').disabled = !chosen.some(Boolean);
  copiedText = $('#copy').disabled ? '' : quoteText(results, chosen, total);
  $('#feedback').textContent = '';
  $('#copy-fallback').replaceChildren();
}

function rememberDisclosures() {
  $('#spaces').querySelectorAll('[data-space]').forEach(article => {
    const space = item().spaces.find(entry => entry.id === Number(article.dataset.space));
    if (space) space.showDeduction = article.querySelector('[data-opening]')?.open;
  });
}
function changeProductType(type) {
  items[active] = blankItem(type);
  render();
  $('#quote-type').focus();
}
function setSpaceField(article, key, value) {
  const space = item().spaces.find(entry => entry.id === Number(article.dataset.space));
  const extra = /^opening-(\d+)-(height|width|unit)$/.exec(key);
  if (extra) space.extraOpenings[Number(extra[1])][extra[2]] = value;
  else {
    space[key] = value;
    if (key === 'method' && value === 'direct' && space.deductionMethod === 'corner') space.deductionMethod = 'dimensions';
  }
}
$('#calculator').addEventListener('input', event => {
  const target = event.target;
  const key = target.dataset.field;
  if (!key || target.type !== 'text') return;
  const scope = target.closest('[data-space]');
  if (scope) setSpaceField(scope, key, target.value);
  else if (key === 'title') item().title = target.value;
  else if (key === 'waste') {
    item().waste = target.value;
    item().customWaste = true;
  } else if (target.id.startsWith('price-')) item().prices[key] = target.value;
  else item().product[key] = target.value;
  dirty = true;
  update();
});
$('#calculator').addEventListener('change', event => {
  const target = event.target;
  if (target.type !== 'radio' && target.type !== 'checkbox' && target.tagName !== 'SELECT') return;
  const { name, value } = target;
  if (target.id === 'quote-type') {
    if (item().type && dirty && !window.confirm('¿Cambiar el tipo y limpiar los datos de este producto?')) {
      target.value = item().type;
      return;
    }
    dirty = true;
    changeProductType(value);
    return;
  }
  dirty = true;
  rememberDisclosures();
  const article = target.closest('[data-space]');
  if (article) {
    const space = item().spaces.find(entry => entry.id === Number(article.dataset.space));
    setSpaceField(article, target.dataset.field || name.slice(('space' + space.id + '-').length), value);
  } else if (target.dataset.accessory) item().product.accessories[target.dataset.accessory] = target.checked;
  else {
    const key = target.dataset.field || name.slice('product-'.length);
    const previousUnit = priceUnit(item().type, item().product);
    item().product[key] = value;
    if (previousUnit !== priceUnit(item().type, item().product)) item().prices.product = '';
    if (key === 'installation' && !item().customWaste) item().waste = String(suggestedWaste(item().type, value));
    item().alternative = null;
  }
  render();
  const replacement = target.id ? document.getElementById(target.id) : target.dataset.accessory
    ? document.querySelector('[data-accessory="' + target.dataset.accessory + '"]')
    : [...document.getElementsByName(name)].find(control => control.value === value);
  replacement?.focus({ preventScroll: true });
});
$('#output').addEventListener('change', event => {
  if (event.target.id !== 'alternative') return;
  item().alternative = Number(event.target.value);
  update();
});
$('#calculator').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if ('addOpening' in button.dataset || 'removeOpening' in button.dataset) {
    rememberDisclosures();
    const space = item().spaces.find(entry => entry.id === Number(button.closest('[data-space]').dataset.space));
    space.extraOpenings ??= [];
    if ('addOpening' in button.dataset) space.extraOpenings.push({ unit: 'm' });
    else space.extraOpenings.splice(Number(button.dataset.removeOpening), 1);
    dirty = true;
    render();
    if ('addOpening' in button.dataset) $('#space' + space.id + '-opening-' + (space.extraOpenings.length - 1) + '-height').focus();
    else $('#spaces [data-space="' + space.id + '"] [data-add-opening]').focus();
    return;
  }
  const { item: index, removeSpace } = button.dataset;
  if (!(index !== undefined || removeSpace || ['addItem', 'removeItem'].some(key => key in button.dataset) || button.id === 'add')) return;
  rememberDisclosures();
  if (index !== undefined) active = Number(index);
  else if ('addItem' in button.dataset) {
    items.push(blankItem());
    active = items.length - 1;
  } else if ('removeItem' in button.dataset) {
    if (!window.confirm('¿Quitar este producto de la cotización?')) return;
    items.splice(active, 1);
    active = Math.min(active, items.length - 1);
  } else if (removeSpace) item().spaces = item().spaces.filter(space => space.id !== Number(removeSpace));
  else item().spaces.push(blankSpace(item().type));
  if (index === undefined) dirty = true;
  render();
  if (button.id === 'add') $('#space' + item().spaces.at(-1).id + '-name').focus();
  else if (removeSpace) $('#add').focus();
  else $('#quote-type').focus();
});
$('#clear').addEventListener('click', () => {
  if (dirty && !window.confirm('¿Quieres limpiar la cotización y borrar los datos ingresados?')) return;
  reset();
  render();
  $('#quote-type').focus();
});
$('#copy').addEventListener('click', async () => {
  const text = copiedText;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    $('#feedback').textContent = 'Cotización copiada.';
    return;
  } catch {
    const area = document.createElement('textarea');
    area.readOnly = true;
    area.setAttribute('aria-label', 'Cotización para copiar');
    area.value = text;
    $('#copy-fallback').replaceChildren(area);
    area.focus();
    area.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch { /* El texto queda seleccionado. */ }
    if (done) $('#copy-fallback').replaceChildren();
    $('#feedback').textContent = done ? 'Cotización copiada.' : 'Usa la opción Copiar de tu teléfono con el texto seleccionado.';
  }
});
render();
