import {
  VALID_LINES,
  decodeTarjaUpc,
  isValidUpcA,
  onlyDigits
} from './upc.js';

const DATE_RE = /\b\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}\b/g;
const TIME_RE = /\b\d{1,2}:\d{2}(?::\d{2})?\b/g;

function coerceToken(token) {
  const mapped = String(token)
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/[Ss]/g, '5')
    .replace(/[Bb]/g, '8');
  return /^\d+$/.test(mapped) ? mapped : null;
}

export function stripNoise(text) {
  return String(text ?? '')
    .replace(DATE_RE, ' ')
    .replace(TIME_RE, ' ');
}

export function extractNumberTokens(text) {
  const cleaned = stripNoise(text);
  const rawTokens = cleaned.match(/(?<![A-Za-zÁÉÍÓÚÑáéíóúñ])\d+(?![A-Za-zÁÉÍÓÚÑáéíóúñ])/g) || [];
  return rawTokens.map(coerceToken).filter(Boolean);
}

export function extractUpcCandidates(text) {
  const source = String(text ?? '');
  const candidates = new Set();

  for (const match of source.matchAll(/\d{12}/g)) {
    candidates.add(match[0]);
  }

  for (const match of source.matchAll(/\d{11}/g)) {
    const padded = `0${match[0]}`;
    if (VALID_LINES.includes(match[0].slice(0, 2))) candidates.add(padded);
  }

  const groups = extractNumberTokens(source);
  for (let i = 0; i < groups.length; i += 1) {
    if (!(groups[i] === '0' || groups[i].length >= 10)) continue;
    let acc = '';
    for (let j = i; j < groups.length && acc.length < 12; j += 1) {
      acc += groups[j];
      if (acc.length === 11 && VALID_LINES.includes(acc.slice(0, 2))) {
        candidates.add(`0${acc}`);
      }
      if (acc.length === 12) candidates.add(acc);
    }
  }

  return [...candidates].filter((code) => isValidUpcA(code));
}

function parseFromHeader(text) {
  const tokens = extractNumberTokens(text);
  const candidates = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const linea = tokens[i];
    if (!VALID_LINES.includes(linea)) continue;

    const campana = tokens[i + 1];
    const pallet = tokens[i + 2];
    if (!campana || !pallet) continue;
    if (campana.length < 1 || campana.length > 4) continue;
    if (pallet.length < 1 || pallet.length > 4) continue;

    candidates.push({
      source: 'header',
      linea,
      campana,
      pallet,
      producto: i > 0 && tokens[i - 1].length >= 4 && tokens[i - 1].length <= 5
        ? tokens[i - 1]
        : null
    });
  }

  return candidates.find((candidate) => candidate.campana.length >= 3) || candidates[0] || null;
}

function parseFromUpc(text) {
  for (const candidate of extractUpcCandidates(text)) {
    const decoded = decodeTarjaUpc(candidate);
    if (decoded) {
      return {
        source: 'upc',
        linea: decoded.linea,
        campana: decoded.campanaDisplay,
        pallet: decoded.palletDisplay,
        upc: decoded.upc
      };
    }
  }
  return null;
}

export function parseTarjaText(text) {
  const header = parseFromHeader(text);
  const upc = parseFromUpc(text);

  if (header && upc) {
    const same =
      header.linea === upc.linea &&
      onlyDigits(header.campana).padStart(4, '0') === onlyDigits(upc.campana).padStart(4, '0') &&
      onlyDigits(header.pallet).padStart(4, '0') === onlyDigits(upc.pallet).padStart(4, '0');
    if (same) return { ...header, upc: upc.upc };
    return upc;
  }

  if (header && String(header.campana).length < 3) return upc;
  return header || upc;
}

export function parseTarjaTexts(texts) {
  const list = (Array.isArray(texts) ? texts : [texts]).map((text) => String(text ?? '')).filter(Boolean);
  const parsed = list.map((text) => parseTarjaText(text)).filter(Boolean);
  const withUpc = parsed.find((item) => item.upc || item.source === 'upc');
  if (withUpc) return withUpc;

  const combinedUpc = parseFromUpc(list.join('\n'));
  if (combinedUpc) return combinedUpc;

  return parsed.find((item) => String(item.campana).length >= 3) || parsed[0] || null;
}

export function extractFreeCodes(text) {
  const source = String(text ?? '');
  const chips = [];
  const seen = new Set();

  const add = (value, kind) => {
    const key = `${kind}:${value}`;
    if (!value || seen.has(key)) return;
    seen.add(key);
    chips.push({ value, kind });
  };

  for (const upc of extractUpcCandidates(source)) {
    add(upc, 'upc');
  }

  for (const match of source.matchAll(/\d{8,14}/g)) {
    add(match[0], 'digits');
  }

  for (const match of source.matchAll(/\b\d(?:[\s]+\d){7,13}\b/g)) {
    add(match[0].replace(/\s+/g, ''), 'digits');
  }

  for (const token of extractNumberTokens(source)) {
    if (token.length >= 1) add(token, 'digits');
  }

  const lines = source
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(line) && line.length >= 8 && line.length <= 48);

  for (const line of lines) {
    if (!/^(producto|linea|línea|campaña|campana|pallet|turno|equipo|print|color|tono|unidades)$/i.test(line)) {
      add(line, 'text');
    }
  }

  return chips;
}
