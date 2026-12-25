# Cómo añadir un broker

Un lector convierte el texto de un extracto en un `BrokerStatement` ([`types.ts`](../src/lib/core/types.ts)). No tiene que saber nada del modelo 720.

## 1. Crea `src/lib/brokers/mi-broker.ts`

```ts
import { parseNumber } from '#lib/core/numbers.ts';
import { firstLine, guessKind, readRows, toRecord } from './csv.ts';
import type { BrokerParser } from './types.ts';

export const miBroker: BrokerParser = {
	id: 'mi-broker',
	name: 'Mi Broker',
	hint: 'Posiciones a 31 de diciembre en CSV',

	// Mira la cabecera. Ningún otro lector debe reconocer el mismo fichero.
	detect: (text) => firstLine(text).startsWith('Ticker,ISIN,Units'),

	parse(text) {
		const [header, ...lines] = readRows(text);
		return {
			broker: miBroker.id,
			positions: lines.map((cells) => {
				const row = toRecord(header, cells);
				return {
					isin: row.ISIN,
					description: row.Name,
					kind: guessKind(row.Name),
					quantity: parseNumber(row.Units, '.'),
					value: parseNumber(row.Value, '.'),
					currency: row.Currency
				};
			}),
			unitsPerEur: {},
			notices: []
		};
	}
};
```

## 2. Regístralo

Añádelo a `BROKERS` en [`index.ts`](../src/lib/brokers/index.ts). La interfaz lo muestra sola.

## 3. Añade un test

Guarda un extracto con datos **inventados** en `tests/fixtures/` y añade un caso en `tests/brokers.test.ts`. No subas extractos reales.

## Criterios

- `value` es el total de la posición en su divisa, no el precio.
- `unitsPerEur` son unidades por euro. Si el extracto no trae el cambio, déjalo vacío y lo pedirá la interfaz.
- Si el broker da fechas de compra, crea una posición por fecha con `acquisitionDate`.
- Opcional, para la pestaña de análisis: `cost` en cada posición (coste total, en su divisa) y `activity` con dividendos, retenciones y compraventas. Si el formato no los trae, no pongas ceros: déjalos sin definir.
- Lo que dejes fuera (derivados, cortos, efectivo) dilo en `notices`. Nunca lo descartes en silencio.
- Lanza un `Error` con un mensaje claro si faltan columnas: se muestra tal cual.
