---
{
  "slug": "how-to-trade-from-the-keyboard-on-the-scalp-desk",
  "locale": "es",
  "of": "a3648d78fd79f8ef",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:14:48Z"
  },
  "title": "Cómo operar desde el teclado en el escritorio Scalping de RXN",
  "description": "Abre la vista Scalping, fija el monto que envía una tecla, activa el trading con un clic y las teclas, y cambia cualquiera. Cinco pasos en pantallas reales.",
  "lead": null,
  "imageAlt": "El escritorio Scalping de RXN en ángulo sobre el cielo nocturno: el libro de scalper, la cinta y el gráfico junto al ticket.",
  "corrections": []
}
---
En esta lección preparas el escritorio Scalping y operas desde el teclado: una tecla actúa sobre el mercado en pantalla y envía al instante.

La velocidad encarece un error. Las teclas están desactivadas hasta que las actives, y no envían nada sin el trading con un clic.

```step keys-view
Abre el menú «Diseño» arriba a la derecha y elige «Scalping». | El menú «Diseño» con la vista «Scalping», marcado con (1).
```

El libro de scalper ocupa el lugar del libro de órdenes: las operaciones en cada precio, hasta dónde se ve el libro y, debajo, la cinta de operaciones grandes.

```step keys-amount
Pulsa «Avanzado» en el ticket y escribe el monto que enviará una tecla. | El ticket «Avanzado» con el monto en USDC, marcado con (2).
```

```step keys-oneclick
Marca «Trading con un clic» debajo del ticket. | «Trading con un clic» debajo del botón del ticket, marcado con (3).
```

```step keys-on
Pulsa la tecla del signo de interrogación y marca «Teclas activadas». | La lista de teclas con «Teclas activadas», marcada con (4).
```

```step keys-change
Haz clic en una tecla de la lista y luego pulsa la tecla que quieres en su lugar. | Una tecla de la lista esperando su nueva tecla, marcada con (5).
```

Supr borra una tecla. Bajo «En el escritorio Scalping», la lista muestra las teclas propias del escritorio.

```details Qué hace cada tecla, y los frenos
- **B y S** inician un chase de compra o de venta con el monto del ticket, y **C** lo detiene. Un chase desde una tecla toma el monto en USDC o en monedas, nunca en «Riesgo».
- **F, R, E y H** cierran todo en el mercado, invierten la posición, llevan el stop al breakeven y cierran la mitad de la posición en pantalla. **X** cancela las órdenes del mercado.
- **En el escritorio Scalping**, Shift B y Shift S envían una orden de mercado, que se rechaza si el libro tiene más de 1 segundo de antigüedad. Shift C cierra la posición y Shift X cancela todas las órdenes.
- **El trading con un clic** envía al instante desde el gráfico, el libro o una tecla, sin una segunda pulsación. Vuelve a desactivarse cuando recargas la página.
- **Scalp Guard** te frena cuando importa: como máximo 30 órdenes por minuto, una pausa de 5 minutos tras 3 pérdidas seguidas y ninguna orden con un spread superior al 0.1%.
- **Tus teclas** y «Teclas activadas» se guardan en este dispositivo. Una tecla nunca actúa mientras escribes en un campo o mientras hay una ventana abierta.
```

```wrong Qué puede salir mal
Una tecla muestra una línea en vez de operar | El trading con un clic está desactivado: marca «Trading con un clic» debajo del ticket. Una tecla nunca envía sin él.
Un chase desde una tecla pide el monto en USDC o en monedas | El ticket se mide por «Riesgo»: pulsa «Margen» o «Tamaño» y escribe el monto.
Una tecla dice que no hay posición | R, E y H actúan sobre la posición del mercado en pantalla: abre primero el mercado en el que tienes posición.
```

## De dónde salen las cifras

[Docs de RXN: atajos de teclado y scalping](https://rxn.gg/docs/tools#scalp) y [Docs de RXN: confirmaciones e interruptores](https://rxn.gg/docs/trading#confirm). Esta lección explica cómo funciona RXN; no es un consejo para operar.
