import type { BrokerStatement, Position } from '#lib/core/types.ts';
import { parseNumber, type DecimalSeparator } from '#lib/core/numbers.ts';
import { firstLine, guessKind, pick, readRows, skippedNotice, toRecord } from './csv.ts';
import type { BrokerParser } from './types.ts';

/** Cartera de DEGIRO (Portfolio.csv), en español o inglés. */
const COLUMN = {
	name: ['Producto', 'Product'],
	isin: ['Symbol/ISIN', 'Símbolo/ISIN'],
	quantity: ['Cantidad', 'Amount', 'Quantity'],
	local: ['Valor local', 'Local value'],
	eur: ['Valor en EUR', 'Value in EUR']
} as const;

const indexOf = (header: string[], names: readonly string[]) => header.findIndex((h) => names.includes(h));

export const degiro: BrokerParser = {
	id: 'degiro',
	name: 'DEGIRO',
	hint: 'Cartera a 31 de diciembre exportada en CSV',

	detect: (text) => {
		const header = firstLine(text);
		return header.includes('ISIN') && COLUMN.eur.some((name) => header.includes(name));
	},

	parse(text): BrokerStatement {
		// DEGIRO entrecomilla solo el número (USD "1.234,56"), y eso no es CSV válido.
		const [header, ...lines] = readRows(text.replace(/([A-Z]{3}) "([^"\r\n]*)"/g, '"$1 $2"'));
		const localIndex = indexOf(header, COLUMN.local);
		if (localIndex < 0 || indexOf(header, COLUMN.quantity) < 0 || indexOf(header, COLUMN.name) < 0) {
			throw new Error('Faltan columnas en el fichero de DEGIRO. Exporta la cartera en CSV sin modificarla.');
		}

		const eurIndex = indexOf(header, COLUMN.eur);
		const decimal: DecimalSeparator = lines.some((cells) => /,\d{1,2}$/.test(cells[eurIndex] ?? '')) ? ',' : '.';

		const positions: Position[] = [];
		const cash: string[] = [];
		const shorts: string[] = [];
		const unitsPerEur: Record<string, number> = {};

		for (const cells of lines) {
			const row = toRecord(header, cells);
			const description = pick(row, COLUMN.name);
			const isin = pick(row, COLUMN.isin).toUpperCase();
			if (!isin && /\bCASH\b/i.test(description)) {
				cash.push(description);
				continue;
			}

			// "USD 1.234,56" en una celda, o la divisa y el importe en dos seguidas.
			const local = `${cells[localIndex]} ${header[localIndex + 1] === '' ? cells[localIndex + 1] : ''}`;
			const currency = local.match(/[A-Z]{3}/)?.[0] ?? '';
			const value = parseNumber(local.replace(currency, ''), decimal);
			const quantity = parseNumber(pick(row, COLUMN.quantity), decimal);

			if (quantity < 0) {
				shorts.push(description);
				continue;
			}
			positions.push({ isin, description, kind: guessKind(description), quantity, value, currency });

			const rate = value / parseNumber(cells[eurIndex], decimal);
			if (currency && currency !== 'EUR' && rate > 0 && isFinite(rate)) unitsPerEur[currency] ??= rate;
		}

		return {
			broker: degiro.id,
			positions,
			unitsPerEur,
			notices: [
				'DEGIRO no indica la fecha del fichero: comprueba que lo exportaste a 31 de diciembre.',
				'DEGIRO no distingue acciones de fondos y ETF: se deduce del nombre. Revisa la columna Tipo.',
				...skippedNotice('No se incluye el efectivo', cash),
				...skippedNotice('No se incluyen posiciones cortas', shorts)
			]
		};
	}
};
