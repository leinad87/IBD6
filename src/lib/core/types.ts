/**
 * FORMATO INTERMEDIO
 *
 * Todo broker se traduce a un `BrokerStatement`. A partir de aquí nada sabe de qué
 * broker vienen los datos, y los brokers no saben nada del modelo 720.
 */

/** Qué es el activo. La traducción a claves de la AEAT (V1, I0, V2) la hace `modelo720/build.ts`. */
export type AssetKind =
	/** Acciones, ADR, REIT... */
	| 'stock'
	/** Fondos y ETF (instituciones de inversión colectiva) */
	| 'fund'
	/** Bonos, letras, ETC, ETN... (cesión de capitales a terceros) */
	| 'bond';

/** Origen del bien: A = primera declaración o alta, M = ya declarado, C = extinguido. */
export type Origin = 'A' | 'M' | 'C';

export interface Position {
	/** Vacío si el extracto no lo trae. */
	isin: string;
	description: string;
	kind: AssetKind;
	quantity: number;
	/** Valor total de la posición en `currency`. */
	value: number;
	/** Código tal como lo da el broker (EUR, USD, GBX...). Debe tener cambio en `unitsPerEur`. */
	currency: string;
	/** AAAA-MM-DD */
	acquisitionDate?: string;
	/** Sin rellenar, se deduce comparando con el 720 anterior (`modelo720/previous.ts`). */
	origin?: Origin;
	/** AAAA-MM-DD, solo con origin = 'C' */
	extinctionDate?: string;
	/** País del emisor. Solo hace falta si no se deduce del ISIN (sin ISIN, o ISIN tipo XS). */
	issuerCountry?: string;
}

export interface BrokerStatement {
	/** `id` del broker que lo ha leído. */
	broker: string;
	/** Titular, si aparece en el extracto. */
	holder?: string;
	/** Fecha a la que corresponden las posiciones, AAAA-MM-DD. */
	asOf?: string;
	/** País donde están depositados los valores, si se deduce del extracto. */
	custodyCountry?: string;
	positions: Position[];
	/** Unidades de divisa por 1 EUR, igual que publica el BCE (USD: 1.17 → 1 € = 1,17 $). */
	unitsPerEur: Record<string, number>;
	/** Avisos para el usuario: líneas omitidas, supuestos hechos al leer... */
	notices: string[];
}
