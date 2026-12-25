import { describe, expect, it } from 'vitest';
import { parseStatement } from '#lib/brokers/index.ts';
import { build720, build720File } from '#lib/modelo720/build.ts';
import { assemble, splitPosition, type Declaration } from '#lib/modelo720/declaration.ts';
import { DECLARANT_LAYOUT, DETAIL_LAYOUT, RECORD_LENGTH } from '#lib/modelo720/layout.ts';
import { decodeRecord, encodeRecord, normalizeText } from '#lib/modelo720/record.ts';
import { validate } from '#lib/modelo720/validate.ts';
import { asset, declarant, fixture } from './helpers.ts';

const records = (d: Declaration) => build720(d).split('\r\n').slice(0, -1);
/** Posiciones tal como aparecen en el BOE, a propósito sin usar los layouts. */
const at = (line: string, start: number, end = start) => line.slice(start - 1, end);

describe('diseño de registro', () => {
	it.each([
		['declarante', DECLARANT_LAYOUT],
		['detalle', DETAIL_LAYOUT]
	])('%s: los campos cubren las 500 posiciones sin huecos ni solapes', (_, layout) => {
		let next = 1;
		for (const field of layout) {
			expect(field.start, field.name).toBe(next);
			next = field.end + 1;
		}
		expect(next - 1).toBe(RECORD_LENGTH);
	});

	it('normaliza el texto y conserva Ñ y Ç', () => {
		expect(normalizeText('  Muñoz Peña, Lucía «Façana»  ü* ')).toBe('MUÑOZ PEÑA, LUCIA FAÇANA U');
		expect(normalizeText('Mun\u0303oz')).toBe('MUÑOZ');
	});

	it('corta el texto libre, pero nunca un código o un importe', () => {
		const layout = [{ name: 'x', start: 1, end: 3, type: 'alpha' as const }];
		expect(encodeRecord([{ ...layout[0], truncate: true }], { x: 'ABCDE' })).toBe('ABC');
		expect(() => encodeRecord(layout, { x: 'ABCDE' })).toThrow(/no cabe/);
		expect(() => encodeRecord([{ ...layout[0], type: 'num' }], { x: 1234 })).toThrow(/no cabe/);
		expect(() => encodeRecord([{ ...layout[0], type: 'num' }], { x: 1.5 })).toThrow(/entero/);
		expect(() => encodeRecord(layout, { y: 'A' })).toThrow(/no existe/);
	});
});

describe('fichero 720', () => {
	const declaration = {
		declarant: declarant(),
		assets: [
			asset(),
			asset({ id: 'a:1', kind: 'fund', isin: 'IE00B3XXRP09', issuerCountry: 'IE', custodyCountry: 'NL', valueEur: 0.335, origin: 'M' }),
			asset({ id: 'a:2', kind: 'bond', isin: '', issuerCountry: 'FR', valueEur: 100, origin: 'C', extinctionDate: '2025-06-30' })
		]
	};
	const [head, stock, fund, bond] = records(declaration);

	it('todos los registros miden 500 posiciones', () => {
		expect(records(declaration).map((r) => r.length)).toEqual([500, 500, 500, 500]);
	});

	it('registro de declarante', () => {
		expect(at(head, 1, 8)).toBe('17202025');
		expect(at(head, 9, 17)).toBe('12345678Z');
		expect(at(head, 18, 57)).toBe('MUÑOZ PEÑA LUCIA'.padEnd(40));
		expect(at(head, 58)).toBe('T');
		expect(at(head, 59, 67)).toBe('600123456');
		expect(at(head, 108, 110)).toBe('720');
		expect(at(head, 121, 135)).toBe('  0000000000000');
		// La versión antigua ponía aquí el número de caracteres.
		expect(at(head, 136, 144)).toBe('000000003');
		expect(at(head, 145, 162)).toBe(' 00000000000210059');
		expect(at(head, 163, 180)).toBe(' 00000000000000000');
		expect(at(head, 181, 500).trim()).toBe('');
	});

	it('acción: V1, situada en el país del broker', () => {
		expect(at(stock, 1, 8)).toBe('27202025');
		expect(at(stock, 9, 26)).toBe('12345678Z12345678Z');
		expect(at(stock, 76)).toBe('1');
		expect(at(stock, 102, 103)).toBe('V1');
		expect(at(stock, 129, 130)).toBe('IE');
		expect(at(stock, 131, 143)).toBe('1US0378331005');
		expect(at(stock, 190, 230)).toBe('APPLE INC'.padEnd(41));
		expect(at(stock, 413, 414)).toBe('US');
		expect(at(stock, 415, 431)).toBe('20240315A00000000');
		expect(at(stock, 432, 446)).toBe(' 00000000200025');
		expect(at(stock, 462)).toBe('A');
		expect(at(stock, 463, 474)).toBe('000000001050');
		expect(at(stock, 476, 480)).toBe('10000');
	});

	it('fondo: I0, situado en el país de la institución', () => {
		expect(at(fund, 102, 103)).toBe('I0');
		expect(at(fund, 129, 130)).toBe('IE');
		expect(at(fund, 423)).toBe('M');
	});

	it('bono sin ISIN y extinguido: V2, clave ZXX y fecha de extinción', () => {
		expect(at(bond, 102, 103)).toBe('V2');
		expect(at(bond, 131, 143)).toBe('2ZFR         ');
		expect(at(bond, 423, 431)).toBe('C20250630');
	});

	it('el total es la suma exacta de los importes de detalle', () => {
		const assets = Array.from({ length: 7 }, (_, i) => asset({ id: `a:${i}`, valueEur: 0.335 }));
		const [first, ...details] = records({ declarant: declarant(), assets });
		const sum = details.reduce((acc, r) => acc + Number(at(r, 433, 446)), 0);
		expect(Number(at(first, 146, 162))).toBe(sum);
	});

	it('se codifica en ISO-8859-1: un byte por posición', () => {
		const bytes = build720File(declaration);
		expect(bytes.length).toBe(4 * 502);
		expect(bytes[19]).toBe(0xd1); // la Ñ de MUÑOZ, posición 20
	});

	it('complementaria y sustitutiva llevan el número anterior', () => {
		const previousId = '7201234567890';
		const line = (submission: 'complementaria' | 'sustitutiva') =>
			at(records({ ...declaration, declarant: declarant({ submission, previousId }) })[0], 121, 135);
		expect(line('complementaria')).toBe(`C ${previousId}`);
		expect(line('sustitutiva')).toBe(` S${previousId}`);
	});

	it('acepta participaciones con decimales y NIF cortos', () => {
		const [, detail] = records({ ...declaration, declarant: declarant({ participation: 33.33, nif: '1234567L' }) });
		expect(at(detail, 476, 480)).toBe('03333');
		expect(at(detail, 9, 17)).toBe('01234567L');
	});

	it('se puede leer de vuelta', () => {
		expect(decodeRecord(DETAIL_LAYOUT, stock)).toMatchObject({ entidad: 'APPLE INC', valoracion1: '00000000200025' });
	});
});

describe('validación', () => {
	const errors = (d: Declaration) => validate(d).filter((i) => i.level === 'error').map((i) => i.message);

	it('una declaración completa no tiene avisos', () => {
		expect(validate({ declarant: declarant(), assets: [asset()] })).toEqual([]);
	});

	it.each([
		['NIF', { nif: '12345678A' }],
		['teléfono', { phone: '123' }],
		['nombre', { name: ' ' }],
		['participación', { participation: 0 }],
		['declaración anterior', { submission: 'sustitutiva' as const }],
		['titularidad', { condition: 8 }]
	])('error en declarante: %s', (text, changes) => {
		expect(errors({ declarant: declarant(changes), assets: [asset()] }).join()).toContain(text);
	});

	it.each([
		['ISIN no es correcto', { isin: 'US0378331006' }],
		['Falta el ISIN', { isin: '', issuerCountry: undefined }],
		['país del emisor', { issuerCountry: undefined }],
		['país del broker', { custodyCountry: '' }],
		['tipo de cambio de USD', { valueEur: null }],
		['valor no es correcto', { valueEur: NaN }],
		['títulos no es correcto', { quantity: 0 }],
		['posterior al ejercicio', { acquisitionDate: '2026-01-02' }],
		['fecha de extinción', { origin: 'C' as const }]
	])('error en un valor: %s', (text, changes) => {
		expect(errors({ declarant: declarant(), assets: [asset(changes)] }).join()).toContain(text);
	});

	it('no genera el fichero si hay errores', () => {
		expect(() => build720({ declarant: declarant(), assets: [] })).toThrow(/al menos un extracto/);
	});

	it('la falta de fecha de adquisición es solo un aviso', () => {
		const issues = validate({ declarant: declarant(), assets: [asset({ acquisitionDate: undefined })] });
		expect(issues.map((i) => i.level)).toEqual(['warning']);
	});
});

describe('splitPosition', () => {
	it('reparte títulos y valor sin perder nada', () => {
		const [rest, part] = splitPosition(asset({ quantity: 3, value: 100 }), 1);
		expect([rest.quantity, part.quantity, rest.value, part.value]).toEqual([2, 1, 66.67, 33.33]);
		expect(part.acquisitionDate).toBeUndefined();
	});

	it('reparte también el coste, si lo hay', () => {
		const parts = splitPosition(asset({ quantity: 3, value: 100, cost: 50 }), 1);
		expect(parts.map((p) => p.cost)).toEqual([33.33, 16.67]);
	});

	it('no permite separar todo ni nada', () => {
		expect(() => splitPosition(asset({ quantity: 3 }), 3)).toThrow();
		expect(() => splitPosition(asset({ quantity: 3 }), 0)).toThrow();
	});
});

it('de los extractos al fichero, combinando dos brokers', () => {
	const ib = parseStatement(fixture('ib-activity-es.csv'));
	const degiro = parseStatement(fixture('degiro-es.csv'));
	const lines = records(
		assemble(
			declarant(),
			[
				{ id: 'ib', statement: ib, custodyCountry: ib.custodyCountry! },
				{ id: 'dg', statement: degiro, custodyCountry: 'NL' }
			],
			{ ...ib.unitsPerEur, ...degiro.unitsPerEur }
		)
	);
	expect(lines).toHaveLength(6);
	// 4.010 + 90.250 + 5.250/1,25 + 2.500/1,25 + 108.300
	expect(at(lines[0], 136, 162)).toBe('000000005 00000000020876000');
	expect(lines.slice(1).map((l) => at(l, 129, 130))).toEqual(['IE', 'IE', 'IE', 'NL', 'IE']);
});
