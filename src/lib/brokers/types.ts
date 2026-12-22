import type { BrokerStatement } from '#lib/core/types.ts';

export interface BrokerParser {
	id: string;
	name: string;
	/** Qué fichero hay que exportar, en una frase. */
	hint: string;
	/** ¿Es este el formato? Debe mirar la cabecera, sin leer el fichero entero. */
	detect(text: string): boolean;
	/** Lanza un Error con un mensaje para el usuario si el fichero no se puede leer. */
	parse(text: string): BrokerStatement;
}
