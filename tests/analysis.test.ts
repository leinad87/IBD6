import { describe, expect, it } from 'vitest';
import { analyze, foldOthers } from '#lib/analysis/analyze.ts';
import { parseStatement } from '#lib/brokers/index.ts';
import { assemble, type Rates, type Source } from '#lib/modelo720/declaration.ts';
import { parsePrevious } from '#lib/modelo720/previous.ts';
import { declarant, fixture } from './helpers.ts';

const source = (id: string, file: string): Source => ({ id, statement: parseStatement(fixture(file)), custodyCountry: 'IE' });
const previous = parsePrevious(fixture('modelo-720-2024-antiguo.720'));

function run(sources: Source[], rates: Rates = { USD: 1.25 }, prev?: typeof previous) {
	return analyze(assemble(declarant(), sources, rates, prev).assets, sources, rates, prev);
}

describe('análisis de la cartera', () => {
	const ib = run([source('ib', 'ib-activity-es.csv')]);

	it('total, pesos y concentración', () => {
		expect(ib.total).toBeCloseTo(98_460, 6); // 4.010 + 90.250 + 5.250/1,25
		expect(ib.holdings.map((h) => h.name)).toEqual(['VANGUARD S&P 500 UCITS ETF', 'BERKSHIRE HATHAWAY INC-CL B', 'SAP SE']);
		expect(ib.holdings.reduce((sum, h) => sum + h.weight, 0)).toBeCloseTo(1, 10);
		expect(ib.concentration.top1).toBeCloseTo(90_250 / 98_460, 10);
		expect(ib.concentration.top5).toBeCloseTo(1, 10);
		expect(ib.concentration.effective).toBeCloseTo(1.1853, 4);
	});

	it('cada distribución suma el total', () => {
		for (const slices of Object.values(ib.breakdowns)) {
			expect(slices.reduce((sum, s) => sum + s.value, 0)).toBeCloseTo(ib.total, 6);
		}
		expect(ib.breakdowns.country.map((s) => s.label)).toEqual(['Irlanda', 'Estados Unidos', 'Alemania']);
		expect(ib.breakdowns.kind[0]).toMatchObject({ label: 'Fondos y ETF', value: 90_250 });
	});

	it('plusvalía latente', () => {
		// 98.460 - (2.400 + 60.000 + 3.150/1,25)
		expect(ib.gain).toEqual({ amount: expect.closeTo(33_540, 6), ratio: expect.closeTo(33_540 / 64_920, 10), coverage: 1 });
	});

	it('dividendos, retenciones, ventas y comisiones en euros', () => {
		expect(ib.activity).toMatchObject({
			dividends: expect.closeTo(1300, 6),
			withheld: expect.closeTo(6, 6),
			realized: expect.closeTo(1199, 6),
			commissions: expect.closeTo(4, 6)
		});
		expect(ib.activity!.months).toHaveLength(12);
		expect(ib.activity!.months.filter((m) => m.value).map((m) => [m.month, m.value])).toEqual([['2025-03', 300], ['2025-06', 1000]]);
		// MSFT ya se vendió: sigue apareciendo con el nombre del extracto.
		expect(ib.activity!.payers.map((p) => p.name)).toEqual(['VANGUARD S&P 500 UCITS ETF', 'MSFT']);
		expect(ib.holdings[0].dividends).toBe(1260);
	});

	it('la evolución de la cuenta empieza y acaba en los saldos', () => {
		const { steps, timeWeightedReturn } = ib.accounts[0];
		expect(timeWeightedReturn).toBeCloseTo(0.1845, 10);
		expect([steps[0].value, steps.at(-1)!.value]).toEqual([80_000, 99_790]);
	});

	it('suma el mismo valor en varios brokers y calcula la plusvalía solo donde hay coste', () => {
		const both = run([source('ib', 'ib-activity-es.csv'), source('dg', 'degiro-es.csv')]);
		const vusa = both.holdings.find((h) => h.isin === 'IE00B3XXRP09')!;
		expect(vusa).toMatchObject({ value: 198_550, cost: 60_000, gain: 30_250 });
		expect(both.gain!.amount).toBeCloseTo(33_540, 6);
		expect(both.gain!.coverage).toBeCloseTo(98_460 / 208_760, 10);
		expect(both.breakdowns.broker.map((s) => s.label)).toEqual(['DEGIRO', 'Interactive Brokers']);
		expect(both.gaps).toEqual(['DEGIRO: el fichero no trae el precio de coste, los dividendos ni las comisiones.']);
	});

	it('sin movimientos no inventa ceros', () => {
		const degiro = run([source('dg', 'degiro-es.csv')]);
		expect(degiro.activity).toBeUndefined();
		expect(degiro.gain).toBeUndefined();
		expect(degiro.accounts).toEqual([]);
	});

	it('avisa de las divisas sin cambio y no las suma', () => {
		const partial = run([source('ib', 'ib-activity-es.csv')], {});
		expect(partial.missingRates).toEqual(['USD']);
		expect(partial.total).toBe(94_260);
	});

	it('compara con el 720 anterior y no cuenta lo extinguido en el total', () => {
		const compared = run([source('ib', 'ib-activity-es.csv')], { USD: 1.25 }, previous);
		expect(compared.total).toBeCloseTo(98_460, 6);
		const change = (name: string) => compared.changes.find((c) => c.name.startsWith(name));
		expect(change('VANGUARD')).toMatchObject({ before: 60_000, now: 90_250 });
		expect(change('SAP')).toMatchObject({ before: 0, now: 4010 });
		expect(change('MICROSOFT')).toMatchObject({ before: 10_000, now: 0 });
		expect(compared.changes[0].name).toMatch(/^VANGUARD/);
	});

	it('sin datos no falla', () => {
		expect(run([])).toMatchObject({ total: 0, holdings: [], concentration: { top1: 0, top5: 0, effective: 0 } });
	});
});

it('agrupa la cola en «Otros», pero nunca para un solo elemento', () => {
	const slices = Array.from({ length: 5 }, (_, i) => ({ label: `${i}`, value: 1, share: 0.2 }));
	expect(foldOthers(slices, 4)).toHaveLength(5);
	expect(foldOthers(slices, 3).at(-1)).toEqual({ label: 'Otros (2)', value: 2, share: 0.4 });
});
