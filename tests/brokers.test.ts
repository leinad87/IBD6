import { describe, expect, it } from 'vitest';
import { BROKERS, decodeFile, parseStatement } from '#lib/brokers/index.ts';
import { GENERIC_TEMPLATE, toGenericCsv } from '#lib/brokers/generic.ts';
import { fixture } from './helpers.ts';

describe('detección', () => {
	it.each([
		['ib-activity-es.csv', 'ib-activity'],
		['ib-activity-en.csv', 'ib-activity'],
		['ib-flex-lots.csv', 'ib-flex'],
		['degiro-es.csv', 'degiro'],
		['degiro-antiguo.csv', 'degiro']
	])('%s → %s, y ningún otro lector lo reclama', (file, id) => {
		expect(BROKERS.filter((b) => b.detect(fixture(file))).map((b) => b.id)).toEqual([id]);
	});

	it('explica qué hacer con un fichero desconocido', () => {
		expect(() => parseStatement('a,b,c\n1,2,3')).toThrow(/No se reconoce el formato/);
	});

	it('tolera BOM y finales de línea de Windows', () => {
		const text = '\uFEFF' + fixture('ib-activity-es.csv').replaceAll('\n', '\r\n');
		expect(parseStatement(text)).toEqual(parseStatement(fixture('ib-activity-es.csv')));
	});

	it('lee ficheros en UTF-8 y en Windows-1252', () => {
		expect(decodeFile(new TextEncoder().encode('Muñoz').buffer)).toBe('Muñoz');
		expect(decodeFile(new Uint8Array([0x4d, 0x75, 0xf1, 0x6f, 0x7a]).buffer)).toBe('Muñoz');
	});
});

describe('Interactive Brokers, extracto de actividad', () => {
	const statement = parseStatement(fixture('ib-activity-es.csv'));

	it('lee cabecera, titular y país de la filial', () => {
		expect(statement).toMatchObject({ holder: 'Lucía Muñoz Peña', asOf: '2025-12-31', custodyCountry: 'IE' });
	});

	it('cruza posiciones con ISIN y tipo, sin duplicar los lotes', () => {
		expect(statement.positions).toEqual([
			{ isin: 'DE0007164600', description: 'SAP SE', kind: 'stock', quantity: 20, value: 4010, cost: 2400, currency: 'EUR' },
			{ isin: 'IE00B3XXRP09', description: 'VANGUARD S&P 500 UCITS ETF', kind: 'fund', quantity: 1000, value: 90250, cost: 60000, currency: 'EUR' },
			{ isin: 'US0846707026', description: 'BERKSHIRE HATHAWAY INC-CL B', kind: 'stock', quantity: 10.5, value: 5250, cost: 3150, currency: 'USD' }
		]);
	});

	it('deduce el cambio de los totales', () => {
		expect(statement.unitsPerEur).toEqual({ USD: expect.closeTo(1.25, 10) });
	});

	it('avisa de lo que deja fuera', () => {
		expect(statement.notices.join()).toMatch(/derivados.*AAPL 16JAN26 200 C.*cortas.*TSLA/);
	});

	it('da lo mismo en inglés', () => {
		const english = parseStatement(fixture('ib-activity-en.csv'));
		// Los conceptos del cambio de patrimonio se muestran tal como los escribe IB.
		const values = (s: typeof statement) => ({
			...s,
			activity: { ...s.activity!, navChange: s.activity!.navChange?.map((step) => step.value) }
		});
		expect(values(english)).toEqual(values(statement));
	});

	it('en inglés, lee el formato con la columna «Open» y sin las secciones opcionales', () => {
		const text = [
			'Statement,Header,Field Name,Field Value',
			'Statement,Data,BrokerName,Interactive Brokers Ireland Limited',
			'Statement,Data,Period,"January 1, 2024 - December 31, 2024"',
			'Account Information,Header,Field Name,Field Value',
			'Account Information,Data,Name,Jane Doe',
			'Account Information,Data,Base Currency,EUR',
			'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Open,Quantity,Mult,Cost Price,Cost Basis,Close Price,Value,Unrealized P/L,Code',
			'Open Positions,Data,Summary,Stocks,USD,AAPL,-,"1,500",1,100,"150,000",200,"300,000","150,000",',
			'Open Positions,Data,Lot,Stocks,USD,AAPL,"2023-03-15, 10:00:00","1,500",,100,"150,000",200,"300,000","150,000",',
			'Open Positions,Total,,Stocks,USD,,,,,,150000,,300000,150000,',
			'Open Positions,Total,,Stocks,EUR,,,,,,120000,,240000,120000,',
			'Financial Instrument Information,Header,Asset Category,Symbol,Description,Conid,Security ID,Underlying,Listing Exch,Multiplier,Type,Code',
			'Financial Instrument Information,Data,Stocks,AAPL,APPLE INC,265598,US0378331005,AAPL,NASDAQ,1,COMMON,'
		].join('\n');
		expect(parseStatement(text)).toMatchObject({
			holder: 'Jane Doe',
			asOf: '2024-12-31',
			custodyCountry: 'IE',
			unitsPerEur: { USD: 1.25 },
			positions: [{ isin: 'US0378331005', description: 'APPLE INC', kind: 'stock', quantity: 1500, value: 300_000, cost: 150_000, currency: 'USD' }]
		});
	});

	it('explica el problema si está en otro idioma o le falta la cartera', () => {
		const french = 'Statement,Header,Nom,Valeur\nPositions ouvertes,Header,Symbole\nPositions ouvertes,Data,AAPL';
		expect(() => parseStatement(french)).toThrow(/español o en inglés/);
		const partial = fixture('ib-activity-en.csv').replaceAll('Open Positions', 'Other');
		expect(() => parseStatement(partial)).toThrow(/no tiene la sección/);
	});

	it('lee dividendos y retenciones, sin las líneas de total', () => {
		expect(statement.activity!.cashFlows.map((f) => [f.type, f.date, f.description, f.isin, f.amount, f.currency])).toEqual([
			['dividend', '2025-03-26', 'VUSA', 'IE00B3XXRP09', 300, 'EUR'],
			['dividend', '2025-06-25', 'VUSA', 'IE00B3XXRP09', 960, 'EUR'],
			['dividend', '2025-06-12', 'MSFT', 'US5949181045', 50, 'USD'],
			['withholding', '2025-06-12', 'MSFT', 'US5949181045', -7.5, 'USD']
		]);
	});

	it('lee las compraventas, sin subtotales ni cambios de divisa', () => {
		expect(statement.activity!.trades).toEqual([
			{ date: '2025-02-03', description: 'SAP', currency: 'EUR', commission: 3, realized: 0 },
			{ date: '2025-06-20', description: 'MSFT', currency: 'USD', commission: 1.25, realized: 1498.75 }
		]);
	});

	it('lee la rentabilidad y el cambio de patrimonio, solo si cuadra', () => {
		expect(statement.activity!.timeWeightedReturn).toBeCloseTo(0.1845, 10);
		expect(statement.activity!.navChange).toHaveLength(7);
		const wrong = fixture('ib-activity-es.csv').replace('Comisiones,-4.55', 'Comisiones,-999');
		expect(parseStatement(wrong).activity!.navChange).toBeUndefined();
	});

	it('un extracto solo con posiciones sigue siendo válido', () => {
		const text = fixture('ib-activity-es.csv').split('\nValor liquidativo,')[0].replaceAll('Base de coste', 'Otra');
		const { positions, activity } = parseStatement(text);
		expect(positions[0].cost).toBeUndefined();
		expect(activity).toEqual({ cashFlows: [], trades: [], baseCurrency: 'EUR' });
	});

	it('no inventa cambios si la divisa base no es el euro', () => {
		const text = fixture('ib-activity-es.csv').replace('Divisa base,EUR', 'Divisa base,CHF');
		expect(parseStatement(text).unitsPerEur).toEqual({});
	});
});

describe('Interactive Brokers, consulta Flex', () => {
	it('usa los lotes con su fecha y descarta el resumen', () => {
		const { positions, unitsPerEur } = parseStatement(fixture('ib-flex-lots.csv'));
		expect(positions.map((p) => [p.isin, p.kind, p.quantity, p.acquisitionDate])).toEqual([
			['US0378331005', 'stock', 10, '2023-03-15'],
			['US0378331005', 'stock', 5, '2024-06-10'],
			['IE00B3XXRP09', 'fund', 100, '2022-01-03']
		]);
		expect(unitsPerEur).toEqual({ USD: 1.25 });
	});
});

describe('DEGIRO', () => {
	it('lee importes con miles y omite el efectivo', () => {
		const { positions, unitsPerEur, notices } = parseStatement(fixture('degiro-es.csv'));
		expect(positions).toEqual([
			{ isin: 'US0378331005', description: 'APPLE INC', kind: 'stock', quantity: 10, value: 2500, currency: 'USD' },
			{ isin: 'IE00B3XXRP09', description: 'VANGUARD S&P 500 UCITS ETF', kind: 'fund', quantity: 1200, value: 108300, currency: 'EUR' }
		]);
		expect(unitsPerEur).toEqual({ USD: 1.25 });
		expect(notices.join()).toContain('CASH & CASH FUND');
	});

	it('lee el formato con divisa e importe en la misma celda', () => {
		const { positions, unitsPerEur } = parseStatement(fixture('degiro-antiguo.csv'));
		expect(positions.map((p) => [p.isin, p.value, p.currency])).toEqual([
			['US0378331005', 2500, 'USD'],
			['DE0007164600', 4010, 'EUR']
		]);
		expect(unitsPerEur).toEqual({ USD: 1.25 });
	});
});

describe('plantilla CSV', () => {
	it('exportar y volver a cargar no pierde datos', () => {
		const flex = parseStatement(fixture('ib-flex-lots.csv'));
		const positions = flex.positions.map((p) => ({ ...p, origin: 'M' as const }));
		const again = parseStatement(toGenericCsv(positions, flex.unitsPerEur));
		expect(again).toMatchObject({ broker: 'generic', positions, unitsPerEur: flex.unitsPerEur });
	});

	it('la plantilla de ejemplo se puede cargar', () => {
		expect(parseStatement(GENERIC_TEMPLATE).positions).toHaveLength(2);
	});

	it('acepta las fechas que reescribe Excel y dice en qué línea está el error', () => {
		const line = 'isin;nombre;tipo;titulos;valor;divisa;fecha_adquisicion\nUS0378331005;APPLE;accion;1.000;5;USD;5/3/2024';
		expect(parseStatement(line).positions[0]).toMatchObject({ quantity: 1000, acquisitionDate: '2024-03-05' });
		expect(() => parseStatement(line.replace('accion', 'cosa'))).toThrow(/Línea 2.*cosa/);
	});
});
