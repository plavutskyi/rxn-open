---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "locale": "es",
  "of": "e6dc88d2d8f7c351",
  "translated": {
    "by": "RXN",
    "at": "2026-11-17T22:28:00Z"
  },
  "title": "Cómo comprar Sí o No en un mercado de predicciones en RXN",
  "description": "Elige un evento, Sí o No, escribe un importe y compra, en los mercados de resultados propios de Hyperliquid, en tu propia cuenta. Cinco pasos en pantallas reales.",
  "lead": null,
  "imageAlt": "Una moneda sencilla girando de canto sobre pizarra oscura, junto a los eventos de predicción de RXN.",
  "corrections": []
}
---
En esta lección compras Sí (Yes) o No sobre un resultado, como un precio en una fecha o un partido, en los mercados de predicciones propios de Hyperliquid, en tu propia cuenta.

Una participación paga $1 si su lado gana y nada si pierde, así que lo que puedes perder es lo que pagaste.

```step predict-open predict-open-phone
Abre Predicciones arriba en RXN. | La parte de arriba de RXN con Predicciones, marcada (1).
```

```step predict-event
Pulsa Abrir en el evento que quieres operar. | Los eventos, con Abrir marcado en el evento principal (2).
```

La probabilidad de una tarjeta es el precio del mercado, no un pronóstico: el precio de una participación, hasta $1, se lee como la probabilidad que da el mercado.

```step predict-side predict-side-phone
Elige Yes o No en el ticket. | El ticket con Yes y No, marcados (3).
```

```step predict-amount predict-amount-phone
Escribe el importe y pulsa el botón Comprar. | El ticket con el importe, la línea y el botón Comprar, marcado (4).
```

La línea sobre el botón dice cuántas participaciones compra el importe y cuánto ganan si gana tu lado; una compra no paga comisión.

```step predict-review
Revisa las participaciones y el precio, y pulsa Comprar en la revisión. | La revisión con Comprar, marcado (5).
```

Las participaciones están en tu cuenta de Hyperliquid: encuéntralas en Portafolio → Predicciones, donde cada fila abre su evento en tu lado. Véndelas allí con Vender todo al precio del momento, o espera: Hyperliquid liquida el resultado en tu cuenta por sí mismo. Participaciones que valen menos de $10 al precio de compra no se pueden vender al instante, porque la orden mínima de Hyperliquid es $10: mantenlas hasta el resultado o véndelas con un límite al precio que indica el ticket.

En un teléfono: Predecir es una pestaña al pie de la pantalla. En un evento, Yes y No también están al pie, y el ticket se abre como una hoja con el mismo importe y el mismo botón.

```details Comisiones, liquidación y números
- Una participación ganadora paga $1 y una perdedora no paga nada. No hay apalancamiento ni liquidación.
- Una compra no paga comisión: Hyperliquid paga a RXN solo en una venta, así que RXN cobra 0.02% en una venta que puede tomar liquidez, y nada en un Límite solo maker (post-only). Una venta y una liquidación ganadora pagan la comisión spot de Hyperliquid.
- Las participaciones se pagan con tu USDC en spot. Si no alcanza, el ticket ofrece pasar USDC de perps a spot con una firma en tu wallet; el dinero sigue en tu cuenta de Hyperliquid.
- Mercado compra a los precios del libro, no peor que el precio que muestra la revisión. Límite deja tu propio precio en el libro.
- Un libro poco líquido puede moverse rápido con las noticias; RXN dice Mercado poco líquido cuando el spread es amplio.
- Una tarjeta que se liquida en Polymarket, Kalshi u otro mercado a través de AGG se opera con AGG: primero entras con tu wallet y fondeas tu cuenta de AGG. RXN cobra 0.5% en una compra con AGG, y una orden de AGG gasta como mucho $25, comisiones incluidas.
- Si los mercados de predicciones están restringidos para ti, eres responsable de cumplir tus normas locales.
```

```wrong Qué puede salir mal
El botón dice Pasar a spot en lugar de Comprar | Las participaciones se pagan con USDC en spot: púlsalo, firma una vez en tu wallet y luego compra.
El ticket dice que el importe está por debajo del mínimo de Hyperliquid | Súbelo un poco por encima de $10: las participaciones enteras deben valer al menos $10 al precio de la orden.
Un lado muestra Ilíquido en lugar de su precio | Hay pocas órdenes de ese lado: abre el Libro de órdenes bajo el evento, o usa Límite con tu propio precio.
```

## De dónde salen los números

[Documentación de RXN: predicciones](https://rxn.gg/docs/predictions) y [Documentación de RXN: comisiones de predicciones](https://rxn.gg/docs/predictions#hip4). Esta lección explica cómo funciona RXN; no es un consejo para operar.
