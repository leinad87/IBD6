import { readFileSync } from 'node:fs';
import type { Declarant, DeclaredAsset } from '#lib/modelo720/declaration.ts';

export const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

export const declarant = (changes: Partial<Declarant> = {}): Declarant => ({
	year: 2025,
	nif: '12345678Z',
	name: 'Muñoz Peña Lucía',
	phone: '600123456',
	submission: 'normal',
	previousId: '',
	condition: 1,
	conditionDetail: '',
	participation: 100,
	...changes
});

export const asset = (changes: Partial<DeclaredAsset> = {}): DeclaredAsset => ({
	id: 'a:0',
	isin: 'US0378331005',
	description: 'Apple Inc',
	kind: 'stock',
	quantity: 10.5,
	value: 2500,
	currency: 'USD',
	custodyCountry: 'IE',
	issuerCountry: 'US',
	valueEur: 2000.25,
	acquisitionDate: '2024-03-15',
	...changes
});
