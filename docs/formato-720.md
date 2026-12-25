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

## Comparación con el 720 anterior

[`previous.ts`](../src/lib/modelo720/previous.ts) lee un `.720` con la misma tabla de posiciones y lo compara con los extractos:

- **Mismo valor:** mismo ISIN. Si a uno le falta, mismo nombre normalizado y cortado a 41 posiciones.
- **Origen:** `M` si estaba, salvo que la fecha de compra sea posterior al ejercicio de esa declaración. `A` si no estaba. `C` si estaba y ya no aparece.
- **Referencia de los 20.000 €:** suma de la valoración 1 de los registros V e I que no sean `C`.
- **Obligación:** todo si sube más de 20.000 € y el total supera 50.000 €. Si no, solo los `C`. Fuente: [RD 1065/2007, art. 42 ter](https://www.boe.es/buscar/act.php?id=BOE-A-2007-15984), apartados 4.c y 5.

El origen se deduce en `assemble` solo si la posición no trae uno, así que siempre manda lo que elija el usuario.

La orden no dice qué clave usar al comprar más títulos de un valor ya declarado. Se usa `A` porque es un registro nuevo, con otra fecha de adquisición. Tampoco trata la venta parcial: se mantiene `M` con los títulos que quedan.
