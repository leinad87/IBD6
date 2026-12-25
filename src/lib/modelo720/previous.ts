import type { AssetKind, Origin, Position } from '#lib/core/types.ts';
import { isValidIsin, normalizeNif } from '#lib/core/identifiers.ts';
import { toCents } from '#lib/core/numbers.ts';
import type { Declarant, DeclaredAsset } from './declaration.ts';
import { DECLARANT_LAYOUT, DETAIL_LAYOUT, RECORD_LENGTH } from './layout.ts';
import { decodeRecord, normalizeText } from './record.ts';
import { DECLARATION_THRESHOLD, totalEur, type Issue } from './validate.ts';

/**
 * Subida del valor conjunto, respecto a la última declaración, que obliga a repetirla.
 * RD 1065/2007, art. 42 ter.5: https://www.boe.es/buscar/act.php?id=BOE-A-2007-15984
 */
export const INCREASE_THRESHOLD = 20_000;

/**
 * Valor de una declaración anterior. Se propone como extinguido (`origin: 'C'`) si no aparece
 * en ningún extracto; `value` queda en NaN porque hay que poner el del día de la extinción.
 */
export interface PreviousHolding extends Position {
	custodyCountry: string;
	/** Lo que se declaró entonces, en euros. */
	declaredValue: number;
}

export interface PreviousDeclaration {
	year: number;
	nif: string;
	name: string;
	phone: string;
	/** Suma de valores y fondos que seguían en cartera. Es la referencia para los 20.000 €. */
	total: number;
	holdings: PreviousHolding[];
	notices: string[];
}

export const is720File = (text: string) => /^\uFEFF?1720\d{4}/.test(text);

function splitRecords(text: string): string[] {
	const content = text.replace(/^\uFEFF/, '');
	// Hay programas que escriben los registros seguidos, sin saltos de línea.
	const lines = /[\r\n]/.test(content.trimEnd())
		? content.split(/\r\n|\n|\r/)
		: (content.match(new RegExp(`.{1,${RECORD_LENGTH}}`, 'g')) ?? []);

	return lines
		.filter((line) => line.trim())
		.map((line, i) => {
			const record = line.trimEnd().padEnd(RECORD_LENGTH);
			if (record.length !== RECORD_LENGTH) {
				throw new Error(`El registro ${i + 1} mide ${record.length} posiciones en vez de ${RECORD_LENGTH}: el fichero está dañado.`);
			}
			return record;
		});
}

function readAmount(text: string, sign = ''): number {
	if (!/^\d+$/.test(text)) throw new Error('El fichero está dañado: hay importes que no son números.');
	return (Number(text) / 100) * (sign === 'N' ? -1 : 1);
}

const readDate = (text: string) =>
	/^[12]\d{7}$/.test(text) ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}` : undefined;

function readKind(key: string, subkey: string): AssetKind | undefined {
	if (key === 'I') return 'fund';
	if (key === 'V' && subkey === '1') return 'stock';
	if (key === 'V' && subkey === '2') return 'bond';
}

/** Lee un fichero .720 ya presentado. */
export function parsePrevious(text: string): PreviousDeclaration {
	if (!is720File(text)) throw new Error('No es un fichero del modelo 720.');
	const [first, ...details] = splitRecords(text);
	const head = decodeRecord(DECLARANT_LAYOUT, first);

	const holdings: PreviousHolding[] = [];
	let extinguished = 0;
	let unsupported = 0;

	for (const line of details) {
		const row = decodeRecord(DETAIL_LAYOUT, line);
		if (row.tipoRegistro !== '2') throw new Error('El fichero está dañado: hay registros de un tipo desconocido.');
		const kind = readKind(row.claveBien, row.subclaveBien);
		if (!kind) {
			unsupported++;
			continue;
		}
		if (row.origen === 'C') {
			extinguished++;
			continue;
		}
		const isin = row.claveIdentificacion === '1' && isValidIsin(row.identificacionValores) ? row.identificacionValores : '';
		holdings.push({
			isin,
			description: row.entidad.trim(),
			kind,
			quantity: readAmount(row.numeroValores),
			value: NaN,
			declaredValue: readAmount(row.valoracion1, row.signoValoracion1),
			currency: 'EUR',
			acquisitionDate: readDate(row.fechaIncorporacion),
			origin: 'C',
			issuerCountry: row.domicilioPais.trim() || undefined,
			custodyCountry: row.pais.trim()
		});
	}

	if (!holdings.length) {
		throw new Error(
			extinguished
				? 'Este 720 solo contiene bienes extinguidos. Carga el último en el que declaraste tu cartera.'
				: 'Este 720 no contiene valores ni fondos.'
		);
	}

	const notices: string[] = [];
	if (extinguished) notices.push(`Se omiten ${extinguished} valores que ya declaraste como extinguidos.`);
	if (unsupported) {
		notices.push(
			`Se omiten ${unsupported} registros que esta herramienta no genera (cuentas, seguros, inmuebles o trusts). Los seguros también cuentan para los 20.000 €.`
		);
	}
	return {
		year: Number(head.ejercicio),
		nif: head.nifDeclarante.trim(),
		name: head.nombreDeclarante.trim(),
		phone: head.telefono,
		total: holdings.reduce((sum, h) => sum + toCents(h.declaredValue), 0) / 100,
		holdings,
		notices
	};
}

/** El 720 guarda los nombres normalizados y cortados a 41 posiciones. */
const nameKey = (p: Position) => normalizeText(p.description).slice(0, 41).trim();

/** Mismo valor: por ISIN si ambos lo tienen y, si no, por nombre. */
export function isSameSecurity(a: Position, b: Position): boolean {
	if (a.isin && b.isin) return a.isin === b.isin;
	return nameKey(a) !== '' && nameKey(a) === nameKey(b);
}

export const isHeld = (holding: Position, current: readonly Position[]) => current.some((p) => isSameSecurity(holding, p));

/** Origen de una posición de un extracto mientras el usuario no elija otro. */
export function suggestOrigin(position: Position, previous: PreviousDeclaration | undefined): Origin {
	if (!previous || !isHeld(position, previous.holdings)) return 'A';
	// Una compra posterior a esa declaración es un registro nuevo, aunque ya tuvieras el mismo valor.
	return (position.acquisitionDate ?? '') > `${previous.year}-12-31` ? 'A' : 'M';
}

export interface Comparison {
	/**
	 * all: hay que declararlo todo · extinguished: solo es obligatorio lo extinguido ·
	 * none: no hay obligación · incomplete: faltan importes para saberlo
	 */
	duty: 'all' | 'extinguished' | 'none' | 'incomplete';
	increase: number;
	extinguished: number;
}

export function compare(previous: PreviousDeclaration, assets: readonly DeclaredAsset[]): Comparison {
	const held = assets.filter((a) => a.origin !== 'C');
	const extinguished = assets.length - held.length;
	if (held.some((a) => a.valueEur === null || !Number.isFinite(a.valueEur))) {
		return { duty: 'incomplete', increase: NaN, extinguished };
	}
	const total = totalEur(held);
	const increase = (toCents(total) - toCents(previous.total)) / 100;
	const all = increase > INCREASE_THRESHOLD && total > DECLARATION_THRESHOLD;
	return { duty: all ? 'all' : extinguished ? 'extinguished' : 'none', increase, extinguished };
}

/** Incoherencias entre la declaración anterior y la actual. */
export function validatePrevious(previous: PreviousDeclaration, declarant: Declarant, assets: readonly DeclaredAsset[]): Issue[] {
	const issues: Issue[] = [];
	if (previous.year >= declarant.year) {
		issues.push({ level: 'error', message: `El 720 anterior es de ${previous.year}: debe ser de un ejercicio anterior al que declaras.` });
	}
	if (declarant.nif && normalizeNif(declarant.nif) !== normalizeNif(previous.nif)) {
		issues.push({ level: 'warning', message: 'El 720 anterior es de otro NIF.' });
	}

	const quantity = (list: readonly Position[]) => list.reduce((sum, p) => sum + p.quantity, 0);
	const declared = assets.filter((a) => a.origin === 'M');
	declared.forEach((asset, i) => {
		const lots = declared.filter((other) => isSameSecurity(asset, other));
		if (declared.findIndex((other) => isSameSecurity(asset, other)) !== i) return;
		const before = previous.holdings.filter((h) => isSameSecurity(asset, h));
		// El 720 redondea los títulos a dos decimales en cada registro.
		if (before.length && quantity(lots) > quantity(before) + 0.01 * (before.length + 1)) {
			issues.push({
				level: 'warning',
				message: 'Tienes más títulos que en el 720 anterior. Si los compraste después, separa esa compra y ponle su fecha.',
				assetId: asset.id,
				assetName: asset.description || asset.isin
			});
		}
	});
	return issues;
}
