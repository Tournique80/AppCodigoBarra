export const VALID_LINES = ['11', '12', '13', '51', '52', '53'];

export function onlyDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

export function padLine(linea) {
  const digits = onlyDigits(linea);
  if (!digits) return '';
  return digits.slice(-2).padStart(2, '0');
}

export function padCampana(campana) {
  const digits = onlyDigits(campana);
  if (!digits) return '';
  return digits.slice(-4).padStart(4, '0');
}

export function padPallet(pallet) {
  const digits = onlyDigits(pallet);
  if (!digits) return '';
  return digits.slice(-4).padStart(4, '0');
}

export function isValidLine(linea) {
  return VALID_LINES.includes(padLine(linea));
}

/**
 * GS1 Módulo 10 para UPC-A.
 * Posiciones impares (1,3,5,7,9,11) se multiplican por 3.
 * DV = (10 - ((odd_sum * 3 + even_sum) % 10)) % 10
 */
export function upcCheckDigit(elevenDigits) {
  const digits = onlyDigits(elevenDigits);
  if (digits.length !== 11) {
    throw new Error('Se requieren 11 dígitos para calcular el DV de UPC-A');
  }

  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < 11; i += 1) {
    const n = Number(digits[i]);
    if ((i + 1) % 2 === 1) oddSum += n;
    else evenSum += n;
  }

  return String((10 - ((oddSum * 3 + evenSum) % 10)) % 10);
}

export function ean13CheckDigit(twelveDigits) {
  const digits = onlyDigits(twelveDigits);
  if (digits.length !== 12) {
    throw new Error('Se requieren 12 dígitos para calcular el DV de EAN-13');
  }

  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

export function buildTarjaUpc(linea, campana, pallet) {
  const line = padLine(linea);
  const campaign = padCampana(campana);
  const pal = padPallet(pallet);

  if (line.length !== 2 || campaign.length !== 4 || pal.length !== 4) {
    return null;
  }

  const body = `0${line}${campaign}${pal}`;
  const check = upcCheckDigit(body);
  return {
    linea: line,
    campana: campaign,
    pallet: pal,
    body,
    check,
    upc: `${body}${check}`,
    breakdown: ['0', line, campaign, pal, check]
  };
}

export function isValidUpcA(code) {
  const digits = onlyDigits(code);
  if (digits.length !== 12) return false;
  return upcCheckDigit(digits.slice(0, 11)) === digits[11];
}

export function decodeTarjaUpc(code) {
  const digits = onlyDigits(code);
  if (!isValidUpcA(digits)) return null;
  if (digits[0] !== '0') return null;

  const linea = digits.slice(1, 3);
  if (!VALID_LINES.includes(linea)) return null;

  return {
    upc: digits,
    linea,
    campana: digits.slice(3, 7),
    pallet: digits.slice(7, 11),
    check: digits[11],
    campanaDisplay: String(Number(digits.slice(3, 7))),
    palletDisplay: String(Number(digits.slice(7, 11)))
  };
}

export function normalizeFreeCode(format, raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: false, error: 'Ingresa un número o texto.' };

  if (format === 'CODE128') {
    return { ok: true, value: text, format: 'CODE128' };
  }

  const digits = onlyDigits(text);

  if (format === 'ITF') {
    if (!digits) return { ok: false, error: 'ITF solo acepta dígitos.' };
    if (digits.length % 2 !== 0) {
      return { ok: false, error: 'ITF requiere una cantidad par de dígitos.' };
    }
    return { ok: true, value: digits, format: 'ITF' };
  }

  if (format === 'UPC') {
    if (digits.length === 11) {
      return { ok: true, value: `${digits}${upcCheckDigit(digits)}`, format: 'UPC' };
    }
    if (digits.length === 12) {
      if (!isValidUpcA(digits)) {
        return { ok: false, error: 'El dígito verificador UPC-A no coincide.' };
      }
      return { ok: true, value: digits, format: 'UPC' };
    }
    return { ok: false, error: 'UPC-A requiere 11 o 12 dígitos.' };
  }

  if (format === 'EAN13') {
    if (digits.length === 12) {
      return { ok: true, value: `${digits}${ean13CheckDigit(digits)}`, format: 'EAN13' };
    }
    if (digits.length === 13) {
      if (ean13CheckDigit(digits.slice(0, 12)) !== digits[12]) {
        return { ok: false, error: 'El dígito verificador EAN-13 no coincide.' };
      }
      return { ok: true, value: digits, format: 'EAN13' };
    }
    return { ok: false, error: 'EAN-13 requiere 12 o 13 dígitos.' };
  }

  return { ok: false, error: 'Formato no soportado.' };
}
