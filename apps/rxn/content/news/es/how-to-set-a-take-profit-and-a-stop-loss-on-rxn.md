---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "locale": "es",
  "of": "5867009a7b0ee64f",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cómo fijar un take profit y un stop loss en RXN y calcular el tamaño según el riesgo",
  "description": "Escribe cuánto aceptas perder, fija el take profit y el stop loss, y deja que el ticket calcule el tamaño. Luego fija salidas en una posición que ya tienes, completa o por partes.",
  "lead": null,
  "imageAlt": "El ticket de RXN en ángulo sobre el cielo nocturno: un tamaño según el riesgo con su take profit y su stop loss, y sus líneas en el gráfico.",
  "corrections": []
}
---
En esta lección calculas el tamaño de una operación según la pérdida que aceptas en su stop y fijas su take profit y su stop loss antes de abrirla. Después fijas salidas en una posición que ya tienes.

Con «Riesgo» dices cuánto puedes perder, y el ticket calcula el tamaño a partir de tu stop loss.

```step exit-risk
Pulsa «Avanzado» arriba del ticket, luego «Riesgo», y escribe cuánto aceptas perder. | El ticket con «Avanzado» y «Riesgo» elegidos y «Puedes perder» escrito, marcado con (1).
```

```step exit-prices
Escribe tu take profit en TP y tu stop loss en SL. | TP y SL escritos, cada uno con su distancia al precio, marcado con (2).
```

Los dos precios van con la orden, para la parte que abre.

```step exit-line
Lee el tamaño y la pérdida en el stop encima del botón, y luego púlsalo. | La línea con el tamaño y la pérdida en el SL, y el botón, marcado con (3).
```

```step exit-position
En una posición que tienes, pulsa «Agregar TP/SL» en su fila. | «Posiciones» con «Agregar TP/SL» en un long de BTC, marcado con (4).
```

```step exit-parts
Elige «Completa» o «Por partes», escribe los precios y pulsa «Fijar». | La ventana de TP/SL por partes: dos take profits de la mitad cada uno, marcado con (5).
```

En un teléfono, pulsa «Long» o «Short» al pie de la pantalla de trading: el mismo ticket se abre como una hoja, y la tarjeta de cada posición tiene su propio TP/SL.

```details Cómo «Riesgo» calcula el tamaño, y las cifras
- **Riesgo** es lo que pierdes si tu stop loss se ejecuta a su precio: el movimiento hasta el stop y las dos comisiones. El ticket lo convierte en un tamaño, y la línea encima del botón dice cuánto pierdes en el stop.
- **Margen** calcula el tamaño por los USDC que pones, comisiones incluidas; **Tamaño**, en monedas.
- **Por partes** fija hasta 5 take profits o stops en una posición, con partes que suman el 100%. En «Más» de la fila de la posición, «Al breakeven» mueve el stop a tu entrada más las dos comisiones.
- **Comisiones**: un take profit o un stop paga el 0.02% de RXN, igual que un cierre.
- **El control de costes**: cuando las comisiones de ida y vuelta, el impacto en el precio y un día de financiación se llevarían más del 10% del margen, el ticket rechaza la orden y pide menos apalancamiento.
- Detrás de tu stop está Guard, activado por defecto allí donde una posición puede liquidarse.
```

```wrong Qué puede salir mal
El ticket dice que fijes un stop loss para calcular el tamaño según el riesgo | Escribe tu stop loss en SL: «Riesgo» calcula el tamaño a partir de él.
El ticket dice que las comisiones y un día de financiación se llevarían demasiado margen | Baja el apalancamiento: los mismos costes son entonces una parte menor del margen.
El stop se ejecutó más lejos que su precio | Un stop se ejecuta al siguiente precio que haya: en un mercado rápido, opera con menos tamaño.
```

Un stop no promete su precio: un salto más allá de él puede costar más que el «Riesgo» que fijaste.

## De dónde salen las cifras

[Docs de RXN: órdenes](https://rxn.gg/docs/trading#orders) y [Docs de RXN: herramientas de posición](https://rxn.gg/docs/tools#position). Esta lección explica cómo funciona RXN; no es un consejo para operar.
