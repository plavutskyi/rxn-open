---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "locale": "es",
  "of": "398a22133e4bf7d7",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:51Z"
  },
  "title": "Los mercados HIP-3 movieron unos $4.5 mil millones en un día, con el petróleo a la cabeza",
  "description": "En las 24 horas hasta las 15:35 UTC del 3 de noviembre, los 167 mercados HIP-3 de Hyperliquid movieron unos $4.5 mil millones, el 43% de su volumen en perpetuos. Lideró el crudo.",
  "lead": {
    "value": "$4.5 mil millones",
    "label": "volumen HIP-3 en 24 horas"
  },
  "imageAlt": null,
  "corrections": []
}
---
En las 24 horas hasta las 15:35 UTC del 3 de noviembre de 2026, los 167 mercados HIP-3 de Hyperliquid movieron unos $4.5 mil millones. Los perpetuos principales movieron unos $6.0 mil millones en esas mismas horas, así que HIP-3 concentró el 43% de todo el volumen en perpetuos de Hyperliquid.

```figures
$4.5 mil millones | volumen HIP-3 en 24 horas
43% | de todo el volumen en perpetuos de Hyperliquid
$4.4 mil millones | interés abierto de HIP-3
```

## El petróleo lideró el día

El mercado HIP-3 más activo fue el petróleo crudo (WTI), con unos $580 millones negociados. Le siguió el crudo Brent, con unos $470 millones, y luego el perpetuo de índice `XYZ100`, con unos $380 millones. Más abajo en la lista, la plata movió unos $190 millones.

Estos mercados son futuros perpetuos sobre acciones, índices, materias primas y divisas, desplegados por builders bajo HIP-3. Operan 24/7. Mientras están cerradas las bolsas que listan los activos subyacentes, el precio sale del libro de órdenes y puede alejarse del precio al que abre el subyacente.

## Método

- **Fuente.** La API pública de Hyperliquid: la lista de DEX de HIP-3 y, luego, los datos del día de cada mercado en `metaAndAssetCtxs`.
- **Hora.** Una sola lectura, a las 15:35 UTC del 3 de noviembre de 2026. El volumen es el de las 24 horas móviles que da la API en ese momento.
- **Volumen.** Nocional, en dólares. El interés abierto se valora al precio de marca de cada mercado.
- **Redondeo.** Dos cifras significativas.

```details Lo que las cifras no dicen
Un periodo móvil de 24 horas no es un día calendario, y una sola lectura no es una tendencia: otra hora da otras cifras.

El volumen no es interés abierto, y ninguno de los dos dice hacia dónde irán los precios.
```
