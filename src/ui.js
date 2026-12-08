// Íconos de interfaz dibujados con trazos vectoriales.
const paths = {
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z M3 12l9 5 9-5 M3 16l9 5 9-5"/>',
  ruler: '<path d="m3 15 12-12 6 6L9 21Z M8 10l2 2m2-6 2 2m-2 6 2 2m2-6 2 2"/>',
  box: '<path d="m12 3 9 4.5v9L12 21l-9-4.5v-9L12 3Z M3 7.5l9 4.5 9-4.5M12 12v9M7.5 5.25l9 4.5"/>',
  percent: '<path d="m5 19 14-14"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.6 7M3 5v6h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  calculator: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h1m6 0h1m-8 4h1m6 0h1"/>',
  area: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 16 8-8m-5 0h5v5"/>',
  line: '<path d="M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4"/>',
  grass: '<path d="M3 19h18M7 19c0-4-1-7-4-10m9 10c0-6 0-10-3-14m3 14c0-5 2-8 6-12m-1 12c0-3 2-5 4-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14m-2 0-1 13H8L7 7m3 0V4h4v3m-3 4v5m2-5v5"/>'
};
export const icon = name => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
export const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const help = (id, title, text) => `<button class="help" type="button" aria-label="Ayuda sobre ${title}" popovertarget="help-${id}">${icon('info')}</button><span class="help-pop" id="help-${id}" popover>${text}</span>`;

export function choices(name, options, value, extra = '') {
  return `<div class="choices ${extra}">${options.map(([key, title, example, graphic]) =>
    `<label class="option">${graphic ? icon(graphic) : ''}<input type="radio" name="${name}" value="${key}" ${value === key ? 'checked' : ''}><span class="option-text">${title}${example ? '<small>' + example + '</small>' : ''}</span></label>`).join('')}</div>`;
}
export function field(scope, key, title, value, { placeholder = '0', text = false, hint = '', options = null, full = false } = {}) {
  const id = scope + '-' + key;
  const attrs = `id="${id}" name="${id}" data-field="${key}"`;
  return `<div class="${full ? 'full' : ''}"><div class="label-text"><label for="${id}">${title}</label>${hint ? help(id, title, hint) : ''}</div><div class="field">${options
    ? `<select ${attrs}>${options.map(([key, label]) => `<option value="${key}" ${value === key ? 'selected' : ''}>${label}</option>`).join('')}</select>`
    : `<input type="text" ${attrs} value="${escape(value)}" placeholder="${placeholder}" ${text ? 'maxlength="100"' : 'inputmode="decimal" maxlength="32"'}>`}</div><p id="error-${id}" class="error" hidden></p></div>`;
}

export function drawDiagram(canvas, row, layout, linear = false) {
  const ctx = canvas.getContext('2d');
  const maxWidth = 310;
  const maxHeight = 125;
  const rectangular = row.width && row.length;
  const ratio = rectangular ? row.width.div(row.length).number() : 6;
  const width = Math.min(maxWidth, maxHeight * ratio);
  const height = rectangular ? Math.min(maxHeight, maxWidth / ratio) : 28;
  canvas.height = Math.ceil(height + 16);
  const x = (canvas.width - width) / 2;
  const y = 8;
  ctx.fillStyle = '#eee0d0';
  ctx.fillRect(x, y, width, height);
  if (layout?.columns) {
    const cellWidth = width * layout.pieceWidth.div(row.width).number();
    const cellHeight = height * layout.pieceLength.div(row.length).number();
    if (cellWidth >= 2 && cellHeight >= 2) {
      ctx.fillStyle = '#d6b69b';
      if (width % cellWidth > 0.4 && cellWidth - width % cellWidth > 0.4)
        ctx.fillRect(x + width - width % cellWidth, y, width % cellWidth, height);
      if (height % cellHeight > 0.4 && cellHeight - height % cellHeight > 0.4)
        ctx.fillRect(x, y + height - height % cellHeight, width, height % cellHeight);
      ctx.strokeStyle = '#95745b';
      ctx.beginPath();
      for (let offset = cellWidth; offset < width - 0.4; offset += cellWidth) {
        ctx.moveTo(x + offset, y); ctx.lineTo(x + offset, y + height);
      }
      for (let offset = cellHeight; offset < height - 0.4; offset += cellHeight) {
        ctx.moveTo(x, y + offset); ctx.lineTo(x + width, y + offset);
      }
      ctx.stroke();
    }
  }
  if (linear && !rectangular && row.deduction.n) {
    ctx.fillStyle = '#d6b69b';
    const netWidth = width * row.net.div(row.gross).number();
    ctx.fillRect(x + netWidth, y, width - netWidth, height);
  }
  ctx.strokeStyle = '#75513b';
  ctx.strokeRect(x, y, width, height);
}
