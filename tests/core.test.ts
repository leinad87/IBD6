import { describe, expect, it } from 'vitest';
import { countryFromIsin, isValidDate, isValidIsin, isValidNif } from '#lib/core/identifiers.ts';
import { parseNumber, toCents } from '#lib/core/numbers.ts';

describe('parseNumber', () => {
	it.each([
		['1.234,56', ',', 1234.56],
		['1,234.56', '.', 1234.56],
		['1.234', ',', 1234],
		['1.234', '.', 1.234],
		['1,000', '.', 1000],
		['1.234.567', ',', 1234567],
		['684,70', ',', 684.7],
		['150.25', ',', 150.25],
		['-2,000', '.', -2000],
		['0', '.', 0]
	] as const)('%s con decimal "%s" → %d', (text, decimal, expected) => {
		expect(parseNumber(text, decimal)).toBe(expected);
	});

	it.each(['', '--', 'abc', '1.2.3', undefined])('%s no es un número', (text) => {
		expect(parseNumber(text, '.')).toBeNaN();
	});
});

it('toCents redondea sin errores de coma flotante', () => {
	expect([1.005, 0.29, 1234.5, -1.005, 0].map(toCents)).toEqual([101, 29, 123450, -101, 0]);
});

it('isValidIsin comprueba el dígito de control', () => {
	expect(['US0378331005', 'IE00B3XXRP09', 'DE0007164600', 'US0846707026'].every(isValidIsin)).toBe(true);
	expect(['US0378331006', 'US037833100', '037833100', ''].some(isValidIsin)).toBe(false);
});

it('countryFromIsin ignora los prefijos que no son países', () => {
	expect(countryFromIsin('IE00B3XXRP09')).toBe('IE');
	expect(countryFromIsin('XS0000000009')).toBeUndefined();
});

it('isValidNif acepta DNI, NIE y NIF de entidades', () => {
	expect(['12345678Z', '12345678-z', '1234567L', 'X1234567L', 'A58818501'].map(isValidNif)).toEqual([
		true, true, true, true, true
	]);
	expect(['12345678A', 'X1234567A', 'A58818502', '', '123'].some(isValidNif)).toBe(false);
});

it('isValidDate rechaza fechas inexistentes', () => {
	expect(isValidDate('2024-02-29')).toBe(true);
	expect(isValidDate('2025-02-29')).toBe(false);
	expect(isValidDate('15/03/2024')).toBe(false);
});
