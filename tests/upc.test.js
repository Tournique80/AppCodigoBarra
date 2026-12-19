import { describe, expect, it } from 'vitest';
import { buildTarjaUpc, upcCheckDigit } from '../src/upc.js';

describe('UPC-A de tarja Vidrala', () => {
  it('calcula el dígito verificador GS1 módulo 10', () => {
    expect(upcCheckDigit('05336820006')).toBe('3');
    expect(upcCheckDigit('05336820004')).toBe('9');
    expect(upcCheckDigit('05335480012')).toBe('3');
    expect(upcCheckDigit('05303190158')).toBe('7');
    expect(upcCheckDigit('00506820006')).toBe('5');
  });

  it.each([
    ['53', '3682', '6', '053368200063'],
    ['53', '3682', '4', '053368200049'],
    ['53', '3548', '12', '053354800123'],
    ['53', '319', '158', '053031901587'],
    ['5', '682', '6', '005068200065']
  ])('genera %s / %s / %s -> %s', (linea, campana, pallet, expected) => {
    const result = buildTarjaUpc(linea, campana, pallet);
    expect(result).not.toBeNull();
    expect(result.upc).toBe(expected);
    expect(result.upc).toHaveLength(12);
  });

  it('rellena ceros a la izquierda en línea, campaña y pallet', () => {
    const result = buildTarjaUpc('53', '319', '158');
    expect(result.linea).toBe('53');
    expect(result.campana).toBe('0319');
    expect(result.pallet).toBe('0158');
    expect(result.breakdown).toEqual(['0', '53', '0319', '0158', '7']);
  });
});
