import type { AssetKind } from '#lib/core/types.ts';
import { normalizeNif } from '#lib/core/identifiers.ts';
import { toCents } from '#lib/core/numbers.ts';
import type { Declarant, Declaration, DeclaredAsset } from './declaration.ts';
import { DECLARANT_LAYOUT, DETAIL_LAYOUT } from './layout.ts';
import { encodeLatin1, encodeRecord } from './record.ts';
import { validate } from './validate.ts';

/** Clave y subclave de bien (posiciones 102 y 103). */
const ASSET_KEYS: Record<AssetKind, { key: string; subkey: number }> = {
	stock: { key: 'V', subkey: 1 },
	bond: { key: 'V', subkey: 2 },
	fund: { key: 'I', subkey: 0 }
};

/** El número definitivo lo asigna la AEAT; aquí solo se exige que empiece por 720. */
const DECLARATION_ID = '7200000000000';
const EOL = '\r\n';

const sign = (cents: number) => (cents < 0 ? 'N' : '');
const compactDate = (date: string | undefined) => (date ? date.replaceAll('-', '') : 0);

function buildDetail(declarant: Declarant, asset: DeclaredAsset): string {
	const { key, subkey } = ASSET_KEYS[asset.kind];
	const nif = normalizeNif(declarant.nif);
	const cents = toCents(asset.valueEur!);
	const origin = asset.origin ?? 'A';

	return encodeRecord(DETAIL_LAYOUT, {
		tipoRegistro: 2,
		modelo: 720,
		ejercicio: declarant.year,
		nifDeclarante: nif,
		nifDeclarado: nif,
		nombreDeclarado: declarant.name,
		condicionDeclarante: declarant.condition,
		tipoTitularidad: declarant.condition === 8 ? declarant.conditionDetail : '',
		claveBien: key,
		subclaveBien: subkey,
		// Fondos: dónde está la institución. Valores: dónde están depositados.
		pais: asset.kind === 'fund' ? asset.issuerCountry : asset.custodyCountry,
		claveIdentificacion: asset.isin ? 1 : 2,
		identificacionValores: asset.isin || `Z${asset.issuerCountry}`,
		entidad: asset.description,
		domicilioPais: asset.issuerCountry,
		fechaIncorporacion: compactDate(asset.acquisitionDate),
		origen: origin,
		fechaExtincion: origin === 'C' ? compactDate(asset.extinctionDate) : 0,
		signoValoracion1: sign(cents),
		valoracion1: Math.abs(cents),
		claveRepresentacion: 'A',
		numeroValores: toCents(asset.quantity),
		porcentajeParticipacion: toCents(declarant.participation)
	});
}

function buildDeclarant({ declarant, assets }: Declaration): string {
	// Se suman los importes ya redondeados: el total debe cuadrar con los registros de detalle.
	const total = assets.reduce((sum, asset) => sum + toCents(asset.valueEur!), 0);

	return encodeRecord(DECLARANT_LAYOUT, {
		tipoRegistro: 1,
		modelo: 720,
		ejercicio: declarant.year,
		nifDeclarante: normalizeNif(declarant.nif),
		nombreDeclarante: declarant.name,
		tipoSoporte: 'T',
		telefono: declarant.phone,
		personaContacto: declarant.name,
		numeroDeclaracion: DECLARATION_ID,
		complementaria: declarant.submission === 'complementaria' ? 'C' : '',
		sustitutiva: declarant.submission === 'sustitutiva' ? 'S' : '',
		numeroDeclaracionAnterior: declarant.submission === 'normal' ? 0 : declarant.previousId,
		totalRegistros: assets.length,
		signoTotalValoracion1: sign(total),
		totalValoracion1: Math.abs(total)
	});
}

/** Genera el contenido del fichero. Lanza un error si la declaración no es válida. */
export function build720(declaration: Declaration): string {
	const errors = validate(declaration).filter((issue) => issue.level === 'error');
	if (errors.length) throw new Error(errors.map((e) => (e.assetName ? `${e.assetName}: ${e.message}` : e.message)).join('\n'));

	return [
		buildDeclarant(declaration),
		...declaration.assets.map((asset) => buildDetail(declaration.declarant, asset))
	]
		.map((record) => record + EOL)
		.join('');
}

/** Bytes listos para descargar. */
export const build720File = (declaration: Declaration) => encodeLatin1(build720(declaration));
