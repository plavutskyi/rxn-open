---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "locale": "es",
  "of": "b16759add6ed4430",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cómo colocar una orden límite y una orden stop en RXN",
  "description": "Entra a tu propio precio con una orden límite, atrapa un movimiento en un disparo con una stop y cancela cualquiera de ellas bajo el gráfico. Cuatro pasos en pantallas reales.",
  "lead": null,
  "imageAlt": "La terminal de RXN en ángulo sobre el cielo nocturno: una orden límite y una stop esperando en el gráfico y en la pestaña «Órdenes».",
  "corrections": []
}
---
En esta lección colocas una orden límite que espera tu precio y una orden stop que salta en un disparo. Después las encuentras bajo el gráfico y cancelas una.

Una orden a mercado se ejecuta ahora a los mejores precios del libro. Una límite espera tu precio, y una stop espera a que el precio llegue a tu disparo.

```step limit-price
Pulsa «Avanzado» arriba del ticket, luego «Límite», y escribe tu precio. | El ticket con «Avanzado» y «Límite» elegidos y el precio escrito, marcado con (1).
```

GTC debajo mantiene la orden hasta que se ejecute o la canceles. «Medio» pone el centro del libro en el campo.

```step limit-send
Escribe el importe y pulsa el botón al pie del ticket. | El importe, la línea encima del botón y el botón, marcado con (2).
```

Encima del botón, el ticket muestra el tamaño, el precio de liquidación y el coste antes de enviar.

```step limit-stop
Pulsa «Stop», escribe el disparo y elige «A mercado» o «A límite». | «Stop» elegido, el disparo escrito y cómo se ejecuta, marcado con (3).
```

Luego escribe el importe y pulsa el botón, como en una límite. Una stop de compra espera por encima del precio, y una de venta, por debajo.

```step limit-orders
Abre «Órdenes» bajo el gráfico y pulsa × para cancelar una orden. | La pestaña «Órdenes» con una stop y una límite, el × de la stop marcado con (4).
```

Cada orden que espera también aparece en el gráfico como una línea, con su propio ×.

En un teléfono, pulsa «Long» o «Short» al pie de la pantalla de trading: el mismo ticket se abre como una hoja, con «Límite» y «Stop» junto a «Mercado».

```details Qué hace cada orden, y las cifras
- **Mercado** se ejecuta ahora a los mejores precios del libro, dentro del 2% del precio medio. Lo que no se ejecuta ahí se cancela.
- **Límite** espera en tu precio. **GTC** espera hasta ejecutarse o hasta que la canceles, **IOC** ejecuta lo que puede ahora y cancela el resto, y **Post only** solo descansa en el libro y nunca toma.
- **Stop** se convierte en una orden a mercado cuando el precio de marca llega a tu disparo, o en una orden límite a tu precio con **A límite**.
- **Solo reducir** solo puede hacer una posición más pequeña, nunca abrirla ni darle la vuelta.
- **Comisiones**: RXN cobra el 0.02% en una orden que puede tomar del libro, también en una límite GTC. Una orden post only que colocas tú no le paga comisión a RXN.
- Hyperliquid no acepta órdenes de menos de $10.
```

```wrong Qué puede salir mal
El ticket dice que una orden post only a este precio se ejecutaría ahora | Aleja el precio del libro: por debajo de la mejor venta para comprar, por encima de la mejor compra para vender.
El ticket dice que el disparo está del lado equivocado del precio | Una stop de compra espera por encima del precio, y una de venta, por debajo.
Una stop se ejecutó a un precio peor que su disparo | «A mercado» se ejecuta al siguiente precio que haya, y en un mercado rápido puede estar lejos. «A límite» pone un tope al precio, pero la orden puede no ejecutarse.
```

Una stop no promete su precio, y una límite no promete ejecutarse.

## De dónde salen las cifras

[Docs de RXN: órdenes](https://rxn.gg/docs/trading#orders) y [Docs de RXN: la comisión de RXN en las operaciones](https://rxn.gg/docs/fees#rxn). Esta lección explica cómo funciona RXN; no es un consejo para operar.
