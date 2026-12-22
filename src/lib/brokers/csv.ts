import Papa from 'papaparse';

export type Row = Record<string, string>;

/** Lee un CSV como matriz de celdas sin espacios sobrantes. */
export function readRows(text: string, delimiter = ''): string[][] {
	const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { delimiter, skipEmptyLines: 'greedy' });
	return data.map((row) => row.map((cell) => cell.trim()));
}

export function toRecord(header: string[], cells: string[]): Row {
	return Object.fromEntries(header.map((name, i) => [name, cells[i] ?? '']));
}

/** Primer valor entre varios nombres de columna posibles (idiomas, versiones). */
export function pick(row: Row, names: readonly string[]): string {
	const name = names.find((n) => row[n] !== undefined);
	return name === undefined ? '' : row[name];
}

/** Primera línea con contenido. */
export function firstLine(text: string): string {
	return text.replace(/^\uFEFF/, '').trimStart().split(/\r?\n/, 1)[0];
}

/** Resume los elementos omitidos en un solo aviso, sin repetir nombres. */
export function skippedNotice(reason: string, names: string[]): string[] {
	const unique = [...new Set(names)];
	return unique.length ? [`${reason}: ${unique.join(', ')}.`] : [];
}

/** Clasifica por nombre cuando el broker no dice qué tipo de activo es. */
export function guessKind(description: string): 'stock' | 'fund' | 'bond' {
	if (/\b(ETC|ETN)\b/i.test(description)) return 'bond';
	if (/\b(ETF|UCITS|SICAV|FUND|FONDS|FONDO|FI)\b/i.test(description)) return 'fund';
	return 'stock';
}
