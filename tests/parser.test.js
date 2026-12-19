import { describe, expect, it } from 'vitest';
import { parseTarjaText, parseTarjaTexts } from '../src/parser.js';
import { buildTarjaUpc } from '../src/upc.js';

function expectTarja(text, linea, campana, pallet, upc) {
  const parsed = parseTarjaText(text);
  expect(parsed).not.toBeNull();
  expect(parsed.linea).toBe(linea);
  expect(String(Number(parsed.campana))).toBe(String(Number(campana)));
  expect(String(Number(parsed.pallet))).toBe(String(Number(pallet)));
  expect(buildTarjaUpc(parsed.linea, parsed.campana, parsed.pallet).upc).toBe(upc);
}

describe('parser OCR de tarjas Vidrala', () => {
  describe('foto 1: 9734 | 53 | 3682 | 6', () => {
    it.each([
      '9734 53 3682 6',
      '53 3682 6',
      '9734 | 53 | 3682 | 6',
      '9734 53 3682 6 T2 C',
      'Producto 9734 Línea 53 Campaña 3682 Pallet 6 Turno T2 Equipo C',
      '0 5336820006 3',
      '053368200063',
      '9734 53 3682 6\nBOTELLA AC 450\n18/12/2026\n0 5336820006 3'
    ])('lee %s', (text) => {
      expectTarja(text, '53', '3682', '6', '053368200063');
    });
  });

  describe('foto 2: 9734 | 53 | 3682 | 4', () => {
    it.each([
      '9734 53 3682 4',
      '53 3682 4',
      '9734 | 53 | 3682 | 4 T2 C',
      '053368200049',
      '0 5336820004 9',
      '53368200049',
      '9734 53 3682 4 T2 C\nBOTELLA AC 450 OLISUR SCR VO (FIB)\n18/12/2026 VO +2 Venta lisa 2880\n0 5336820004 9'
    ])('lee %s', (text) => {
      expectTarja(text, '53', '3682', '4', '053368200049');
    });
  });

  describe('foto 3: 5538 | 53 | 3548 | 12', () => {
    it.each([
      '5538 53 3548 12',
      '53 3548 12',
      '5538 | 53 | 3548 | 12',
      '5538 53 3548 12 T2 C',
      '053354800123',
      '0 5335480012 3',
      '5538 53 3548 12 T2 C\nBOTELLA CER 330 KUNSTMANN CRN V\nVenta lisa 3900\n0 5335480012 3'
    ])('lee %s e ignora el producto 5538', (text) => {
      expectTarja(text, '53', '3548', '12', '053354800123');
    });
  });

  describe('foto 4: 13426 | 53 | 319 | 158', () => {
    it.each([
      '13426 53 319 158',
      '53 319 158',
      '13426 | 53 | 319 | 158',
      '13426 53 319 158 T3 D',
      '053031901587',
      '0 5303190158 7',
      '13426 53 319 158 T3 D\nBOT.ACEITE 1000 REAL B/S 31.5X18\n24/09/2025 VO +1 Venta lisa 1218\n0 5303190158 7'
    ])('lee %s e ignora el producto 13426', (text) => {
      expectTarja(text, '53', '319', '158', '053031901587');
    });
  });

  it('no toma el pallet 12 como línea cuando después aparece el producto 330', () => {
    expectTarja('53 3548 12 T2 C\nBOTELLA CER 330 KUNSTMANN\n12 330 2', '53', '3548', '12', '053354800123');
  });

  it('no acepta una campaña incompleta de 2 dígitos sin UPC válido', () => {
    expect(parseTarjaText('53 36 2026')).toBeNull();
  });

  it('elige el UPC válido aunque otra pasada de OCR lea mal la campaña', () => {
    const parsed = parseTarjaTexts([
      '9734 53 368 4',
      '0 5336820004 9'
    ]);
    expect(parsed.upc).toBe('053368200049');
    expect(parsed.linea).toBe('53');
    expect(String(Number(parsed.campana))).toBe('3682');
    expect(String(Number(parsed.pallet))).toBe('4');
  });

  it('ancla en las 6 líneas válidas y no toma el código de producto', () => {
    expect(parseTarjaText('9734 53 3682 6').linea).toBe('53');
    expect(parseTarjaText('5538 53 3548 12').campana).toBe('3548');
    expect(parseTarjaText('13426 53 319 158').pallet).toBe('158');
    expect(parseTarjaText('1111 11 2001 9').linea).toBe('11');
    expect(parseTarjaText('2222 12 2002 8').linea).toBe('12');
    expect(parseTarjaText('3333 13 2003 7').linea).toBe('13');
    expect(parseTarjaText('4444 51 2004 6').linea).toBe('51');
    expect(parseTarjaText('5555 52 2005 5').linea).toBe('52');
  });
});
