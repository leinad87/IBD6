import countries from '#lib/data/countries.json';

const COUNTRY_CODES = new Set(countries.map((c) => c.code));

export function isCountry(code: string | undefined): code is string {
	return !!code && COUNTRY_CODES.has(code);
}

/** Comprueba estructura y dígito de control (ISO 6166). */
export function isValidIsin(isin: string): boolean {
	if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
	const digits = [...isin].map((c) => parseInt(c, 36).toString()).join('');
	let sum = 0;
	[...digits].reverse().forEach((d, i) => {
		const n = Number(d) * (i % 2 ? 2 : 1);
		sum += n > 9 ? n - 9 : n;
	});
	return sum % 10 === 0;
}

/** País del emisor según el prefijo del ISIN. Los prefijos internacionales (XS, EU...) no lo dan. */
export function countryFromIsin(isin: string): string | undefined {
	const prefix = isin.slice(0, 2);
	return isValidIsin(isin) && isCountry(prefix) ? prefix : undefined;
}

export function normalizeNif(nif: string): string {
	return nif.toUpperCase().replace(/[^A-Z0-9]/g, '').padStart(9, '0');
}

const NIF_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

/** Valida DNI, NIE, NIF K/L/M y NIF de entidades. */
export function isValidNif(input: string): boolean {
	const nif = normalizeNif(input);

	if (/^[0-9XYZKLM]\d{7}[A-Z]$/.test(nif)) {
		const number = Number(nif.slice(0, 8).replace(/^[XYZ]/, (c) => String('XYZ'.indexOf(c))).replace(/^[KLM]/, ''));
		return nif[8] === NIF_LETTERS[number % 23];
	}

	if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(nif)) {
		const sum = [...nif.slice(1, 8)].reduce((acc, d, i) => {
			const n = Number(d) * (i % 2 ? 1 : 2);
			return acc + (n > 9 ? n - 9 : n);
		}, 0);
		const control = (10 - (sum % 10)) % 10;
		return nif[8] === String(control) || nif[8] === 'JABCDEFGHI'[control];
	}
	return false;
}

/** Comprueba que sea una fecha AAAA-MM-DD real. */
export function isValidDate(date: string): boolean {
	const parsed = new Date(`${date}T00:00:00Z`);
	return !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}
