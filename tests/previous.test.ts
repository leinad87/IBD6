import { describe, expect, it } from 'vitest';
import { decodeFile } from '#lib/brokers/index.ts';
import { generic, toGenericCsv } from '#lib/brokers/generic.ts';
import type { Position } from '#lib/core/types.ts';
import { build720, build720File } from '#lib/modelo720/build.ts';
import { assemble, type DeclaredAsset } from '#lib/modelo720/declaration.ts';
import { compare, is720File, parsePrevious, validatePrevious } from '#lib/modelo720/previous.ts';
import { validate } from '#lib/modelo720/validate.ts';
import { asset, declarant, fixture } from './helpers.ts';

const MSFT = 'US5949181045';
const VUSA = 'IE00B3XXRP09';

const file = (assets: DeclaredAsset[], year = 2024) => build720({ declarant: declarant({ year }), assets });
const base = [
	asset({ valueEur: 40_000, quantity: 10 }),
	asset({ id: 'a:1', isin: MSFT, description: 'Microsoft Corp', valueEur: 30_000, quantity: 5 })
];
const position = (changes: Partial<Position> = {}): Position => ({
	isin: 'US0378331005',
	description: 'APPLE INC',
	kind: 'stock',
	quantity: 10,
	value: 40_000,
	currency: 'EUR',
	...changes
});
const current = (positions: Position[], previous = parsePrevious(file(base))) =>
	assemble(
		declarant(),
		[{ id: 's', custodyCountry: 'IE', statement: { broker: 'x', positions, unitsPerEur: {}, notices: [] } }],
		{},
		previous
	).assets;

describe('lectura del 720 anterior', () => {
	it('recupera lo que se declaró', () => {
		const previous = parsePrevious(file(base));
		expect(previous).toMatchObject({ year: 2024, nif: '12345678Z', name: 'MUÑOZ PEÑA LUCIA', phone: '600123456', total: 70_000, notices: [] });
		expect(previous.holdings[0]).toMatchObject({
			isin: 'US0378331005', kind: 'stock', quantity: 10, declaredValue: 40_000, acquisitionDate: '2024-03-15',
			issuerCountry: 'US', custodyCountry: 'IE', origin: 'C'
		});
	});

	it('lee el fichero descargado, en ISO-8859-1', () => {
		const bytes = build720File({ declarant: declarant({ year: 2024 }), assets: base });
		expect(parsePrevious(decodeFile(bytes.buffer)).name).toBe('MUÑOZ PEÑA LUCIA');
	});

	it('lee los ficheros de la versión antigua de esta web', () => {
		const previous = parsePrevious(fixture('modelo-720-2024-antiguo.720'));
		expect(previous).toMatchObject({ year: 2024, name: 'Muñoz Peña Lucía', total: 74_000 });
		expect(previous.holdings.map((h) => [h.isin, h.quantity, h.acquisitionDate])).toEqual([
			['US0378331005', 20, undefined],
			[VUSA, 1000, undefined],
			[MSFT, 30, undefined]
		]);
	});

	it('acepta registros seguidos, con LF o sin los blancos del final', () => {
		const text = file(base);
		for (const variant of [
			text.replaceAll('\r\n', ''),
			text.replaceAll('\r\n', '\n'),
			text.split('\r\n').map((l) => l.trimEnd()).join('\r\n')
		]) {
			expect(parsePrevious(variant)).toEqual(parsePrevious(text));
		}
	});

	it('lo ya extinguido y las otras claves no cuentan, y se avisa', () => {
		const sold = asset({ id: 'a:2', origin: 'C', extinctionDate: '2024-05-01', valueEur: 999 });
		const lines = file([...base, sold, asset({ id: 'a:3', valueEur: 500 })]).split('\r\n');
		lines[4] = lines[4].slice(0, 101) + 'S' + lines[4].slice(102); // un seguro
		const previous = parsePrevious(lines.join('\r\n'));
		expect(previous.total).toBe(70_000);
		expect(previous.notices).toHaveLength(2);
	});

	it('rechaza ficheros dañados, ajenos o sin cartera', () => {
		expect(is720File('ISIN;Nombre')).toBe(false);
		expect(() => parsePrevious('hola')).toThrow(/No es un fichero/);
		const lines = file(base).split('\r\n');
		expect(() => parsePrevious([lines[0], lines[1] + 'X'].join('\n'))).toThrow(/mide 501/);
		expect(() => parsePrevious([lines[0], `X${lines[1].slice(1)}`].join('\n'))).toThrow(/dañado/);
		expect(() => parsePrevious(file([asset({ origin: 'C', extinctionDate: '2024-05-01' })]))).toThrow(/extinguidos/);
	});
});

describe('origen de cada valor', () => {
	it('ya declarado, nuevo y extinguido', () => {
		const assets = current([position(), position({ isin: VUSA, description: 'VANGUARD' })]);
		expect(assets.map((a) => [a.isin, a.origin])).toEqual([['US0378331005', 'M'], [VUSA, 'A'], [MSFT, 'C']]);
	});

	it('una compra posterior al 720 anterior es un registro nuevo', () => {
		const lots = ['2024-12-31', '2025-01-02'].map((acquisitionDate) => position({ acquisitionDate }));
		expect(current(lots).slice(0, 2).map((a) => a.origin)).toEqual(['M', 'A']);
	});

	it('manda lo que elija el usuario; sin 720 anterior, todo es nuevo', () => {
		expect(current([position({ origin: 'A' })])[0].origin).toBe('A');
		expect(assemble(declarant(), [], {}).assets).toEqual([]);
	});

	it('si falta un ISIN compara por nombre, pero dos ISIN distintos nunca coinciden', () => {
		expect(current([position({ isin: '', description: 'Microsoft  Corp' })]).map((a) => a.origin)).toEqual(['M', 'C']);
		expect(current([position({ isin: VUSA, description: 'APPLE INC' })])[0].origin).toBe('A');
	});

	it('un extinguido exige fecha y valor del día, y entonces se puede declarar', () => {
		const sold = current([position()]).filter((a) => a.origin === 'C');
		const messages = validate({ declarant: declarant(), assets: sold }).map((i) => i.message).join();
		expect(messages).toContain('Falta el valor del día');
		expect(messages).toContain('Falta la fecha de extinción');

		// Un campo numérico vaciado en la interfaz queda en null.
		const previous = parsePrevious(file(base));
		previous.holdings[1].value = null as unknown as number;
		const cleared = validate({ declarant: declarant(), assets: current([position()], previous) });
		expect(cleared.map((i) => i.message)).toContain('Falta el valor del día de la extinción.');

		Object.assign(previous.holdings[1], { value: 31_000, extinctionDate: '2025-04-10' });
		const line = build720({ declarant: declarant(), assets: current([position()], previous) }).split('\r\n')[2];
		expect(line.slice(422, 446)).toBe('C20250410 00000003100000');
	});

	it('exportar a CSV y volver a cargar conserva el origen automático', () => {
		const [read] = generic.parse(toGenericCsv([position()], {})).positions;
		expect(read.origin).toBeUndefined();
	});
});

describe('obligación de volver a declarar', () => {
	const previous = parsePrevious(file(base)); // 70.000 €
	const both = (value: number) => current([position({ value }), position({ isin: MSFT, value: 30_000 })]);

	it('la subida debe ser superior a 20.000 €, no igual', () => {
		expect(compare(previous, both(60_000))).toEqual({ duty: 'none', increase: 20_000, extinguished: 0 });
		expect(compare(previous, both(60_000.01))).toEqual({ duty: 'all', increase: 20_000.01, extinguished: 0 });
	});

	it('si no sube bastante, solo obliga lo extinguido', () => {
		expect(compare(previous, current([position({ value: 80_000 })]))).toEqual({ duty: 'extinguished', increase: 10_000, extinguished: 1 });
		expect(compare(previous, current([position({ value: 95_000 })])).duty).toBe('all');
	});

	it('por debajo de 50.000 € no obliga aunque suba más de 20.000 €', () => {
		const small = parsePrevious(file([asset({ valueEur: 10_000 })]));
		expect(compare(small, current([position({ value: 45_000 })], small)).duty).toBe('none');
	});

	it('no concluye nada si falta un tipo de cambio', () => {
		expect(compare(previous, current([position({ currency: 'USD' })])).duty).toBe('incomplete');
	});
});

describe('avisos al comparar', () => {
	const previous = parsePrevious(file(base));
	const messages = (changes: Parameters<typeof declarant>[0], positions: Position[]) =>
		validatePrevious(previous, declarant(changes), current(positions)).map((i) => i.message).join();

	it('ejercicio y NIF', () => {
		expect(messages({}, [position()])).toBe('');
		expect(messages({ year: 2024 }, [position()])).toContain('ejercicio anterior');
		expect(messages({ nif: '1234567L' }, [position()])).toContain('otro NIF');
	});

	it('más títulos de los declarados, sumando lotes', () => {
		expect(messages({}, [position({ quantity: 6 }), position({ quantity: 6 })])).toContain('más títulos');
		expect(messages({}, [position({ quantity: 10.004 })])).toBe('');
		expect(messages({}, [position(), position({ acquisitionDate: '2025-02-01' })])).toBe('');
	});
});
