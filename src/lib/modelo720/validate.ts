import { isCountry, isValidDate, isValidIsin, isValidNif } from '#lib/core/identifiers.ts';
import { toCents } from '#lib/core/numbers.ts';
import type { Declaration, DeclaredAsset } from './declaration.ts';
import { normalizeText } from './record.ts';

export interface Issue {
	/** error: impide generar el fichero · warning: conviene revisarlo */
	level: 'error' | 'warning';
	message: string;
	assetId?: string;
	assetName?: string;
}

/** Límite conjunto de valores, fondos y seguros a partir del cual hay que declarar. */
export const DECLARATION_THRESHOLD = 50_000;

export function totalEur(assets: readonly DeclaredAsset[]): number {
	return assets.reduce((sum, a) => sum + toCents(a.valueEur ?? 0), 0) / 100;
}

export function validate({ declarant, assets }: Declaration): Issue[] {
	const issues: Issue[] = [];
	const error = (message: string) => issues.push({ level: 'error', message });

	if (!(declarant.year >= 2012 && declarant.year <= 9999)) error('El ejercicio no es válido.');
	if (!isValidNif(declarant.nif)) error('El NIF no es válido: revisa los números y la letra.');
	if (!normalizeText(declarant.name)) error('Faltan los apellidos y el nombre.');
	if (!/^\d{9}$/.test(declarant.phone)) error('El teléfono debe tener 9 cifras.');
	if (!(declarant.participation > 0 && declarant.participation <= 100)) {
		error('La participación debe estar entre 0 y 100 %.');
	}
	if (!(Number.isInteger(declarant.condition) && declarant.condition >= 1 && declarant.condition <= 8)) {
		error('La condición del declarante no es válida.');
	}
	if (declarant.condition === 8 && !normalizeText(declarant.conditionDetail)) {
		error('Indica el tipo de titularidad real.');
	}
	if (declarant.submission !== 'normal' && !/^720\d{10}$/.test(declarant.previousId)) {
		error('El número de la declaración anterior debe tener 13 cifras y empezar por 720.');
	}
	if (!assets.length) error('Añade al menos un extracto con valores.');

	for (const asset of assets) {
		const target = { assetId: asset.id, assetName: asset.description || asset.isin || 'Valor sin nombre' };
		const assetError = (message: string) => issues.push({ level: 'error', message, ...target });
		const assetWarn = (message: string) => issues.push({ level: 'warning', message, ...target });
		const origin = asset.origin ?? 'A';

		if (!normalizeText(asset.description)) assetError('Falta el nombre de la entidad.');
		if (asset.isin && !isValidIsin(asset.isin)) assetError('El ISIN no es correcto.');
		if (!isCountry(asset.issuerCountry)) {
			assetError(
				asset.isin ? 'Indica el país del emisor: no se deduce del ISIN.' : 'Falta el ISIN. Si no tiene, indica el país del emisor.'
			);
		} else if (!asset.isin) {
			assetWarn('Se declarará como valor sin ISIN.');
		}
		if (asset.kind === 'fund' && asset.issuerCountry === 'ES') {
			assetWarn('Es un fondo español; normalmente no se declara en el 720.');
		}
		if (asset.kind !== 'fund' && !isCountry(asset.custodyCountry)) assetError('Falta el país del broker.');
		if (asset.valueEur === null) assetError(`Falta el tipo de cambio de ${asset.currency || 'la divisa'}.`);
		else if (!Number.isFinite(asset.value) || !isFinite(asset.valueEur) || asset.valueEur < 0) {
			assetError(origin === 'C' ? 'Falta el valor del día de la extinción.' : 'El valor no es correcto.');
		}
		if (!(asset.quantity > 0) || !isFinite(asset.quantity)) assetError('El número de títulos no es correcto.');
		else if (toCents(asset.quantity) === 0) assetWarn('El número de títulos se redondea a 0,00.');

		if (asset.acquisitionDate) {
			if (!isValidDate(asset.acquisitionDate)) assetError('La fecha de adquisición no es válida.');
			else if (asset.acquisitionDate > `${declarant.year}-12-31`) {
				assetError('La fecha de adquisición es posterior al ejercicio.');
			}
		} else {
			assetWarn('Falta la fecha de adquisición.');
		}
		if (origin === 'C') {
			if (!asset.extinctionDate || !isValidDate(asset.extinctionDate)) assetError('Falta la fecha de extinción.');
			else if (!asset.extinctionDate.startsWith(`${declarant.year}-`)) {
				assetError('La fecha de extinción no es del ejercicio.');
			}
		}
	}
	return issues;
}
