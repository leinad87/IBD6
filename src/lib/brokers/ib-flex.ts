import type { AssetKind, BrokerStatement, Position } from '#lib/core/types.ts';
import { parseNumber } from '#lib/core/numbers.ts';
import { firstLine, guessKind, readRows, skippedNotice, toRecord, type Row } from './csv.ts';
import type { BrokerParser } from './types.ts';

/**
 * Consulta Flex de Interactive Brokers, sección Open Positions (CSV).
 * Con el nivel de detalle «Lot» trae la fecha de compra de cada lote, que es lo que
 * pide el 720: un registro por fecha de adquisición.
 */
const REQUIRED = ['ISIN', 'Description', 'Quantity', 'PositionValue', 'CurrencyPrimary'];

function kindOf(row: Row): AssetKind | undefined {
	switch (row.AssetClass) {
		case undefined:
		case '':
			return guessKind(row.Description);
		case 'STK':
			if (/ETC|ETN/i.test(row.SubCategory ?? '')) return 'bond';
			return /ETF|FUND/i.test(row.SubCategory ?? '') ? 'fund' : 'stock';
		case 'FUND':
			return 'fund';
		case 'BOND':
		case 'BILL':
			return 'bond';
		default:
			return undefined;
	}
}

/** "20240315", "2024-03-15;093000"... → 2024-03-15 */
function parseDate(text = ''): string | undefined {
	const match = text.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
	return match ? match.slice(1).join('-') : undefined;
}

export const ibFlex: BrokerParser = {
	id: 'ib-flex',
	name: 'Interactive Brokers (Flex Query)',
	hint: 'Consulta Flex de posiciones abiertas en CSV; con nivel «Lot» incluye las fechas de compra',

	detect: (text) => REQUIRED.every((name) => firstLine(text).includes(name)),

	parse(text): BrokerStatement {
		const [header, ...lines] = readRows(text);
		const all = lines
			// Con varias secciones o cuentas, la cabecera se repite.
			.filter((cells) => cells.length === header.length && cells[0] !== header[0])
			.map((cells) => toRecord(header, cells));

		const hasLots = all.some((r) => r.LevelOfDetail === 'LOT');
		const rows = hasLots ? all.filter((r) => r.LevelOfDetail === 'LOT') : all;

		const positions: Position[] = [];
		const unsupported: string[] = [];
		const shorts: string[] = [];
		const toBase: Record<string, number> = {};

		for (const row of rows) {
			const kind = kindOf(row);
			const quantity = parseNumber(row.Quantity, '.');
			if (!kind) unsupported.push(row.Description);
			else if (quantity < 0) shorts.push(row.Description);
			else {
				positions.push({
					isin: row.ISIN.toUpperCase(),
					description: row.Description,
					kind,
					quantity,
					value: parseNumber(row.PositionValue, '.'),
					cost: row.CostBasisMoney ? parseNumber(row.CostBasisMoney, '.') : undefined,
					currency: row.CurrencyPrimary,
					acquisitionDate: hasLots ? parseDate(row.OpenDateTime) : undefined
				});
				const rate = parseNumber(row.FXRateToBase, '.');
				if (rate > 0) toBase[row.CurrencyPrimary] = rate;
			}
		}

		// La consulta no dice cuál es la divisa base: solo es seguro con alguna posición en EUR.
		const eur = toBase.EUR;
		const unitsPerEur = Object.fromEntries(
			Object.entries(eur ? toBase : {})
				.filter(([currency]) => currency !== 'EUR')
				.map(([currency, rate]) => [currency, eur / rate])
		);

		return {
			broker: ibFlex.id,
			holder: rows[0]?.ClientName || undefined,
			asOf: parseDate(rows[0]?.ReportDate),
			positions,
			unitsPerEur,
			notices: [
				...skippedNotice('No se incluyen derivados ni otros activos no admitidos', unsupported),
				...skippedNotice('No se incluyen posiciones cortas', shorts)
			]
		};
	}
};
