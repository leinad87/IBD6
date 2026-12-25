/**
 * Codificación de registros de longitud fija. Aquí no hay nada propio del 720:
 * solo las reglas generales de los ficheros de la AEAT.
 */
export interface Field {
	name: string;
	/** Posiciones según el diseño de registro: empiezan en 1 y ambas están incluidas. */
	start: number;
	end: number;
	/** num: a la derecha con ceros · alpha: a la izquierda con blancos */
	type: 'num' | 'alpha';
	/** Texto libre que se puede cortar si no cabe. En el resto, no caber es un error. */
	truncate?: boolean;
}

export type RecordValues = Record<string, string | number | undefined>;

/** Mayúsculas, sin tildes (conserva Ñ y Ç) y sin caracteres especiales. */
export function normalizeText(text: string): string {
	return text
		.toUpperCase()
		.normalize('NFC')
		.replace(/[^ÑÇ]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
		.replace(/[^A-Z0-9ÑÇ .,&/-]/g, ' ')
		.replace(/ +/g, ' ')
		.trim();
}

function encodeField(field: Field, value: string | number | undefined): string {
	const width = field.end - field.start + 1;
	let text: string;

	if (field.type === 'num') {
		text = String(value ?? 0);
		if (!/^\d+$/.test(text)) throw new Error(`${field.name}: "${text}" no es un entero positivo`);
		text = text.padStart(width, '0');
	} else {
		text = normalizeText(String(value ?? ''));
		if (field.truncate) text = text.slice(0, width);
		text = text.padEnd(width, ' ');
	}
	if (text.length > width) throw new Error(`${field.name}: "${text}" no cabe en ${width} posiciones`);
	return text;
}

export function encodeRecord(layout: readonly Field[], values: RecordValues): string {
	const known = new Set(layout.map((f) => f.name));
	for (const name of Object.keys(values)) {
		if (!known.has(name)) throw new Error(`El campo ${name} no existe en el diseño de registro`);
	}
	return layout.map((field) => encodeField(field, values[field.name])).join('');
}

/** Inversa de `encodeRecord`: devuelve cada campo como texto, sin el relleno de blancos. */
export function decodeRecord(layout: readonly Field[], line: string): Record<string, string> {
	return Object.fromEntries(layout.map((f) => [f.name, line.slice(f.start - 1, f.end).trimEnd()]));
}

/** La AEAT exige ISO-8859-1: con UTF-8 una Ñ ocuparía dos bytes y desplazaría el registro. */
export function encodeLatin1(text: string): Uint8Array<ArrayBuffer> {
	return Uint8Array.from(text, (c) => {
		const code = c.charCodeAt(0);
		if (code > 255) throw new Error(`"${c}" no existe en ISO-8859-1`);
		return code;
	});
}
