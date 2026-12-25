# IBD6 · Generador del modelo 720

[![Netlify Status](https://api.netlify.com/api/v1/badges/cecc4a0c-3dcb-4fa3-abdd-77dc6a965016/deploy-status)](https://app.netlify.com/sites/ibd6/deploys)

Genera el fichero del modelo 720 (bienes en el extranjero) a partir de los extractos de tus brokers: https://ibd6.netlify.app/

Funciona entero en el navegador. Los extractos no se envían a ningún servidor.

> Este software puede tener errores. Revisa el fichero antes de presentarlo y úsalo bajo tu responsabilidad.

## Extractos admitidos

- **Interactive Brokers**: extracto de actividad en CSV, en español o inglés.
- **Interactive Brokers Flex Query**: posiciones abiertas en CSV. Con nivel «Lot» incluye las fechas de compra.
- **DEGIRO**: cartera en CSV.
- **Plantilla CSV**: para cualquier otro broker.

Si cargas además el `.720` del año anterior, marca lo ya declarado, encuentra lo extinguido y comprueba si has subido más de 20.000 €.

La pestaña **Análisis** muestra la distribución de la cartera, las plusvalías latentes, los dividendos y las comisiones, según lo que traiga cada extracto. Los datos se conservan al cambiar de pestaña y se pierden al recargar la página.

Solo se generan valores y fondos (claves V e I). El efectivo, los seguros y los inmuebles quedan fuera.

## Desarrollo

Necesita Node 22.17 o posterior. Usa SvelteKit con adaptador estático, TypeScript, Tailwind y Vitest.

```bash
npm install
npm run dev
npm test
npm run check
npm run build
```

## Cómo está organizado

```
extracto CSV → brokers/ → BrokerStatement → modelo720/ → fichero .720
                         (formato intermedio)
```

| Carpeta | Contenido |
| --- | --- |
| `src/lib/core` | Formato intermedio (`types.ts`), números, ISIN y NIF |
| `src/lib/brokers` | Un lector por formato. No saben nada del 720 |
| `src/lib/modelo720` | Diseño de registro, validación y generación. No sabe nada de brokers |
| `src/lib/analysis` | Indicadores de la cartera. No sabe nada de la interfaz |
| `src/lib/state` | Lo cargado por el usuario, compartido entre páginas |
| `src/lib/components`, `src/routes` | Interfaz |
| `tests` | Tests y extractos de ejemplo inventados |

- [Cómo se construye el fichero](docs/formato-720.md)
- [Cómo añadir un broker](docs/anadir-un-broker.md)
