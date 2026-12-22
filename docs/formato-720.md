# Cómo se construye el fichero 720

Fuente: anexo de la [Orden HAP/72/2013](https://www.boe.es/buscar/act.php?id=BOE-A-2013-954) y [PDF de la AEAT](https://sede.agenciatributaria.gob.es/static_files/Sede/Disenyo_registro/DR_Resto_Mod/archivos/modelo_720.pdf). Todas las posiciones están en [`layout.ts`](../src/lib/modelo720/layout.ts).

## Estructura

Texto de longitud fija con 500 posiciones por registro:

- Un registro de **tipo 1**: declarante, número de registros y totales.
- Un registro de **tipo 2** por cada valor **y fecha de adquisición**.

## Reglas generales

- Codificación ISO-8859-1. En UTF-8 la Ñ ocupa dos bytes y desplaza el resto del registro.
- Texto en mayúsculas, sin tildes ni caracteres especiales, a la izquierda y con blancos.
- Números a la derecha con ceros, sin coma: 2.000,25 € es `00000000200025`.
- El signo va en un campo aparte: blanco si es positivo y `N` si es negativo.
- La orden no concreta el separador de registros. Se usa CRLF (`EOL` en `build.ts`).

## De dónde sale cada campo del tipo 2

| Posiciones | Campo | Valor |
| --- | --- | --- |
| 9-26 | NIF declarante y declarado | Formulario |
| 76 | Condición | Formulario (1 = titular) |
| 102-103 | Clave y subclave | Acción `V1`, bono o ETC `V2`, fondo o ETF `I0` |
| 129-130 | País | Fondos: país de la institución. Resto: país de depósito |
| 131-143 | Identificación | `1` + ISIN, o `2` + `Z` + país del emisor si no tiene |
| 190-230 | Entidad | Nombre del valor |
| 413-414 | País del domicilio | País del emisor, según el ISIN |
| 415-422 | Fecha de adquisición | AAAAMMDD, o ceros si no se conoce (se avisa) |
| 423 | Origen | `A` nuevo, `M` ya declarado, `C` extinguido |
| 424-431 | Fecha de extinción | Solo con origen `C` |
| 432-446 | Valoración 1 | Valor en euros a 31 de diciembre, o el día de extinción |
| 462 | Representación | `A`, anotaciones en cuenta |
| 463-474 | Número de valores | Con dos decimales |
| 476-480 | Participación | 100 % es `10000`. Los importes no se prorratean |

La valoración 2 va a cero: solo se usa en cuentas e inmuebles. El domicilio de la entidad, salvo el país, va en blanco porque no está en los extractos.

El total del tipo 1 suma los importes ya redondeados, para que cuadre con el detalle.
