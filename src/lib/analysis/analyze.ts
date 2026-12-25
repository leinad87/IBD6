import type { AssetKind } from '#lib/core/types.ts';
import { brokerName } from '#lib/brokers/index.ts';
import { convertToEur, type DeclaredAsset, type Rates, type Source } from '#lib/modelo720/declaration.ts';
import { isSameSecurity, type PreviousDeclaration } from '#lib/modelo720/previous.ts';

/** Un valor con todos sus lotes y brokers sumados. Importes en euros. */
export interface Holding {
	isin: string;
	name: string;
	value: number;
	/** 0-1 */
	weight: number;
	/** Solo de la parte con precio de coste. undefined si no hay ninguna. */
	cost?: number;
	gain?: number;
	/** Dividendos brutos del periodo. */
	dividends: number;
}

export interface Slice {
	label: string;
	value: number;
	share: number;
}

export interface Analysis {
	total: number;
	holdings: Holding[];
	breakdowns: { kind: Slice[]; currency: Slice[]; country: Slice[]; broker: Slice[] };
	concentration: { top1: number; top5: number; effective: number };
	/** Plusvalía latente. `coverage` es la parte de la cartera con precio de coste. */
	gain?: { amount: number; ratio: number; coverage: number };
	/** undefined si ningún extracto trae movimientos. */
	activity?: {
		dividends: number;
		withheld: number;
		commissions: number;
		realized: number;
		months: { month: string; value: number }[];
		payers: { name: string; gross: number; withheld: number }[];
	};
	accounts: { name: string; timeWeightedReturn?: number; steps: { label: string; value: number }[] }[];
	changes: { name: string; before: number; now: number }[];
	/** Qué no trae cada extracto. */
	gaps: string[];
	/** Divisas sin tipo de cambio: sus importes no están incluidos. */
	missingRates: string[];
}

const KIND_LABELS: Record<AssetKind, string> = { stock: 'Acciones', fund: 'Fondos y ETF', bond: 'Bonos y ETC' };
const regions = new Intl.DisplayNames('es', { type: 'region' });
const countryName = (code: string | undefined) => {
	try {
		return code ? (regions.of(code) ?? code) : 'Sin identificar';
	} catch {
		return code!;
	}
};

const sum = <T>(list: readonly T[], value: (item: T) => number) => list.reduce((total, item) => total + value(item), 0);

function breakdown(assets: readonly DeclaredAsset[], total: number, label: (asset: DeclaredAsset) => string): Slice[] {
	const groups = new Map<string, number>();
	for (const asset of assets) groups.set(label(asset), (groups.get(label(asset)) ?? 0) + asset.valueEur!);
	return [...groups]
		.map(([name, value]) => ({ label: name, value, share: total ? value / total : 0 }))
		.sort((a, b) => b.value - a.value);
}

/** Deja los `max` primeros y suma el resto en «Otros». */
export function foldOthers(slices: readonly Slice[], max: number): Slice[] {
	if (slices.length <= max + 1) return [...slices];
	const rest = slices.slice(max);
	return [
		...slices.slice(0, max),
		{ label: `Otros (${rest.length})`, value: sum(rest, (s) => s.value), share: sum(rest, (s) => s.share) }
	];
}

/** Todos los meses de los años con cobros, también los que no tienen. */
function monthly(items: { date: string; value: number }[]) {
	if (!items.length) return [];
	const years = items.map((i) => Number(i.date.slice(0, 4)));
	const [from, to] = [Math.min(...years), Math.max(...years)];
	return Array.from({ length: (to - from + 1) * 12 }, (_, i) => {
		const month = `${from + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
		return { month, value: sum(items.filter((item) => item.date.startsWith(month)), (item) => item.value) };
	});
}

/**
 * Indicadores de la cartera. `assets` es la salida de `assemble`; lo extinguido no cuenta.
 * Todo se convierte al cambio de 31 de diciembre, también dividendos y coste: da una idea
 * de la cartera, pero no son las cifras de la declaración de la renta.
 */
export function analyze(
	assets: readonly DeclaredAsset[],
	sources: readonly Source[],
	unitsPerEur: Rates,
	previous?: PreviousDeclaration
): Analysis {
	const missing = new Set<string>();
	const toEur = (value: number, currency: string) => {
		const eur = convertToEur(value, currency, unitsPerEur);
		if (eur === null) missing.add(currency);
		return eur ?? 0;
	};

	const held = assets.filter((asset) => {
		if (asset.origin === 'C') return false;
		if (asset.valueEur === null) missing.add(asset.currency);
		return asset.valueEur !== null && Number.isFinite(asset.valueEur);
	});
	const total = sum(held, (a) => a.valueEur!);

	// Movimientos
	const active = sources.filter((s) => s.statement.activity);
	const flows = active.flatMap((s) =>
		s.statement.activity!.cashFlows.map((f) => ({ ...f, value: toEur(f.amount, f.currency) }))
	);
	const trades = active.flatMap((s) => s.statement.activity!.trades);
	const dividends = flows.filter((f) => f.type === 'dividend');

	// Valores, sumando lotes y brokers
	const groups: DeclaredAsset[][] = [];
	for (const asset of held) {
		const group = groups.find((g) => isSameSecurity(g[0], asset));
		if (group) group.push(asset);
		else groups.push([asset]);
	}
	const holdings = groups
		.map((group): Holding => {
			const value = sum(group, (a) => a.valueEur!);
			const costed = group.filter((a) => a.cost !== undefined && Number.isFinite(a.cost));
			const cost = costed.length ? sum(costed, (a) => toEur(a.cost!, a.currency)) : undefined;
			const isin = group.find((a) => a.isin)?.isin ?? '';
			return {
				isin,
				name: group[0].description || isin || 'Sin nombre',
				value,
				weight: total ? value / total : 0,
				cost,
				gain: cost === undefined ? undefined : sum(costed, (a) => a.valueEur!) - cost,
				dividends: isin ? sum(dividends.filter((d) => d.isin === isin), (d) => d.value) : 0
			};
		})
		.sort((a, b) => b.value - a.value);

	const costed = held.filter((a) => a.cost !== undefined && Number.isFinite(a.cost));
	const cost = sum(costed, (a) => toEur(a.cost!, a.currency));
	const costedValue = sum(costed, (a) => a.valueEur!);

	const payers = new Map<string, { name: string; gross: number; withheld: number }>();
	for (const flow of flows) {
		const key = flow.isin || flow.description;
		const name = holdings.find((h) => h.isin && h.isin === flow.isin)?.name ?? flow.description;
		const payer = payers.get(key) ?? { name, gross: 0, withheld: 0 };
		if (flow.type === 'dividend') payer.gross += flow.value;
		else payer.withheld -= flow.value;
		payers.set(key, payer);
	}

	const sourceOf = (asset: DeclaredAsset) => sources.find((s) => asset.id.startsWith(`${s.id}:`));

	const accounts = active.flatMap(({ statement }) => {
		const { navChange, timeWeightedReturn, baseCurrency } = statement.activity!;
		if (!navChange && timeWeightedReturn === undefined) return [];
		const steps = (navChange ?? [])
			.filter((step, i, all) => i === 0 || i === all.length - 1 || step.value !== 0)
			.map((step) => ({ label: step.label, value: toEur(step.value, baseCurrency) }));
		return [{ name: brokerName(statement.broker), timeWeightedReturn, steps }];
	});

	const changes: Analysis['changes'] = [];
	if (previous) {
		const before: { asset: PreviousDeclaration['holdings'][number]; value: number }[] = [];
		for (const holding of previous.holdings) {
			const same = before.find((b) => isSameSecurity(b.asset, holding));
			if (same) same.value += holding.declaredValue;
			else before.push({ asset: holding, value: holding.declaredValue });
		}
		const matched = new Set<object>();
		for (const group of groups) {
			const old = before.find((b) => isSameSecurity(b.asset, group[0]));
			if (old) matched.add(old);
			changes.push({
				name: group[0].description || group[0].isin,
				before: old?.value ?? 0,
				now: sum(group, (a) => a.valueEur!)
			});
		}
		for (const old of before) {
			if (!matched.has(old)) changes.push({ name: old.asset.description || old.asset.isin, before: old.value, now: 0 });
		}
		changes.sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before));
	}

	const gaps = sources.flatMap(({ statement }) => {
		const lacks = [
			...(statement.positions.some((p) => p.cost !== undefined) ? [] : ['el precio de coste']),
			...(statement.activity ? [] : ['los dividendos ni las comisiones'])
		];
		return lacks.length ? [`${brokerName(statement.broker)}: el fichero no trae ${lacks.join(', ')}.`] : [];
	});

	const byWeight = holdings.map((h) => h.weight);
	return {
		total,
		holdings,
		breakdowns: {
			kind: breakdown(held, total, (a) => KIND_LABELS[a.kind]),
			currency: breakdown(held, total, (a) => a.currency),
			country: breakdown(held, total, (a) => countryName(a.issuerCountry)),
			broker: breakdown(held, total, (a) => brokerName(sourceOf(a)?.statement.broker ?? '') || 'Otro')
		},
		concentration: {
			top1: byWeight[0] ?? 0,
			top5: sum(byWeight.slice(0, 5), (w) => w),
			// Inversa del índice de Herfindahl: a cuántas posiciones iguales equivale la cartera.
			effective: total ? 1 / sum(byWeight, (w) => w * w) : 0
		},
		gain:
			costed.length && cost > 0
				? { amount: costedValue - cost, ratio: (costedValue - cost) / cost, coverage: total ? costedValue / total : 0 }
				: undefined,
		activity: active.length
			? {
					dividends: sum(dividends, (d) => d.value),
					withheld: 0 - sum(flows.filter((f) => f.type === 'withholding'), (f) => f.value),
					commissions: sum(trades, (t) => toEur(t.commission, t.currency)),
					realized: sum(trades, (t) => toEur(t.realized, t.currency)),
					months: monthly(dividends),
					payers: [...payers.values()].sort((a, b) => b.gross - a.gross)
				}
			: undefined,
		accounts,
		changes,
		gaps: [...new Set(gaps)],
		missingRates: [...missing].filter(Boolean).sort()
	};
}
