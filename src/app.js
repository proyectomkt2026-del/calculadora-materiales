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
      spacingUnit: 'm', installation: 'straight', sale: ['surface', 'floor'].includes(type) ? 'box' : 'unit',
      yieldUnit: ['surface', 'floor', 'ceramic'].includes(type) ? 'box' : 'piece',
      orientation: 'vertical', linearMethod: 'global', accessories: {}, confirmLayout: true,
      ...(type === 'turf' ? { rollWidths: [], fiber: '', seams: '' } : {}) },
    waste: type ? '0' : '', alternative: null };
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
  const methods = type === 'turf' ? [['dimensions', 'Tengo largo y ancho'], ['direct', 'Solo sé los m²']] : linear ? [['direct', 'Ingresar longitud'], ['dimensions', 'Calcular perímetro']]
    : [['dimensions', 'Ingresar dimensiones'], ['direct', 'Ingresar m²']];
  const deductionMethod = space.deductionMethod || 'direct';
  const deductionFields = linear || deductionMethod === 'direct'
    ? sectionFields(input('deduction', linear ? 'Longitud a descontar (' + space.unit + ')' : 'Superficie a descontar (m²)', { full: true, placeholder: 'Opcional' }))
    : '<div class="fields dimensions">' + input('deductionHeight', 'Alto de la abertura') +
      input('deductionWidth', 'Ancho de la abertura') + input('deductionUnit', 'Unidad de la abertura', { options: units }) + '</div>';
  const openings = !linear ? (space.extraOpenings ?? []).map((opening, i) =>
    `<div class="space extra-opening"><div class="space-head"><h3>Abertura ${i + 2}</h3>
      <button type="button" class="remove" data-remove-opening="${i}" aria-label="Eliminar abertura adicional ${i + 1}">${icon('trash')}</button></div>
      ${sectionFields(field(scope, 'opening-' + i + '-method', 'Cómo ingresar la abertura', opening.method || 'dimensions',
        { options: [['dimensions', 'Ancho × alto'], ['direct', 'Ingresar m²']] }))}
      ${opening.method === 'direct' ? sectionFields(field(scope, 'opening-' + i + '-area', 'Área de la abertura (m²)', opening.area))
        : `<div class="fields dimensions">${field(scope, 'opening-' + i + '-height', 'Alto', opening.height)}
      ${field(scope, 'opening-' + i + '-width', 'Ancho', opening.width)}
      ${field(scope, 'opening-' + i + '-unit', 'Unidad', opening.unit, { options: units })}</div>`}
    </div>`).join('') : '';
  return `<article class="space" data-space="${space.id}">
    <div class="space-head"><h3>${linear ? 'Tramo' : divider ? 'Vano' : 'Espacio'} ${index + 1}</h3><output id="net-${scope}"></output>
      <button type="button" class="remove" data-remove-space="${space.id}" aria-label="Eliminar espacio ${index + 1}">${icon('trash')}</button></div>
    ${(['area', 'linear'].includes(geometry) || type === 'turf') ? group(scope + '-method', 'Forma de ingreso', methods, space.method) : ''}
    ${sectionFields(input('name', 'Nombre del espacio (opcional)', { text: true, full: true, placeholder: 'Ej. Living' }))}
    ${sizes}
    ${divider || type === 'fence' ? '' : `<details data-opening ${space.showDeduction ? 'open' : ''}>
      <summary>${linear ? 'Descontar puertas, pasos u otros sectores' : 'Descontar puertas o ventanas'}</summary>
      ${linear ? '' : group(scope + '-deductionMethod', 'Forma de ingreso del descuento',
        [['direct', 'Ingresar m²'], ['dimensions', 'Calcular alto × ancho'],
          ...(type === 'panel' && rect ? [['corner', 'Banqueta en esquina inferior derecha']] : [])], deductionMethod)}
      ${linear ? '' : '<p class="section-hint">Descuenta solo la superficie que realmente quedará sin cubrir. Una puerta sobre un piso que se revestirá no se descuenta.</p>'}
    ${deductionFields}
      ${linear ? '' : '<button type="button" class="quiet add-opening" data-clear-opening>Quitar primer descuento</button>'}
      ${openings}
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
  const seamsOptions = [['', 'Por confirmar'], ['yes', 'Sí, se permiten'], ['no', 'No se permiten']];
  if (type === 'turf') {
    if (item().spaces.some(space => space.method === 'direct')) {
      $('#product').innerHTML = '<p class="section-hint">Estás usando m² como referencia. Para calcular los cortes y el rollo, cambia cada espacio a «Tengo largo y ancho».</p>';
      return;
    }
    $('#product').innerHTML = '<fieldset class="group"><legend>Anchos de rollo disponibles</legend><div class="choices">' +
      ['2', '4'].map(width => `<label class="option"><input type="checkbox" data-roll-width="${width}"
        ${p.rollWidths.includes(width) ? 'checked' : ''}> ${width} m</label>`).join('') + '</div></fieldset>' +
      sectionFields(input('maxRoll', 'Largo máximo del rollo') + select('rollUnit', 'Unidad del largo', units) +
        select('fiber', 'Sentido de las fibras', [['', 'Selecciona el sentido'], ['length', 'Franjas en el sentido del largo'],
          ['width', 'Franjas en el sentido del ancho'], ['compare', 'Puedo instalar en ambos sentidos y compararlos']]) +
        select('seams', '¿Se permiten empalmes o uniones?', seamsOptions));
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
  const quick = type === 'surface' || type === 'linear';
  if (quick) {
    const inputTitle = linear ? 'Largo de cada tira' : 'Rendimiento (' + (p.yieldUnit === 'box' ? 'm² por caja' : 'm² por pieza') + ')';
    const basic = byYield ? (linear ? sectionFields(input('coverage', inputTitle) + select('coverageUnit', 'Unidad de la tira', units))
      : (p.sale === 'box' ? radio('yieldUnit', '¿Cómo se informa el rendimiento?', [['box', 'm² por caja'], ['piece', 'm² por pieza']]) : '') +
        sectionFields(input('coverage', inputTitle, { full: true }))) : '';
    const advanced = radio('method', 'Datos del producto', [['yield', linear ? 'Largo de la tira' : 'Rendimiento'], ['dimensions', 'Dimensiones de la pieza']]) +
      (byYield ? '' : sectionFields((linear ? '' : input('width', 'Ancho útil de la pieza')) + input('length', 'Largo de la pieza') + unit)) +
      (!linear && !byYield ? panelOptions(p, radio, select, seamsOptions) : '') +
      (linear ? radio('linearMethod', 'Aprovechamiento de cortes', [['global', 'Global'], ['independent', 'Por tramo independiente']]) +
        sectionFields(input('cornerCount', 'Cantidad de esquinas (opcional)')) : '');
    const sale = radio('sale', '¿Cómo se vende el producto?', [['unit', 'Por unidad'], ['box', 'Por caja']]);
    const packing = p.sale === 'box' && !directBox ? sectionFields(input('boxSize', linear ? 'Tiras por caja' : 'Unidades por caja')) : '';
    $('#product').innerHTML = sale + basic + packing + '<details id="piece-advanced"' + (!byYield ? ' open' : '') +
      '><summary>Opciones avanzadas del producto</summary>' + advanced + '</details>';
    return;
  }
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
  if (type === 'panel' && !byYield) html += panelOptions(p, radio, select, seamsOptions);
  if (linear) html += radio('linearMethod', 'Método de cálculo', [['global', 'Global'], ['independent', 'Por tramo independiente']]) +
    sectionFields(input('cornerCount', 'Cantidad de esquinas (opcional)'));
  $('#product').innerHTML = html;
}

function panelOptions(p, radio, select, seamsOptions) {
  return radio('orientation', 'Sentido de instalación', [['vertical', 'Vertical'], ['horizontal', 'Horizontal'], ['compare', 'Comparar ambos sentidos']]) +
    group('product-openingMethod', 'Método', [['grid', 'Distribución por piezas'], ['net', 'Estimación por m² netos']], p.openingMethod || 'grid') +
    sectionFields(select('seams', '¿Se permiten uniones de piezas?', seamsOptions)) +
    `<label class="option confirm-width"><input type="checkbox" data-product-toggle="usefulWidthConfirmed"
      ${p.usefulWidthConfirmed ? 'checked' : ''}> Confirmé el ancho útil y el sentido</label>`;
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
  const advancedProductOpen = $('#piece-advanced')?.open;
  const labels = [['', 'Sin tipo especializado'], ...Object.entries(types).filter(([key]) => key !== 'surface').map(([key, value]) => [key, value.name])];
  $('#quote-items').innerHTML = '<div class="quote-tabs">' + items.map((entry, index) =>
    `<button type="button" class="outline quote-tab" data-item="${index}" aria-pressed="${index === active}">
      ${index + 1}. ${escape(itemName(entry))}</button>`).join('') +
    '</div><button type="button" class="outline" data-add-item>+ Agregar producto</button>' +
    (items.length > 1 ? '<button type="button" class="quiet" data-remove-item>Quitar este producto</button>' : '');
  const modes = [['dimensions', 'Ingresar dimensiones'], ['direct', 'Ingresar m² directamente'],
    ['linear', 'Ingresar metros lineales'], ['turf', 'Pasto en rollo']];
  $('#modes').innerHTML = '<div class="cover-options">' + modes.map(([key, label]) =>
    `<button type="button" class="outline" data-cover="${key}" aria-pressed="${data.cover === key}">${label}</button>`).join('') + '</div>';
  $('#advanced-type').innerHTML = sectionFields(field('quote', 'type', 'Cálculo especializado (opcional)',
    data.type === 'surface' ? '' : data.type, { options: labels, full: true }) + (data.type
    ? field('quote', 'title', 'Nombre del producto o zona (opcional)', data.title, { full: true, text: true }) : ''));
  ['space-card', 'product-card', 'waste-card', 'price-card'].forEach(id => { $('#' + id).hidden = !data.type; });
  $('#accessory-card').hidden = true;
  if (data.type) {
    $('#spaces').innerHTML = data.spaces.map(renderSpace).join('');
    $('#product-title + p').hidden = true;
    renderProduct();
    if (advancedProductOpen && $('#piece-advanced')) $('#piece-advanced').open = true;
    $('#waste-card').hidden = data.type === 'divider';
    $('#waste').innerHTML = sectionFields(field('quote', 'waste', 'Merma (%)', data.waste) +
      `<div class="waste-suggestions"><button type="button" class="quiet" data-waste-suggest="${data.type === 'surface' ? 5 :
        suggestedWaste(data.type, data.product.installation)}">Usar ${data.type === 'surface' ? 5 : suggestedWaste(data.type, data.product.installation)}%</button>
      <button type="button" class="quiet" data-waste-suggest="0">Usar 0%</button></div>`);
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
    : option.unit === 'tiras' && option.purchase.n === 1n ? 'tira'
    : option.unit === 'unidades' && option.purchase.n === 1n ? 'unidad' : option.unit;
  if (option.blocked) return 'Falta validar la instalación';
  return (option.estimated ? 'Estimación: ' : 'Vender: ') + amount(option.purchase, unit);
}
function priceText(option) {
  return option.total ? formatCLP(option.total) + (option.pricePartial ? ' (subtotal con IVA)' : ' (IVA incluido)') : '';
}

function spaceFeedback(result) {
  result.entries.forEach((entry, index) => {
    const space = item().spaces[index];
    const scope = 'space' + space.id;
    const measured = entry.value;
    const engaged = ['length', 'width', 'area', 'deduction', 'deductionHeight', 'deductionWidth'].some(key => space[key]) || space.extraOpenings?.length;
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

function optionWarnings(result, option) {
  return [...new Set([...result.warnings, ...(option.warnings || []),
    ...(option.joins && !option.warnings?.some(warning => warning.includes('Requiere unión')) ? ['Requiere unión de piezas'] : [])])];
}
function rollNotes(option) {
  if (!option.direction) return [];
  return option.layouts.filter(layout => layout.strips.n).map(layout => {
    const widths = [[layout.wide, '4 m'], [layout.narrow, '2 m']]
      .filter(([count]) => count.n).map(([count, width]) => fmt(count) + ' de ' + width).join(' y ');
    const cuts = layout.segments.n === 1n ? fmt(layout.strips) + ' cortes de ' + amount(layout.cut, 'm')
      : fmt(layout.segments) + ' cortes por franja: ' + (layout.segments.n - 1n).toLocaleString('es-CL') +
        ' de ' + amount(option.max, 'm') + ' y uno de ' + amount(layout.last, 'm');
    const lateral = layout.strips.n - 1n;
    return layout.row.name + ': ' + amount(layout.strips, 'franjas') + ' (' + widths + '), ' + cuts +
      '. ' + lateral + (lateral === 1n ? ' unión entre franjas' : ' uniones entre franjas') +
      (layout.segments.n > 1n ? '. Uniones transversales a intervalos de ' + amount(option.max, 'm') + ' dentro de cada franja' : '') + '.';
  });
}
function rollQuantities(option) {
  return [[option.ml4, 'Rollo de 4 m'], [option.ml2, 'Rollo de 2 m']].filter(([value]) => value.n);
}
function boxText(option) {
  const comparison = option.boxComparison;
  return comparison ? 'Sin descuento: ' + amount(comparison.before, 'cajas') + ' / Con descuento: ' +
    amount(comparison.after, 'cajas') : '';
}
function renderAlternatives(result, option) {
  if (result.options.length < 2) return '';
  return `<div class="alternatives"><div class="label-text"><label for="alternative">Alternativa para la cotización</label></div>
    <div class="field"><select id="alternative">${result.options.map((candidate, index) =>
      `<option value="${index}" ${candidate === option ? 'selected' : ''}>${escape(optionName(candidate))} ·
        ${escape(candidate.blocked ? 'requiere validar uniones' : candidate.direction ? amount(candidate.acquired, 'm²') : amount(candidate.purchase, candidate.unit))}
        ${candidate.recommended ? ' · menor m²' : ''}</option>`).join('')}</select></div>
    <details id="alternatives"><summary>Comparar alternativas</summary><dl class="stats">${result.options.map(candidate =>
      stat(optionName(candidate) + (candidate.recommended ? ' · menor m²' : ''), candidate.blocked ? 'Requiere unión de piezas · sin cantidad definitiva' : candidate.direction
        ? amount(candidate.acquired, 'm²') + ' · ' + amount(candidate.purchase, 'ML') + ' · cinta ' + amount(candidate.accessories[0].quantity, 'ML')
        : amount(candidate.purchase, candidate.unit) + (candidate.joins ? ' · requiere unión' : ''))).join('')}</dl></details></div>`;
}

function renderOption(result, option) {
  const warnings = optionWarnings(result, option);
  let html = '<div class="purchase"><strong>' + escape(saleText(option)) + '</strong>' +
    (optionName(option) ? '<span>' + escape(optionName(option)) + '</span>' : '') +
    (option.method ? '<span>' + escape(option.method) + '</span>' : '') + '</div>';
  if (warnings.length) html += '<ul class="warnings">' + list(warnings) + '</ul>';
  if (option.blocked) return html + renderAlternatives(result, option) +
    (option.direction ? '<ul class="operations">' + list(rollNotes(option)) + '</ul>' : '');
  if (option.boxComparison) html += '<p class="box-comparison"><strong>' + escape(boxText(option)) + '</strong>' +
    (option.boxComparison.reason ? '<br>' + escape(option.boxComparison.reason) : '') + '</p>';
  const measuredLabel = result.unit === 'm²' ? 'Superficie a cubrir' : result.type === 'divider' ? 'Ancho del vano' : 'Longitud a cubrir';
  html += '<dl class="stats">' + stat(measuredLabel, amount(result.net, result.unit)) +
    (result.type === 'divider' ? '' : stat('Merma adicional', fmt(result.percentage) + '%')) +
    (result.type === 'fence' ? stat('Superficie del cerco', amount(result.gross, 'm²')) : '') +
    (option.direction ? rollQuantities(option).map(([value, name]) => stat(name, amount(value, 'ML'))).join('') : '') +
    (option.boxComparison ? stat('Superficie con merma', amount(option.boxComparison.required, 'm²')) : '') +
    (option.piecesRequired ? stat('Piezas necesarias', fmt(option.piecesRequired)) +
      stat('Unidades por caja', fmt(option.boxSize)) + stat('Piezas en las cajas', fmt(option.piecesPacked)) : '') +
    (result.type === 'divider' ? stat('Altura fija de las piezas', '2,40 m') : '') +
    stat(result.type === 'divider' ? 'Ancho teórico con separaciones' : 'Material vendido', amount(option.acquired, option.coverageUnit)) +
    stat('Sobrante estimado', amount(option.surplus, option.coverageUnit)) +
    option.accessories.map(accessory => stat(accessory.name, amount(accessory.quantity, accessory.unit))).join('') +
    (option.total ? stat('Total de este producto', priceText(option)) : '') + '</dl>';
  const details = result.entries.map(({ value }) => value.name + ': ' + value.detail);
  if (option.direction) html += '<ul class="operations">' + list(rollNotes(option)) + '</ul>';
  html += renderAlternatives(result, option);
  html += '<details id="math-steps"><summary>¿Cómo se calculó?</summary><ol class="operations">' +
    list([...details, ...option.steps.map(step => step.replaceAll('techo(', 'redondear hacia arriba ('))]) +
    '</ol></details>';
  if (option.layouts?.some(layout => layout.columns)) html += '<details id="schemes"><summary>Ver esquemas orientativos</summary>' +
    option.layouts.map((layout, index) => layout.columns
      ? `<figure class="diagram"><canvas width="330" height="48" data-diagram="${index}" role="img" aria-label="Cuadrícula de ${escape(layout.row.name)}"></canvas><figcaption>${escape(layout.row.name)} · ${fmt(layout.columns)} × ${fmt(layout.lines)}</figcaption></figure>` : '').join('') + '</details>';
  return html;
}

function quoteText(results, chosen, total) {
  const unfinished = chosen.some(option => !option || option.blocked || option.estimated);
  const lines = [unfinished ? 'Borrador de materiales · partidas pendientes de validar' : 'Cotización de materiales'];
  results.forEach((result, index) => {
    const option = chosen[index];
    lines.push('', itemName(items[index]) + (option && optionName(option) ? ' · ' + optionName(option) : ''));
    if (!option && result.areaReference) {
      lines.push('Superficie de referencia: ' + amount(result.areaReference, 'm²') + ' con la merma aplicada.',
        'Los cortes y la cantidad de rollo quedan pendientes.', ...result.warnings.map(warning => 'Aviso: ' + warning));
      return;
    }
    if (!option) {
      lines.push('Pendiente: ' + (result.errors.join(' ') || 'Completa los datos de la partida.'));
      result.entries.filter(entry => entry.error).forEach(entry => lines.push(entry.error));
      return;
    }
    lines.push(...result.entries.map(({ value }) => value.name + ': ' + value.detail), saleText(option));
    if (option.method) lines.push('Método: ' + option.method);
    if (result.percentage) lines.push('Merma: ' + fmt(result.percentage) + '%');
    if (option.boxComparison) lines.push(boxText(option), 'Superficie con merma: ' + amount(option.boxComparison.required, 'm²'));
    if (option.boxComparison?.reason) lines.push(option.boxComparison.reason);
    if (!option.blocked && option.piecesRequired) lines.push('Piezas necesarias: ' + fmt(option.piecesRequired) +
      ' · ' + fmt(option.boxSize) + ' por caja · ' + fmt(option.piecesPacked) + ' piezas en total');
    if (!option.blocked && option.direction) {
      rollQuantities(option).forEach(([value, name]) => lines.push(name + ': ' + amount(value, 'ML')));
      lines.push('Superficie comprada: ' + amount(option.acquired, 'm²'), ...rollNotes(option));
    }
    if (!option.blocked) option.accessories.forEach(accessory => lines.push(accessory.name + ': ' + amount(accessory.quantity, accessory.unit)));
    optionWarnings(result, option).forEach(warning => lines.push('Aviso: ' + warning));
    if (option.total) lines.push(priceText(option));
  });
  if (total.total) lines.push('', (total.partial || unfinished ? 'Subtotal general' : 'Total general') + ' con IVA: ' + formatCLP(total.total));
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
  const total = quoteTotal(chosen.map(option => option?.blocked ? null : option));
  const open = ['math-steps', 'alternatives', 'schemes'].filter(id => $('#' + id)?.open);
  const alternativeFocused = document.activeElement?.id === 'alternative';
  const reference = result.areaReference ? '<div class="purchase"><strong>' + escape(amount(result.areaReference, 'm²')) +
    '</strong><span>Superficie de referencia con merma</span></div><p class="section-hint">' +
    'Para calcular la cantidad de rollo y los cortes, cambia a «Tengo largo y ancho» y usa esas medidas.</p>' +
    '<dl class="stats">' + stat('Superficie neta', amount(result.net, 'm²')) +
    stat('Merma adicional', fmt(result.percentage) + '%') + '</dl>' +
    (result.warnings.length ? '<ul class="warnings">' + list(result.warnings) + '</ul>' : '') : '';
  const output = option ? renderOption(result, option) : reference || '<div class="empty"><h3>' + (item().type ? 'Completa los datos' : 'Elige qué necesitas cubrir') +
    '</h3><p>' + escape(result.errors.join(' ') || 'Selecciona cómo quieres ingresar las medidas.') + '</p></div>';
  const quoteOverview = items.length > 1 ? '<dl class="stats quote-summary">' + items.map((entry, index) =>
    stat((index + 1) + '. ' + itemName(entry), chosen[index]?.blocked ? 'Pendiente de validar' : chosen[index]
      ? amount(chosen[index].purchase, chosen[index].unit) + (chosen[index].total ? ' · ' + priceText(chosen[index]) : '')
      : results[index].areaReference ? 'Referencia: ' + amount(results[index].areaReference, 'm²') : 'Por completar')).join('') + '</dl>' : '';
  $('#output').innerHTML = output + quoteOverview + (total.total
    ? '<div class="quote-total">' + escape(total.partial ? 'Subtotal general con IVA' : 'Total general con IVA') +
      '<strong>' + formatCLP(total.total) + '</strong></div>' : '');
  open.forEach(id => { if ($('#' + id)) $('#' + id).open = true; });
  if (alternativeFocused) $('#alternative')?.focus();
  if (option) $('#output').querySelectorAll('[data-diagram]').forEach(canvas => {
    const layout = option.layouts[Number(canvas.dataset.diagram)];
    drawDiagram(canvas, layout.row, layout);
  });
  $('#copy').disabled = !chosen.some(Boolean) && !results.some(result => result.areaReference);
  $('#copy').textContent = chosen.some(option => !option || option.blocked || option.estimated) && !$('#copy').disabled
    ? 'Copiar borrador para WhatsApp' : 'Copiar para WhatsApp';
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
function changeProductType(type, cover) {
  items[active] = blankItem(type);
  if (cover) {
    item().cover = cover;
    if (cover === 'linear') item().product.quick = true;
    item().waste = '0';
    if (cover === 'direct') item().spaces[0].method = 'direct';
  }
  render();
  if (cover) document.querySelector('[data-cover="' + cover + '"]').focus();
  else $('#quote-type').focus();
}
function setSpaceField(article, key, value) {
  const space = item().spaces.find(entry => entry.id === Number(article.dataset.space));
  const extra = /^opening-(\d+)-(height|width|unit|area|method)$/.exec(key);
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
  } else if (target.dataset.rollWidth) {
    const widths = item().product.rollWidths;
    item().product.rollWidths = target.checked ? [...widths, target.dataset.rollWidth] : widths.filter(width => width !== target.dataset.rollWidth);
    item().alternative = null;
  } else if (target.dataset.productToggle) item().product[target.dataset.productToggle] = target.checked;
  else if (target.dataset.accessory) item().product.accessories[target.dataset.accessory] = target.checked;
  else {
    const key = target.dataset.field || name.slice('product-'.length);
    const previousUnit = priceUnit(item().type, item().product);
    const product = item().product;
    const previousYield = product.yieldUnit;
    product[key] = value;
    if (key === 'sale' && value === 'unit' && item().type === 'surface') product.yieldUnit = 'piece';
    if (previousYield !== product.yieldUnit) product.coverage = '';
    if (previousUnit !== priceUnit(item().type, item().product)) item().prices.product = '';
    item().alternative = null;
  }
  render();
  const replacement = target.id ? document.getElementById(target.id) : target.dataset.accessory
    ? document.querySelector('[data-accessory="' + target.dataset.accessory + '"]')
    : [...document.getElementsByName(name)].find(control => control.value === value);
  const checkbox = target.dataset.rollWidth ? document.querySelector('[data-roll-width="' + target.dataset.rollWidth + '"]')
    : target.dataset.productToggle ? document.querySelector('[data-product-toggle="' + target.dataset.productToggle + '"]') : null;
  (replacement || checkbox)?.focus({ preventScroll: true });
});
$('#output').addEventListener('change', event => {
  if (event.target.id !== 'alternative') return;
  item().alternative = Number(event.target.value);
  update();
});
$('#calculator').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if ('cover' in button.dataset) {
    const cover = button.dataset.cover;
    if (item().cover === cover) return;
    const type = cover === 'linear' || cover === 'turf' ? cover : 'surface';
    rememberDisclosures();
    if (item().type === 'surface' && type === 'surface') {
      item().cover = cover;
      if (item().spaces.length) item().spaces[0].method = cover;
      render();
      document.querySelector('[data-cover="' + cover + '"]').focus();
    } else {
      if (item().type && item().spaces.some(space => space.length || space.width || space.area) &&
        !window.confirm('¿Cambiar el modo y limpiar los datos de esta partida?')) return;
      changeProductType(type, cover);
    }
    dirty = true;
    return;
  }
  if ('wasteSuggest' in button.dataset) {
    item().waste = button.dataset.wasteSuggest;
    dirty = true;
    $('#quote-waste').value = item().waste;
    update();
    return;
  }
  if ('addOpening' in button.dataset || 'removeOpening' in button.dataset || 'clearOpening' in button.dataset) {
    rememberDisclosures();
    const space = item().spaces.find(entry => entry.id === Number(button.closest('[data-space]').dataset.space));
    space.extraOpenings ??= [];
    if ('addOpening' in button.dataset) space.extraOpenings.push({ unit: 'm', method: 'dimensions' });
    else if ('removeOpening' in button.dataset) space.extraOpenings.splice(Number(button.dataset.removeOpening), 1);
    else {
      for (const key of ['deduction', 'deductionWidth', 'deductionHeight']) delete space[key];
    }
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
  else {
    const space = blankSpace(item().type);
    if (item().cover === 'direct') space.method = 'direct';
    item().spaces.push(space);
  }
  if (index === undefined) dirty = true;
  render();
  if (button.id === 'add') $('#space' + item().spaces.at(-1).id + '-name').focus();
  else if (removeSpace) $('#add').focus();
  else $('#quote-type').focus();
});
$('#clear').addEventListener('click', () => {
  if (dirty && !window.confirm('¿Quieres limpiar la cotización y borrar los datos ingresados?')) return;
  reset();
  $('#product').replaceChildren();
  $('#calculator').querySelectorAll('details[open]').forEach(details => { details.open = false; });
  render();
  $('#modes button').focus();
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
