const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions);
const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 4, useGrouping: 'always' } as Intl.NumberFormatOptions);

export const formatEur = (n: number) => eur.format(n);
export const formatNumber = (n: number) => num.format(n);

const wholeEur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' } as Intl.NumberFormatOptions);
const percent = new Intl.NumberFormat('es-ES', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Sin céntimos, para gráficos e indicadores. */
export const formatWholeEur = (n: number) => wholeEur.format(Math.round(n) || 0);
export const formatPercent = (n: number) => percent.format(n);
/** Con signo también en las subidas. */
export const signed = (n: number, format: (n: number) => string) => (n > 0 ? '+' : '') + format(n);

export function download(name: string, content: BlobPart, type: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
