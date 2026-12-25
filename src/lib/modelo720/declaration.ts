import type { BrokerStatement, Position } from '#lib/core/types.ts';
import { countryFromIsin } from '#lib/core/identifiers.ts';
import { isHeld, suggestOrigin, type PreviousDeclaration } from './previous.ts';

/** Unidades de divisa por euro. null mientras el usuario no lo rellena. */
export type Rates = Record<string, number | null | undefined>;

export type SubmissionType = 'normal' | 'complementaria' | 'sustitutiva';

/** Datos que pone el declarante y que no están en ningún extracto. */
export interface Declarant {
	year: number;
	nif: string;
	/** Personas físicas: apellidos y después nombre. */
	name: string;
	phone: string;
	submission: SubmissionType;
	/** 13 dígitos; obligatorio en complementarias y sustitutivas. */
	previousId: string;
	/** Clave 1-8 (1 = titular). */
	condition: number;
	/** Solo con condition = 8. */
	conditionDetail: string;
	/** 0-100 */
	participation: number;
}

/** Posición lista para declarar: con países resueltos y valor en euros. */
export interface DeclaredAsset extends Position {
	id: string;
	custodyCountry: string;
	/** null si falta el tipo de cambio de su divisa. */
	valueEur: number | null;
}

export interface Declaration {
	declarant: Declarant;
	assets: DeclaredAsset[];
}

/** Extracto cargado, con un id estable y el país de depósito que confirma el usuario. */
export interface Source {
	id: string;
	statement: BrokerStatement;
	custodyCountry: string;
}

export function convertToEur(value: number, currency: string, unitsPerEur: Rates): number | null {
	const rate = currency === 'EUR' ? 1 : unitsPerEur[currency];
	return rate && rate > 0 && isFinite(rate) ? value / rate : null;
}

/** Prefijo de los `id` de valores que vienen del 720 anterior y no de un extracto. */
export const PREVIOUS_ID = 'previous';

/**
 * Une los extractos cargados y los datos del declarante en una declaración. Con el 720
 * anterior, deduce el origen de cada valor y añade como extinguidos los que ya no están.
 */
export function assemble(
	declarant: Declarant,
	sources: readonly Source[],
	unitsPerEur: Rates,
	previous?: PreviousDeclaration
): Declaration {
	const current = sources.flatMap((s) => s.statement.positions);
	return {
		declarant,
		assets: [
			...sources.flatMap(({ id, statement, custodyCountry }) =>
				statement.positions.map((position, index) => ({
					...position,
					id: `${id}:${index}`,
					custodyCountry,
					origin: position.origin ?? suggestOrigin(position, previous),
					issuerCountry: position.issuerCountry || countryFromIsin(position.isin),
					valueEur: convertToEur(position.value, position.currency, unitsPerEur)
				}))
			),
			...(previous?.holdings ?? []).flatMap((holding, index) =>
				isHeld(holding, current) ? [] : [{ ...holding, id: `${PREVIOUS_ID}:${index}`, valueEur: convertToEur(holding.value, holding.currency, unitsPerEur) }]
			)
		]
	};
}

/**
 * Separa parte de una posición comprada en otra fecha: el 720 pide un registro por
 * fecha de adquisición. El valor se reparte en proporción a los títulos.
 */
export function splitPosition(position: Position, quantity: number): [Position, Position] {
	if (!(quantity > 0 && quantity < position.quantity)) {
		throw new Error('Los títulos a separar deben ser más de 0 y menos que el total.');
	}
	const cents = (n: number) => Math.round(n * 100) / 100;
	const value = cents((position.value * quantity) / position.quantity);
	const cost = position.cost === undefined ? undefined : cents((position.cost * quantity) / position.quantity);
	return [
		{ ...position, quantity: Number((position.quantity - quantity).toFixed(8)), value: cents(position.value - value), cost: cost === undefined ? undefined : cents(position.cost! - cost) },
		{ ...position, quantity, value, cost, acquisitionDate: undefined }
	];
}
