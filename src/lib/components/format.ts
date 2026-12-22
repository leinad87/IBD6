const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions);
const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 4, useGrouping: 'always' } as Intl.NumberFormatOptions);

export const formatEur = (n: number) => eur.format(n);
export const formatNumber = (n: number) => num.format(n);

export function download(name: string, content: BlobPart, type: string) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
