import Papa from 'papaparse';
import type { AssetKind, BrokerStatement, Origin, Position } from '#lib/core/types.ts';
import { parseNumber } from '#lib/core/numbers.ts';
import { firstLine, readRows, toRecord } from './csv.ts';
import type { BrokerParser } from './types.ts';

/**
 * CSV propio: el formato intermedio en una hoja de cálculo. Sirve para brokers sin lector,
 * y para exportar la cartera, completarla en Excel y volver a cargarla.
 */
export const GENERIC_COLUMNS = [
	'isin', 'nombre', 'tipo', 'titulos', 'valor', 'divisa', 'cambio_eur',
	'fecha_adquisicion', 'origen', 'fecha_extincion', 'pais_emisor', 'coste'
] as const;

const REQUIRED = ['isin', 'nombre', 'tipo', 'titulos', 'valor', 'divisa'];
const KIND_NAMES: Record<AssetKind, string> = { stock: 'accion', fund: 'fondo', bond: 'bono' };

/** Acepta 2024-03-15 y 15/03/2024 (Excel la convierte solo). */
function parseDate(text = ''): string | undefined {
	const spanish = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
	if (spanish) return `${spanish[3]}-${spanish[2].padStart(2, '0')}-${spanish[1].padStart(2, '0')}`;
	return text || undefined;
}

export const generic: BrokerParser = {
	id: 'generic',
	name: 'Plantilla CSV',
	hint: 'Para cualquier otro broker: rellena la plantilla en una hoja de cálculo',

	detect: (text) => {
		const header = firstLine(text).toLowerCase();
		return REQUIRED.every((name) => header.includes(name));
	},

	parse(text): BrokerStatement {
		const [header, ...lines] = readRows(text);
		const names = header.map((h) => h.toLowerCase());
		const unitsPerEur: Record<string, number> = {};

		const positions = lines.map((cells, i): Position => {
			const row = toRecord(names, cells);
			const kind = (Object.keys(KIND_NAMES) as AssetKind[]).find((k) => KIND_NAMES[k] === row.tipo.toLowerCase());
			if (!kind) throw new Error(`Línea ${i + 2}: el tipo debe ser accion, fondo o bono (pone «${row.tipo}»).`);
			const origin = row.origen?.toUpperCase() || undefined;
			if (origin && !['A', 'M', 'C'].includes(origin)) throw new Error(`Línea ${i + 2}: el origen debe ser A, M o C.`);

			const currency = row.divisa.toUpperCase();
			const rate = parseNumber(row.cambio_eur, ',');
			if (currency !== 'EUR' && rate > 0) unitsPerEur[currency] ??= rate;

			return {
				isin: row.isin.toUpperCase(),
				description: row.nombre,
				kind,
				quantity: parseNumber(row.titulos, ','),
				value: parseNumber(row.valor, ','),
				cost: row.coste ? parseNumber(row.coste, ',') : undefined,
				currency,
				acquisitionDate: parseDate(row.fecha_adquisicion),
				origin: origin as Origin | undefined,
				extinctionDate: parseDate(row.fecha_extincion),
				issuerCountry: row.pais_emisor?.toUpperCase() || undefined
			};
		});
		return { broker: generic.id, positions, unitsPerEur, notices: [] };
	}
};

/** Inversa del lector. Con punto y coma, coma decimal y BOM, como lo espera Excel en español. */
export function toGenericCsv(positions: readonly Position[], unitsPerEur: Record<string, number | null | undefined>): string {
	const number = (n: number | null | undefined) => (n == null || isNaN(n) ? '' : String(n).replace('.', ','));
	const data = positions.map((p) => [
		p.isin, p.description, KIND_NAMES[p.kind], number(p.quantity), number(p.value), p.currency,
		p.currency === 'EUR' ? '1' : number(unitsPerEur[p.currency]),
		p.acquisitionDate ?? '', p.origin ?? '', p.extinctionDate ?? '', p.issuerCountry ?? '', number(p.cost)
	]);
	return '\uFEFF' + Papa.unparse({ fields: [...GENERIC_COLUMNS], data }, { delimiter: ';' });
}

export const GENERIC_TEMPLATE = toGenericCsv(
	[
		{ isin: 'US0378331005', description: 'APPLE INC', kind: 'stock', quantity: 10, value: 2500.5, cost: 1800, currency: 'USD', acquisitionDate: '2024-03-15' },
		{ isin: 'IE00B3XXRP09', description: 'VANGUARD S&P 500 UCITS ETF', kind: 'fund', quantity: 25, value: 2400, currency: 'EUR', acquisitionDate: '2023-06-01' }
	],
	{ USD: 1.1 }
);
