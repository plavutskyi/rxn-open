---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "locale": "es",
  "of": "7fd75f9d7170d6fd",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Cómo configurar un bot grid en RXN",
  "description": "Fija un rango, las líneas y los dólares por orden, lee cuánto puede perder el grid antes de iniciarlo, y luego inícialo y detenlo. Cinco pasos en pantallas reales.",
  "lead": null,
  "imageAlt": "El panel del grid de RXN en ángulo sobre el cielo nocturno: el rango, las líneas, los dólares por orden y las tres cifras.",
  "corrections": []
}
---
En esta lección configuras un grid en un ordenador: un rango, las líneas y los dólares por orden. Después lees cuánto puede perder, lo inicias y lo detienes.

Un grid coloca órdenes reales en tu propia cuenta de Hyperliquid y funciona mientras RXN está abierto. El mismo panel funciona en Demo con precios en vivo y sin dinero: pruébalo allí primero.

```step grid-open
Pulsa «Avanzado» arriba del ticket, luego «Algos» y «Grid». | El ticket con «Avanzado», «Algos» y «Grid» elegidos, marcado con (1).
```

«Long» o «Short» encima fija el lado del grid: un grid long compra en una línea y vende una línea más arriba; un grid short vende en una línea y recompra una línea más abajo.

```step grid-form
Fija el rango, las líneas y los dólares por orden. | «Inferior» y «Superior», los rangos alrededor del precio, «Líneas» y «Por orden», marcado con (2).
```

```step grid-numbers
Elige el apalancamiento y lee las tres cifras debajo. | «Apalancamiento» y las tres cifras: «En órdenes», «Por par» y «Fuera de rango», marcado con (3).
```

Si aparece una línea roja debajo, tu apalancamiento pone una liquidación antes del stop del grid, y la línea dice a qué precio. Baja el apalancamiento hasta que desaparezca.

```step grid-start
Pulsa «Iniciar grid». | «Iniciar grid» bajo las cifras, marcado con (4).
```

```step grid-stop
Pulsa «Detener grid» en su panel cuando quieras terminarlo. | Un grid en marcha, con «Detener grid», marcado con (5).
```

«Detener grid» retira las órdenes del grid. Lo que mantiene sigue abierto, con su Guard si puede liquidarse: ciérralo en «Posiciones».

En un teléfono, un grid en real no se inicia: el ticket dice que se inicia en el ordenador, y que en modo demo se inicia en la pestaña «Bots». Un grid en marcha también se ve allí, con su «Detener grid».

```details Cómo opera un grid, y las cifras
- **Líneas**: de 3 a 41 entre «Inferior» y «Superior», 11 al empezar. El espaciado «Igual en $» o «Igual en %» está en «Detalles».
- **Por orden**: cualquier importe desde los $10 de Hyperliquid, una orden de ese tamaño en cada línea.
- **Apalancamiento**: cualquier número entero hasta el máximo del propio mercado, aislado. Empieza en 2.
- **En órdenes** es la posición más grande que puede construir el grid. **Por par** es lo que deja un par cerrado tras las dos comisiones. **Fuera de rango** es lo máximo que puede perder si el precio atraviesa el rango: en su stop o, si la liquidación llega antes, el margen de las órdenes ejecutadas hasta entonces.
- **Comisiones**: cada línea es post only, y cada ejecución paga la comisión maker de Hyperliquid y el 0.01% de RXN.
- **Más allá del rango**: pasado el extremo lejano, el grid espera 15 minutos y luego coloca el mismo rango alrededor del precio. En el stop primero cierra la posición y luego coloca un rango nuevo solo con lo que queda del límite de pérdida. Como mucho 6 movimientos al día.
- **Se detiene solo** en su límite de pérdida o en un mínimo de margen libre, ambos en «Detalles». Como mucho funcionan 2 grids a la vez.
```

```wrong Qué puede salir mal
El botón dice «Cerrar posición en BTC» o «Cancelar órdenes en BTC» | Un grid empieza en un mercado sin posición ni órdenes tuyas. Púlsalo para dejar libre el mercado, o elige otro mercado.
El panel dice que cada par pagaría más en comisiones de lo que deja su paso | Las líneas están demasiado juntas: pon menos líneas o un rango más amplio.
Una línea roja dice «Liquidación en …, antes del stop» | Tu apalancamiento pone la liquidación antes del stop del grid: bájalo hasta que la línea desaparezca.
```

El resultado cuenta los pares cerrados, la posición abierta a precio de marca, la financiación y cada comisión. Una tendencia que atraviesa el rango deja al grid con una posición en pérdida, y los resultados pasados no prometen nada.

## De dónde salen las cifras

[Docs de RXN: grid](https://rxn.gg/docs/tools#grid) y [Docs de RXN: el grid sigue al precio](https://rxn.gg/docs/tools#grid-follow). Esta lección explica cómo funciona RXN; no es un consejo para operar.
