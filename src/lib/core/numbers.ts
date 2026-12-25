export type DecimalSeparator = '.' | ',';

/**
 * Convierte un número de un extracto. `decimal` resuelve los casos ambiguos:
 * "1.234" es mil doscientos treinta y cuatro con ',' y uno coma dos con '.'.
 * Devuelve NaN si no es un número.
 */
export function parseNumber(text: string | undefined, decimal: DecimalSeparator): number {
	let s = (text ?? '').replace(/[\s\u00a0"']/g, '').replace(/\u2212/g, '-');
	if (!s) return NaN;

	if (s.includes('.') && s.includes(',')) {
		// Con ambos separadores, el último es siempre el decimal.
		const thousands = s.lastIndexOf('.') > s.lastIndexOf(',') ? ',' : '.';
		s = s.split(thousands).join('');
	} else {
		const thousands = decimal === ',' ? '.' : ',';
		const grouped = new RegExp(`^[+-]?\\d{1,3}(\\${thousands}\\d{3})+$`);
		if (grouped.test(s)) s = s.split(thousands).join('');
	}
	s = s.replace(',', '.');
	return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
}

/** Redondea a centésimas y las devuelve como entero, sin errores de coma flotante. */
export function toCents(value: number): number {
	const cents = Math.round(Number((Math.abs(value) * 100).toPrecision(15)));
	return value < 0 ? -cents : cents;
}
