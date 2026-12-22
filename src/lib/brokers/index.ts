import type { BrokerStatement } from '#lib/core/types.ts';
import { degiro } from './degiro.ts';
import { generic } from './generic.ts';
import { ibActivity } from './ib-activity.ts';
import { ibFlex } from './ib-flex.ts';
import type { BrokerParser } from './types.ts';

/** Para añadir un broker: crea su lector y regístralo aquí. Ver docs/anadir-un-broker.md */
export const BROKERS: readonly BrokerParser[] = [ibActivity, ibFlex, degiro, generic];

export const brokerName = (id: string) => BROKERS.find((b) => b.id === id)?.name ?? id;

/** Reconoce el broker por el contenido y lee el extracto. */
export function parseStatement(text: string): BrokerStatement {
	const broker = BROKERS.find((b) => b.detect(text));
	if (!broker) {
		throw new Error('No se reconoce el formato. ¿Es el CSV original del broker? Si tu broker no está, usa la plantilla CSV.');
	}
	const statement = broker.parse(text);
	if (!statement.positions.length) throw new Error('El extracto no contiene valores que declarar.');
	return statement;
}

/** Los CSV guardados con Excel suelen venir en Windows-1252 en vez de UTF-8. */
export function decodeFile(bytes: ArrayBuffer): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}
