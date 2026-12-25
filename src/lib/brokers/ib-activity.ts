import type { Activity, AssetKind, BrokerStatement, CashFlow, Position } from '#lib/core/types.ts';
import { parseNumber } from '#lib/core/numbers.ts';
import { firstLine, pick, readRows, skippedNotice, toRecord, type Row } from './csv.ts';
import type { BrokerParser } from './types.ts';

/**
 * Extracto de actividad de Interactive Brokers (CSV), en español o inglés.
 *
 * Son varias tablas en un mismo CSV: la columna 1 es la sección, la 2 el tipo de línea
 * (Header, Data, SubTotal, Total) y el resto depende de la última línea Header.
 */
const SECTION = {
	statement: ['Statement'],
	account: ['Información sobre la cuenta', 'Account Information'],
	positions: ['Posiciones abiertas', 'Open Positions'],
	instruments: ['Información de instrumento financiero', 'Financial Instrument Information'],
	trades: ['Operaciones', 'Trades'],
	dividends: ['Dividendos', 'Dividends'],
	withholding: ['Retención de impuestos', 'Withholding Tax'],
	nav: ['Valor liquidativo', 'Net Asset Value'],
	navChange: ['Cambio en NAV', 'Cambio en el NAV', 'Cambio en el valor liquidativo', 'Change in NAV']
} as const;

const COLUMN = {
	fieldName: ['Nombre del campo', 'Field Name'],
	fieldValue: ['Valor del campo', 'Field Value'],
	category: ['Categoría de activo', 'Asset Category'],
	symbol: ['Símbolo', 'Symbol'],
	description: ['Descripción', 'Description'],
	securityId: ['Id. de seguridad', 'Security ID'],
	type: ['Tipo', 'Type'],
	currency: ['Divisa', 'Currency'],
	quantity: ['Cantidad', 'Quantity'],
	value: ['Valor', 'Value'],
	cost: ['Base de coste', 'Cost Basis'],
	date: ['Fecha', 'Date'],
	dateTime: ['Fecha/Hora', 'Date/Time'],
	amount: ['Cantidad', 'Importe', 'Amount'],
	commission: ['Tarifa/com.', 'Comm/Fee'],
	realized: ['PyG realizadas', 'Realized P/L']
} as const;

const MONTHS = ['ene|jan', 'feb', 'mar', 'abr|apr', 'may', 'jun', 'jul', 'ago|aug', 'sep', 'oct', 'nov', 'dic|dec'].map(
	(m) => new RegExp(`^(${m})`, 'i')
);

/** Filial de IB → país donde están depositados los valores. */
const ENTITY_COUNTRY: [RegExp, string][] = [
	[/ireland/i, 'IE'],
	[/luxembourg/i, 'LU'],
	[/central europe/i, 'HU'],
	[/u\.?k\.?\b/i, 'GB'],
	[/\bLLC\b/i, 'US']
];

interface Line {
	kind: string;
	row: Row;
}

function readSections(text: string): Map<string, Line[]> {
	const sections = new Map<string, Line[]>();
	const headers = new Map<string, string[]>();
	for (const [section, kind, ...cells] of readRows(text, ',')) {
		// Una sección puede repetir cabecera con otras columnas (p. ej. una por tipo de activo).
		if (kind === 'Header') headers.set(section, cells);
		else if (headers.has(section)) {
			const lines = sections.get(section) ?? [];
			lines.push({ kind, row: toRecord(headers.get(section)!, cells) });
			sections.set(section, lines);
		}
	}
	return sections;
}

/** "Enero 1, 2025 - Diciembre 31, 2025" → 2025-12-31 */
function parsePeriodEnd(period: string): string | undefined {
	const match = [...period.matchAll(/(\p{L}+)\s+(\d{1,2}),\s*(\d{4})/gu)].at(-1);
	const month = match ? MONTHS.findIndex((re) => re.test(match[1])) + 1 : 0;
	return match && month ? `${match[3]}-${String(month).padStart(2, '0')}-${match[2].padStart(2, '0')}` : undefined;
}

function kindOf(category: string, type: string): AssetKind | undefined {
	if (/^(bono|bond|letra|t-?bill|treasury|tesoro)/i.test(category)) return 'bond';
	if (/^(fondo|fund|mutual)/i.test(category)) return 'fund';
	if (/^(accion|stock)/i.test(category)) {
		if (/\b(ETC|ETN)\b/i.test(type)) return 'bond';
		return /\b(ETF|FUND)\b/i.test(type) ? 'fund' : 'stock';
	}
	return undefined; // opciones, futuros, CFD, divisas...
}

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}/.test(text);
const optionalNumber = (text: string) => {
	const n = parseNumber(text, '.');
	return isNaN(n) ? undefined : n;
};

function readActivity(rows: (names: readonly string[]) => Row[], baseCurrency: string): Activity {
	// Las líneas de total llevan "Total" en la divisa y no tienen fecha.
	const cashFlows = (type: CashFlow['type'], names: readonly string[]): CashFlow[] =>
		rows(names)
			.filter((row) => isDate(pick(row, COLUMN.date)))
			.map((row) => {
				// "AAPL(US0378331005) Cash Dividend USD 0.24 per Share"
				const text = pick(row, COLUMN.description);
				const [, symbol, isin] = text.match(/^([^(]+?)\s*\(([A-Z]{2}[A-Z0-9]{9}\d)\)/) ?? [];
				return {
					type,
					date: pick(row, COLUMN.date).slice(0, 10),
					isin: isin ?? '',
					description: symbol ?? text,
					amount: optionalNumber(pick(row, COLUMN.amount)) ?? 0,
					currency: pick(row, COLUMN.currency)
				};
			});

	const trades = rows(SECTION.trades)
		.filter((row) => /^(order|orden)$/i.test(row.DataDiscriminator ?? ''))
		// Los cambios de divisa usan otras columnas y no son compraventas de valores.
		.filter((row) => !/^f[oó]rex/i.test(pick(row, COLUMN.category)) && isDate(pick(row, COLUMN.dateTime)))
		.map((row) => ({
			date: pick(row, COLUMN.dateTime).slice(0, 10),
			description: pick(row, COLUMN.symbol),
			currency: pick(row, COLUMN.currency),
			commission: 0 - (optionalNumber(pick(row, COLUMN.commission)) ?? 0),
			realized: optionalNumber(pick(row, COLUMN.realized)) ?? 0
		}));

	// Los conceptos cambian con el idioma y la cuenta: se leen por posición y solo se usan si cuadran.
	const change = rows(SECTION.navChange).map((row) => ({
		label: pick(row, COLUMN.fieldName),
		value: parseNumber(pick(row, COLUMN.fieldValue), '.')
	}));
	const end = change.at(-1)?.value ?? NaN;
	const sum = change.slice(0, -1).reduce((total, item) => total + item.value, 0);
	const balances = change.length >= 2 && Math.abs(sum - end) <= 0.01 * change.length + Math.abs(end) * 1e-6;

	// Tabla de una sola celda dentro de la sección: "12.34%"
	const twr = rows(SECTION.nav)
		.map((row) => Object.values(row))
		.find((cells) => cells.length === 1 && /^[+-]?[\d.,]+\s*%$/.test(cells[0]));

	return {
		cashFlows: [...cashFlows('dividend', SECTION.dividends), ...cashFlows('withholding', SECTION.withholding)],
		trades,
		baseCurrency,
		navChange: balances ? change : undefined,
		timeWeightedReturn: twr && parseNumber(twr[0].replace('%', ''), '.') / 100
	};
}

/** Cambios implícitos: tras cada total en divisa viene ese mismo total en la divisa base. */
function readRates(totals: Row[], base: string): Record<string, number> {
	const toBase: Record<string, number> = { [base]: 1 };
	totals.forEach((row, i) => {
		const next = totals[i + 1];
		const currency = pick(row, COLUMN.currency);
		if (!next || currency === base || pick(next, COLUMN.currency) !== base) return;
		const rate = parseNumber(pick(next, COLUMN.value), '.') / parseNumber(pick(row, COLUMN.value), '.');
		if (rate > 0 && isFinite(rate)) toBase[currency] ??= rate;
	});

	if (!toBase.EUR) return {};
	return Object.fromEntries(
		Object.entries(toBase)
			.filter(([currency]) => currency !== 'EUR')
			.map(([currency, rate]) => [currency, toBase.EUR / rate])
	);
}

export const ibActivity: BrokerParser = {
	id: 'ib-activity',
	name: 'Interactive Brokers',
	hint: 'Extracto de actividad anual en CSV, en español o inglés',

	detect: (text) => /^"?Statement"?,"?Header"?,/.test(firstLine(text)),

	parse(text): BrokerStatement {
		const sections = readSections(text);
		const rows = (names: readonly string[], kind = 'Data') =>
			names.flatMap((n) => sections.get(n) ?? []).filter((l) => l.kind === kind).map((l) => l.row);
		const field = (names: readonly string[], ...fields: string[]) => {
			const row = rows(names).find((r) => fields.includes(pick(r, COLUMN.fieldName)));
			return row && pick(row, COLUMN.fieldValue);
		};

		if (!SECTION.positions.some((n) => sections.has(n))) {
			const known = SECTION.account.some((n) => sections.has(n));
			throw new Error(
				known
					? 'El extracto no tiene la sección «Posiciones abiertas» (Open Positions). Descarga el extracto de actividad completo.'
					: 'El extracto debe estar en español o en inglés. Cambia el idioma al descargarlo de Interactive Brokers.'
			);
		}

		const instruments = new Map<string, Row>();
		for (const row of rows(SECTION.instruments)) {
			// "BRK B, BRKB": un instrumento puede traer varios símbolos.
			for (const symbol of pick(row, COLUMN.symbol).split(',')) instruments.set(symbol.trim(), row);
		}

		const positions: Position[] = [];
		const unsupported: string[] = [];
		const shorts: string[] = [];

		for (const row of rows(SECTION.positions)) {
			// Con el desglose por lotes activado, cada lote repite parte del resumen.
			if (/^lot/i.test(row.DataDiscriminator ?? '')) continue;

			const symbol = pick(row, COLUMN.symbol);
			const instrument = instruments.get(symbol) ?? {};
			const kind = kindOf(pick(row, COLUMN.category), pick(instrument, COLUMN.type));
			const quantity = parseNumber(pick(row, COLUMN.quantity), '.');
			if (!kind) unsupported.push(symbol);
			else if (quantity < 0) shorts.push(symbol);
			else {
				positions.push({
					isin: pick(instrument, COLUMN.securityId).toUpperCase(),
					description: pick(instrument, COLUMN.description) || symbol,
					kind,
					quantity,
					value: parseNumber(pick(row, COLUMN.value), '.'),
					cost: optionalNumber(pick(row, COLUMN.cost)),
					currency: pick(row, COLUMN.currency)
				});
			}
		}

		const base = field(SECTION.account, 'Divisa base', 'Base Currency') || 'EUR';
		const entity = field(SECTION.statement, 'BrokerName') ?? '';
		const holder = field(SECTION.account, 'Nombre', 'Name');

		return {
			broker: ibActivity.id,
			holder,
			asOf: parsePeriodEnd(field(SECTION.statement, 'Period', 'Período', 'Periodo') ?? ''),
			custodyCountry: ENTITY_COUNTRY.find(([re]) => re.test(entity))?.[1],
			positions,
			unitsPerEur: readRates(rows(SECTION.positions, 'Total'), base),
			activity: readActivity((names) => rows(names), base),
			notices: [
				...skippedNotice('No se incluyen derivados ni otros activos no admitidos', unsupported),
				...skippedNotice('No se incluyen posiciones cortas', shorts)
			]
		};
	}
};
