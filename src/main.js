import './style.css';
import { VALID_LINES, buildTarjaUpc, normalizeFreeCode } from './upc.js';
import { parseTarjaTexts, extractFreeCodes } from './parser.js';
import { renderBarcode, downloadBarcodePng } from './barcode.js';
import { recognizeImage } from './ocr.js';
import { addHistoryItem, clearHistory, loadHistory } from './history.js';

const state = {
  tab: 'tarja',
  linea: '53',
  campana: '',
  pallet: '',
  freeName: '',
  freeValue: '',
  freeFormat: 'CODE128',
  chips: [],
  ocrText: '',
  status: '',
  statusType: '',
  ocrBusy: false,
  history: loadHistory()
};

const app = document.querySelector('#app');
let historyTimer = 0;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function setStatus(message, type = '') {
  state.status = message;
  state.statusType = type;
  const el = document.querySelector('[data-status]');
  if (el) {
    el.textContent = message;
    el.className = `status ${type}`.trim();
  }
}

function currentTarja() {
  return buildTarjaUpc(state.linea, state.campana, state.pallet);
}

function currentFree() {
  return normalizeFreeCode(state.freeFormat, state.freeValue);
}

function persistCurrent() {
  if (state.tab === 'tarja') {
    const tarja = currentTarja();
    if (!tarja) return;
    state.history = addHistoryItem({
      mode: 'tarja',
      code: tarja.upc,
      format: 'UPC',
      label: `L${tarja.linea} · C${Number(tarja.campana)} · P${Number(tarja.pallet)}`
    });
  } else {
    const free = currentFree();
    if (!free.ok) return;
    state.history = addHistoryItem({
      mode: 'libre',
      code: free.value,
      format: free.format,
      label: state.freeName || `Código ${free.format}`
    });
  }
}

function schedulePersist() {
  window.clearTimeout(historyTimer);
  historyTimer = window.setTimeout(() => {
    persistCurrent();
    const section = document.querySelector('[data-history-list]');
    if (section) section.innerHTML = historyHtml();
    bindHistory();
  }, 700);
}

function barcodePayload() {
  if (state.tab === 'tarja') {
    const tarja = currentTarja();
    return tarja ? { value: tarja.upc, format: 'UPC', filename: `tarja-${tarja.upc}.png` } : null;
  }
  const free = currentFree();
  return free.ok ? { value: free.value, format: free.format, filename: `codigo-${free.value}.png` } : null;
}

function paintBarcode() {
  const svg = document.querySelector('#barcode');
  const payload = barcodePayload();
  if (!svg) return;
  if (!payload) {
    svg.innerHTML = '';
    return;
  }
  try {
    renderBarcode(svg, payload.value, payload.format);
  } catch (error) {
    svg.innerHTML = '';
    setStatus(error.message || 'No se pudo dibujar el código.', 'error');
  }
}

function applyTarjaParse(text) {
  const texts = Array.isArray(text) ? text : [text];
  const joined = texts.join('\n');
  const parsed = parseTarjaTexts(texts);
  state.ocrText = joined;
  state.chips = extractFreeCodes(joined);
  if (!parsed) {
    setStatus('No encontré Línea, Campaña y Pallet. Revisa la foto o escríbelos a mano.', 'error');
    render();
    return;
  }
  state.linea = parsed.linea;
  state.campana = parsed.campana;
  state.pallet = parsed.pallet;
  persistCurrent();
  setStatus(`Tarja leída: línea ${parsed.linea}, campaña ${parsed.campana}, pallet ${parsed.pallet}.`, 'ok');
  render();
}

function applyFreeParse(text) {
  state.ocrText = text;
  state.chips = extractFreeCodes(text);
  const preferred = state.chips.find((chip) => chip.kind === 'upc') || state.chips.find((chip) => chip.kind === 'digits');
  if (preferred) state.freeValue = preferred.value;
  const nameChip = state.chips.find((chip) => chip.kind === 'text');
  if (nameChip && !state.freeName) state.freeName = nameChip.value;
  persistCurrent();
  setStatus(state.chips.length ? 'Elige un número encontrado o corrige el valor.' : 'No encontré números en la foto.', state.chips.length ? 'ok' : 'error');
  render();
}

async function handlePhoto(file) {
  if (!file) return;
  state.ocrBusy = true;
  setStatus('Leyendo la foto…');
  render();
  try {
    const texts = await recognizeImage(file, (message) => {
      const progress = document.querySelector('[data-ocr-progress]');
      if (progress) {
        const pct = message.progress ? ` ${Math.round(message.progress * 100)}%` : '';
        progress.textContent = `${message.status}${pct}`;
      }
    });
    state.ocrBusy = false;
    if (state.tab === 'tarja') applyTarjaParse(texts);
    else applyFreeParse(texts.join('\n'));
  } catch (error) {
    state.ocrBusy = false;
    setStatus(error.message || 'No se pudo leer la foto.', 'error');
    render();
  }
}

function openFullscreen() {
  const payload = barcodePayload();
  if (!payload) return;
  persistCurrent();
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <button class="btn btn-dark close" type="button">Cerrar</button>
    <svg id="barcode-full"></svg>
  `;
  document.body.appendChild(overlay);
  renderBarcode(overlay.querySelector('#barcode-full'), payload.value, payload.format);
  overlay.querySelector('.close').addEventListener('click', () => overlay.remove());
  if (overlay.requestFullscreen) {
    overlay.requestFullscreen().catch(() => {});
  }
}

async function pasteIntoFree() {
  try {
    const text = await navigator.clipboard.readText();
    state.freeValue = text.trim();
    persistCurrent();
    render();
  } catch {
    setStatus('No pude pegar. Autoriza el portapapeles o escribe el código.', 'error');
  }
}

function historyHtml() {
  if (!state.history.length) {
    return '<p class="hint">Aún no hay códigos guardados en este teléfono.</p>';
  }
  return state.history
    .map(
      (item) => `
      <button class="history-item" type="button" data-history="${escapeHtml(item.id)}">
        <span>
          <strong>${escapeHtml(item.code)}</strong>
          <small>${escapeHtml(item.label)} · ${escapeHtml(item.format)}</small>
        </span>
        <small>${new Date(item.at).toLocaleString('es-CL')}</small>
      </button>`
    )
    .join('');
}

function chipsHtml() {
  if (!state.chips.length) return '';
  return `
    <p class="hint"><strong>Números encontrados</strong></p>
    <div class="chips">
      ${state.chips
        .map(
          (chip, index) =>
            `<button class="found-chip" type="button" data-chip="${index}">${escapeHtml(chip.value)}</button>`
        )
        .join('')}
    </div>
  `;
}

function photoButtons() {
  return `
    <div class="row">
      <button class="btn btn-orange" type="button" data-photo="camera" data-ocr-busy ${state.ocrBusy ? 'disabled' : ''}>Tomar foto</button>
      <button class="btn btn-dark" type="button" data-photo="gallery" data-ocr-busy ${state.ocrBusy ? 'disabled' : ''}>Elegir de la galería</button>
    </div>
    <input class="hidden" data-input="camera" type="file" accept="image/*" capture="environment" />
    <input class="hidden" data-input="gallery" type="file" accept="image/*" />
    <p class="ocr-progress" data-ocr-progress></p>
  `;
}

function tarjaView() {
  const tarja = currentTarja();
  const breakdown = tarja
    ? tarja.breakdown.map((part) => `<span>${part}</span>`).join('<span>|</span>')
    : '<span>0</span><span>|</span><span>Línea</span><span>|</span><span>Campaña</span><span>|</span><span>Pallet</span><span>|</span><span>DV</span>';

  return `
    <section class="card">
      <label>Línea</label>
      <div class="line-grid">
        ${VALID_LINES.map(
          (line) =>
            `<button class="line-btn ${state.linea === line ? 'active' : ''}" type="button" data-line="${line}">${line}</button>`
        ).join('')}
      </div>
      <input id="linea" type="text" inputmode="numeric" maxlength="2" value="${escapeHtml(state.linea)}" />
      <div class="fields" style="margin-top:12px">
        <div>
          <label for="campana">Campaña</label>
          <input id="campana" type="text" inputmode="numeric" maxlength="4" value="${escapeHtml(state.campana)}" placeholder="Ej. 319" />
        </div>
        <div>
          <label for="pallet">Pallet</label>
          <input id="pallet" type="text" inputmode="numeric" maxlength="4" value="${escapeHtml(state.pallet)}" placeholder="Ej. 6" />
        </div>
      </div>
      <p class="hint">Campaña y pallet se rellenan con ceros a la izquierda al armar el UPC-A.</p>
      ${photoButtons()}
      <p class="hint">Revisa el número y corrige cualquier dígito si hace falta.</p>
      ${chipsHtml()}
    </section>
    <section class="card">
      <label>Desglose en vivo</label>
      <div class="breakdown">${breakdown}</div>
      <p class="upc-value">${tarja ? tarja.upc : '————————————'}</p>
      <div class="barcode-wrap">
        <svg id="barcode"></svg>
      </div>
      <div class="row">
        <button class="btn btn-navy" type="button" data-action="fullscreen" ${tarja ? '' : 'disabled'}>Pantalla completa</button>
        <button class="btn btn-cream" type="button" data-action="download" ${tarja ? '' : 'disabled'}>Descargar PNG</button>
      </div>
      <p class="status ${state.statusType}" data-status>${escapeHtml(state.status)}</p>
    </section>
  `;
}

function freeView() {
  const free = currentFree();
  return `
    <section class="card">
      <label for="freeName">Nombre o etiqueta opcional</label>
      <input id="freeName" type="text" value="${escapeHtml(state.freeName)}" placeholder="Ej. Caja de repuesto" />
      <label for="freeValue" style="margin-top:12px">Número o texto</label>
      <textarea id="freeValue">${escapeHtml(state.freeValue)}</textarea>
      <div class="formats" style="margin-top:12px">
        ${['CODE128', 'ITF', 'EAN13', 'UPC']
          .map(
            (format) =>
              `<button class="line-btn ${state.freeFormat === format ? 'active' : ''}" type="button" data-format="${format}">${
                format === 'EAN13' ? 'EAN-13' : format === 'UPC' ? 'UPC-A' : format === 'CODE128' ? 'Code 128' : 'ITF'
              }</button>`
          )
          .join('')}
      </div>
      <div class="row">
        <button class="btn btn-dark" type="button" data-action="paste">Pegar</button>
        <button class="btn btn-cream" type="button" data-action="clear">Limpiar</button>
      </div>
      ${photoButtons()}
      <p class="hint">Revisa el número y corrige cualquier dígito si hace falta.</p>
      ${chipsHtml()}
    </section>
    <section class="card">
      <div class="barcode-wrap">
        <svg id="barcode"></svg>
      </div>
      <div class="row">
        <button class="btn btn-navy" type="button" data-action="fullscreen" ${free.ok ? '' : 'disabled'}>Pantalla completa</button>
        <button class="btn btn-cream" type="button" data-action="download" ${free.ok ? '' : 'disabled'}>Descargar PNG</button>
      </div>
      <p class="status ${state.statusType}" data-status>${escapeHtml(free.ok ? state.status : free.error || state.status)}</p>
    </section>
  `;
}

function render() {
  app.innerHTML = `
    <header class="hero">
      <div class="logo" aria-hidden="true"><span></span></div>
      <div>
        <p class="kicker">INVENTARIO EN BODEGA</p>
        <h1>Tarja de pallet</h1>
      </div>
    </header>
    <p class="lead">Escribe Línea, Campaña y Pallet, o saca una foto. El UPC-A aparece al instante para pistolearlo.</p>
    <div class="tabs">
      <button class="tab ${state.tab === 'tarja' ? 'active' : ''}" type="button" data-tab="tarja">Tarja</button>
      <button class="tab ${state.tab === 'libre' ? 'active' : ''}" type="button" data-tab="libre">Código libre</button>
    </div>
    ${state.tab === 'tarja' ? tarjaView() : freeView()}
    <section class="card">
      <label>Historial en este teléfono</label>
      <div data-history-list>${historyHtml()}</div>
      <button class="btn btn-cream" type="button" data-action="clear-history" style="width:100%;margin-top:10px">Borrar historial</button>
      <p class="privacy">El historial se guarda solo en el almacenamiento local de este navegador. No hay servidor ni datos compartidos.</p>
    </section>
  `;

  bind();
  paintBarcode();
}

function bindHistory() {
  app.querySelectorAll('[data-history]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = state.history.find((entry) => entry.id === button.dataset.history);
      if (!item) return;
      if (item.mode === 'tarja') {
        state.tab = 'tarja';
        const decoded = item.code;
        state.linea = decoded.slice(1, 3);
        state.campana = String(Number(decoded.slice(3, 7)));
        state.pallet = String(Number(decoded.slice(7, 11)));
      } else {
        state.tab = 'libre';
        state.freeValue = item.code;
        state.freeFormat = item.format;
        state.freeName = item.label === item.format ? '' : item.label;
      }
      render();
    });
  });
}

function bind() {
  app.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      state.tab = button.dataset.tab;
      state.status = '';
      render();
    });
  });

  app.querySelectorAll('[data-line]').forEach((button) => {
    button.addEventListener('click', () => {
      state.linea = button.dataset.line;
      persistCurrent();
      render();
    });
  });

  const linea = app.querySelector('#linea');
  const campana = app.querySelector('#campana');
  const pallet = app.querySelector('#pallet');
  if (linea) {
    linea.addEventListener('input', () => {
      state.linea = linea.value;
      schedulePersist();
      renderLiveTarja();
    });
  }
  if (campana) {
    campana.addEventListener('input', () => {
      state.campana = campana.value;
      schedulePersist();
      renderLiveTarja();
    });
  }
  if (pallet) {
    pallet.addEventListener('input', () => {
      state.pallet = pallet.value;
      schedulePersist();
      renderLiveTarja();
    });
  }

  const freeName = app.querySelector('#freeName');
  const freeValue = app.querySelector('#freeValue');
  if (freeName) {
    freeName.addEventListener('input', () => {
      state.freeName = freeName.value;
    });
  }
  if (freeValue) {
    freeValue.addEventListener('input', () => {
      state.freeValue = freeValue.value;
      schedulePersist();
      renderLiveFree();
    });
  }

  app.querySelectorAll('[data-format]').forEach((button) => {
    button.addEventListener('click', () => {
      state.freeFormat = button.dataset.format;
      persistCurrent();
      render();
    });
  });

  app.querySelectorAll('[data-photo]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = app.querySelector(`[data-input="${button.dataset.photo}"]`);
      input?.click();
    });
  });

  app.querySelectorAll('input[type="file"]').forEach((input) => {
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      handlePhoto(file);
      input.value = '';
    });
  });

  app.querySelectorAll('[data-chip]').forEach((button) => {
    button.addEventListener('click', () => {
      const chip = state.chips[Number(button.dataset.chip)];
      if (!chip) return;
      if (state.tab === 'libre') {
        if (chip.kind === 'text') state.freeName = chip.value;
        else state.freeValue = chip.value;
        persistCurrent();
        render();
      } else if (chip.kind !== 'text') {
        applyTarjaParse(`${state.ocrText}\n${chip.value}`);
      }
    });
  });

  app.querySelector('[data-action="fullscreen"]')?.addEventListener('click', openFullscreen);
  app.querySelector('[data-action="download"]')?.addEventListener('click', async () => {
    const payload = barcodePayload();
    const svg = document.querySelector('#barcode');
    if (!payload || !svg) return;
    try {
      await downloadBarcodePng(svg, payload.filename);
      persistCurrent();
      setStatus('PNG descargado.', 'ok');
    } catch (error) {
      setStatus(error.message, 'error');
    }
  });
  app.querySelector('[data-action="paste"]')?.addEventListener('click', pasteIntoFree);
  app.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
    state.freeName = '';
    state.freeValue = '';
    state.chips = [];
    state.status = '';
    render();
  });
  app.querySelector('[data-action="clear-history"]')?.addEventListener('click', () => {
    state.history = clearHistory();
    render();
  });

  bindHistory();
}

function renderLiveTarja() {
  const tarja = currentTarja();
  const breakdown = document.querySelector('.breakdown');
  const upc = document.querySelector('.upc-value');
  const fullscreen = document.querySelector('[data-action="fullscreen"]');
  const download = document.querySelector('[data-action="download"]');
  if (breakdown) {
    breakdown.innerHTML = tarja
      ? tarja.breakdown.map((part) => `<span>${part}</span>`).join('<span>|</span>')
      : '<span>0</span><span>|</span><span>Línea</span><span>|</span><span>Campaña</span><span>|</span><span>Pallet</span><span>|</span><span>DV</span>';
  }
  if (upc) upc.textContent = tarja ? tarja.upc : '————————————';
  if (fullscreen) fullscreen.disabled = !tarja;
  if (download) download.disabled = !tarja;
  paintBarcode();
}

function renderLiveFree() {
  paintBarcode();
  const status = document.querySelector('[data-status]');
  const free = currentFree();
  const fullscreen = document.querySelector('[data-action="fullscreen"]');
  const download = document.querySelector('[data-action="download"]');
  if (fullscreen) fullscreen.disabled = !free.ok;
  if (download) download.disabled = !free.ok;
  if (status && !free.ok) {
    status.textContent = free.error;
    status.className = 'status error';
  }
}

render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
