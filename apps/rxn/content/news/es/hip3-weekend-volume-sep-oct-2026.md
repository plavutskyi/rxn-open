---
{
  "slug": "hip3-weekend-volume-sep-oct-2026",
  "locale": "es",
  "of": "4e35aeb9a309aff3",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:51Z"
  },
  "title": "HIP-3 movió unos $8.9 mil millones los fines de semana del 7 de septiembre al 31 de octubre",
  "description": "Sábados y domingos, los mercados HIP-3 de Hyperliquid promediaron unos $590 millones diarios, frente a unos $2.9 mil millones en un día hábil. Estimación a partir de velas diarias públicas.",
  "lead": {
    "value": "$8.9 mil millones",
    "label": "en fines de semana, 7 sep – 31 oct"
  },
  "imageAlt": null,
  "corrections": []
}
---
Del 7 de septiembre al 31 de octubre de 2026, los mercados HIP-3 de Hyperliquid movieron unos $8.9 mil millones los sábados y domingos. En 15 días de fin de semana, eso equivale a unos $590 millones por día. Un día hábil promedio de esas mismas semanas movió unos $2.9 mil millones, así que un día de fin de semana registró cerca de una quinta parte del volumen de un día hábil.

```figures
$8.9 mil millones | en fines de semana, 7 sep – 31 oct
$590 millones | un día de fin de semana promedio
$2.9 mil millones | un día hábil promedio
```

## Operar mientras las bolsas están cerradas

HIP-3 permite a los builders desplegar sus propios mercados de perpetuos en Hyperliquid, incluidos acciones, índices y materias primas. Estos mercados operan 24/7, también cuando están cerradas las bolsas que listan los activos subyacentes.

Los precios del fin de semana salen del libro de órdenes hasta la apertura. Pueden alejarse del precio al que abre el subyacente el lunes.

## Método

- **Fuente.** La API pública de Hyperliquid: las velas diarias de cada mercado HIP-3.
- **Mercados.** 166 mercados HIP-3: los que estaban listados y en operación cuando se leyeron las velas, el 2 de noviembre de 2026.
- **Días.** UTC. El sábado y el domingo van cada uno de 00:00 a 24:00 UTC.
- **Volumen.** Nocional, en dólares, estimado a partir de las velas. Es nuestra estimación, no una cifra oficial.
- **Redondeo.** Dos cifras significativas.

```details Lo que las cifras no dicen
Los días UTC no coinciden con el horario de las bolsas. Las grandes bolsas de acciones cierran el viernes por la noche (UTC) y abren el lunes por la tarde (UTC), así que aquí algunas de las horas de cierre caen en días hábiles.

La estimación cuenta los mercados HIP-3 que estaban listados y en operación cuando se leyeron las velas, sea cual sea su activo. Un mercado retirado del listado antes de esa fecha, o sin actividad ese día, no está incluido, así que los totales pueden quedar un poco por debajo de lo real.

El volumen no es interés abierto, y no dice nada sobre hacia dónde irán los precios.
```
