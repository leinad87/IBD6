import type { Field } from './record.ts';

/**
 * Diseño de registro del modelo 720: Orden HAP/72/2013, anexo (texto consolidado).
 * https://www.boe.es/buscar/act.php?id=BOE-A-2013-954
 * https://sede.agenciatributaria.gob.es/static_files/Sede/Disenyo_registro/DR_Resto_Mod/archivos/modelo_720.pdf
 *
 * Si cambia el diseño, este es el único fichero de posiciones que hay que tocar.
 */
export const RECORD_LENGTH = 500;

const num = (name: string, start: number, end = start): Field => ({ name, start, end, type: 'num' });
const alpha = (name: string, start: number, end = start): Field => ({ name, start, end, type: 'alpha' });
const text = (name: string, start: number, end: number): Field => ({ ...alpha(name, start, end), truncate: true });

/** Tipo 1: declarante y resumen. Hay uno por fichero. */
export const DECLARANT_LAYOUT: readonly Field[] = [
	num('tipoRegistro', 1),
	num('modelo', 2, 4),
	num('ejercicio', 5, 8),
	alpha('nifDeclarante', 9, 17),
	text('nombreDeclarante', 18, 57),
	alpha('tipoSoporte', 58),
	num('telefono', 59, 67),
	text('personaContacto', 68, 107),
	num('numeroDeclaracion', 108, 120),
	alpha('complementaria', 121),
	alpha('sustitutiva', 122),
	num('numeroDeclaracionAnterior', 123, 135),
	num('totalRegistros', 136, 144),
	alpha('signoTotalValoracion1', 145),
	num('totalValoracion1', 146, 162),
	alpha('signoTotalValoracion2', 163),
	num('totalValoracion2', 164, 180),
	alpha('blancos', 181, 500)
];

/** Tipo 2: detalle. Uno por bien y fecha de adquisición. */
export const DETAIL_LAYOUT: readonly Field[] = [
	num('tipoRegistro', 1),
	num('modelo', 2, 4),
	num('ejercicio', 5, 8),
	alpha('nifDeclarante', 9, 17),
	alpha('nifDeclarado', 18, 26),
	alpha('nifRepresentante', 27, 35),
	text('nombreDeclarado', 36, 75),
	num('condicionDeclarante', 76),
	text('tipoTitularidad', 77, 101),
	alpha('claveBien', 102),
	num('subclaveBien', 103),
	text('tipoDerechoReal', 104, 128),
	alpha('pais', 129, 130),
	num('claveIdentificacion', 131),
	alpha('identificacionValores', 132, 143),
	alpha('claveCuenta', 144),
	alpha('bic', 145, 155),
	alpha('codigoCuenta', 156, 189),
	text('entidad', 190, 230),
	alpha('nifEntidad', 231, 250),
	text('domicilioVia', 251, 302),
	text('domicilioComplemento', 303, 342),
	text('domicilioPoblacion', 343, 372),
	text('domicilioProvincia', 373, 402),
	alpha('domicilioCodigoPostal', 403, 412),
	alpha('domicilioPais', 413, 414),
	num('fechaIncorporacion', 415, 422),
	alpha('origen', 423),
	num('fechaExtincion', 424, 431),
	alpha('signoValoracion1', 432),
	num('valoracion1', 433, 446),
	alpha('signoValoracion2', 447),
	num('valoracion2', 448, 461),
	alpha('claveRepresentacion', 462),
	num('numeroValores', 463, 474),
	alpha('tipoInmueble', 475),
	num('porcentajeParticipacion', 476, 480),
	alpha('blancos', 481, 500)
];
