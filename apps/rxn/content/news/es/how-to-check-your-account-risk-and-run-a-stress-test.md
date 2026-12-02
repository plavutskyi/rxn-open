---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "locale": "es",
  "of": "cf9fed2c06a39466",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:53:03Z"
  },
  "title": "Cómo revisar el riesgo de toda tu cuenta en RXN y hacer una prueba de estrés",
  "description": "Una tarjeta en Portafolio cuenta cada plataforma en la que operas: cuánto pueden moverse los precios antes de la primera liquidación, qué tienes por clase y una prueba de estrés.",
  "lead": null,
  "imageAlt": "La tarjeta Riesgo de RXN en ángulo sobre el cielo nocturno: la distancia hasta la primera liquidación, la prueba de estrés y la exposición por clase.",
  "corrections": []
}
---
En esta lección lees el riesgo de toda tu cuenta en una sola pantalla: cuánto pueden moverse los precios antes de que se liquide algo, qué tienes por clase y qué haría un movimiento de todos los precios, o de una clase.

Cuenta tus posiciones en Hyperliquid y en cada plataforma HIP-3, así que necesita una billetera conectada con posiciones abiertas.

```step risk-mark
Abre tu cuenta arriba en el terminal y pulsa la línea de riesgo bajo su valor. | El menú de la cuenta con la etiqueta de riesgo, su número y el acceso a Portafolio, marcado con (1).
```

```step risk-room
Lee el primer número: cuánto pueden moverse los precios antes de la primera liquidación. | La parte de arriba de la tarjeta Riesgo: la distancia hasta la primera liquidación y lo que se mueve para llegar ahí, marcada con (2).
```

```step risk-stress
Elige en la prueba de estrés qué se mueve y cuánto. | La prueba de estrés con una clase y un movimiento elegidos, y lo que cambia, marcada con (3).
```

```step risk-positions
Busca en Por posición la posición más cercana a la liquidación. | Por posición, con la posición más cercana a la liquidación marcada con (4).
```

```details Qué dice la etiqueta y cómo se calcula
- **Con margen**: ninguna liquidación dentro de un movimiento del 20%. **Atención**: una liquidación dentro del 20%. **Cerca de liquidación**: dentro del 5%.
- **El primer número** es el movimiento más pequeño que liquida algo: un mercado solo, una clase a la vez o todos los precios a la vez. La línea de debajo dice cuál.
- **La prueba de estrés** mueve todos los precios, o una clase, un 5%, 10% o 20% a la baja o al alza: el cambio, la cuenta después y lo que se liquida, a esos precios y antes de cualquier liquidación.
- **Las posiciones cruzadas** comparten el saldo de su plataforma (en una cuenta unificada, el de su token) y se liquidan juntas; una posición aislada se sostiene con su propio margen.
- **Financiación al día** es la tasa de esta hora durante 24 horas, en dólares.
- **El margen de portafolio** no tiene precio de liquidación: el número es un guion, y la línea nombra el ratio de margen del 95% a partir del cual Hyperliquid liquida la cuenta por partes.
- **Incompleto**: no cargó una plataforma o las condiciones de un mercado. Lo que no se leyó nunca cuenta como Con margen.
```

```wrong Qué puede salir mal
La etiqueta dice Incompleto | No cargó una plataforma o las condiciones de un mercado. Abre Portafolio otra vez en un minuto: nada sin leer cuenta como Con margen.
La tarjeta dice No hay posiciones abiertas en ninguna plataforma | La billetera conectada no tiene posiciones. Comprueba que sea la billetera con la que operas.
El número es un guion y la etiqueta dice Por ratio de margen | Tu cuenta está en margen de portafolio, que no tiene precio de liquidación: lee el ratio de margen en la línea de debajo.
```

La tarjeta dice hechos a los precios movidos, no qué hacer. Una liquidación puede costar todo el margen detrás de una posición, y los precios pueden moverse más allá de cualquier número de esta tarjeta.

## De dónde salen las cifras

[Docs de RXN: riesgo en toda la cuenta](https://rxn.gg/docs/portfolio#risk) y [Docs de Hyperliquid: liquidaciones](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). Esta lección explica cómo funciona RXN; no es un consejo para operar.
