---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "locale": "es",
  "of": "1e76654012715c89",
  "translated": {
    "by": "RXN",
    "at": "2026-11-08T11:59:00Z"
  },
  "title": "Novedades en RXN: varios mercados en Scalping, el mejor venue y una API pública",
  "description": "Cuatro mercados lado a lado, el venue más barato para tu tamaño, tres formas de ejecutar una orden, un diario plan frente a hecho y una API de lectura. Ya en rxn.gg.",
  "lead": null,
  "imageAlt": "La mesa de Scalping de RXN con cuatro mercados fijados, sobre la cara nocturna de la Tierra.",
  "corrections": []
}
---
El 7 y el 8 de noviembre de 2026 cambiaron ocho cosas en rxn.gg, y todas funcionan ya. Quien hace scalping tiene varios mercados en una sola mesa. Quien opera acciones ve en qué venue sale más barato entrar con su tamaño, y una orden de mercado tiene tres formas de ejecutarse, cada una con su precio. Quien desarrolla tiene una API pública.

Casi todo se puede probar en el Modo demo, sin billetera, en pocos minutos.

```figures
4 | mercados lado a lado en la mesa de Scalping
3 | formas de ejecutar una orden, cada una con su precio total
60 | peticiones a la API por minuto, sin clave
```

| Qué hay de nuevo | Dónde está |
| --- | --- |
| Varios mercados | Operar, la vista Scalping, Fijar en un mercado |
| Mejor venue | La pestaña Mercado del ticket, en un mercado listado por varios venues |
| Orden inteligente | La pestaña Mercado del ticket, en Cómo se ejecuta |
| El ticket sencillo | El ticket, Sencillo |
| Diario de algoritmos | Portafolio, Diario, Algoritmos |
| Medidor de comisiones | Portafolio, bajo el valor de la cuenta |
| Radar de probabilidades | Predicciones, Radar |
| API pública y webhooks | `rxn.gg/v1`, descrita en [la documentación para desarrolladores](/docs/developers) |

## Varios mercados en la mesa de Scalping

Fija un mercado en la mesa de Scalping y se queda ahí, hasta cuatro a la vez. Cada mercado fijado tiene su libro con el tick de Hyperliquid, las operaciones en cada precio y su propia cinta, así que ves BTC, ETH, SOL y HYPE lado a lado.

```shot whats-new-multi
La mesa de Scalping en el Modo demo con cuatro mercados fijados, numerada | Cuatro mercados fijados con sus libros y operaciones (1), el que está en el gráfico (2) y el gráfico con su escalera de precios (3).
```

Un mercado está En el gráfico: el gráfico, su escalera de precios, el ticket y los atajos de teclado operan en él. Haz clic en el nombre, el libro o las operaciones de otro mercado para llevarlo al gráfico. Durante un segundo después del cambio, las teclas que abren, cierran o cancelan todo esperan, para que una mano rápida no opere el mercado equivocado.

## El mejor venue para tu tamaño

La misma acción puede cotizar en varios venues de Hyperliquid. NVDA, por ejemplo, está en trade[XYZ] y en EntropyIO. En un mercado así, la pestaña Mercado del ticket añade una línea bajo el importe: dónde cuesta menos entrar a mercado con tu tamaño.

```shot whats-new-venue
El ticket de NVDA con la línea del venue y la comparación abierta, numerado | El veredicto para tu tamaño (1), el precio total de cada venue con comisiones, spread, financiación y profundidad (2) y Cambiar (3).
```

La línea dice «Aquí la entrada más barata para este tamaño» o nombra el venue más barato, por cuánto y por qué: mejor precio, libro más profundo, comisiones más bajas o modo de crecimiento. Comparar abre cada venue para los mismos dólares, con la financiación de esta hora y la profundidad a menos del 2% del precio medio.

RXN nunca mueve tu orden. Cambiar cambia el mercado, y revisas la orden como siempre. Un precio a más del 2% es otro contrato, y un venue que guarda el margen en otro token dejaría el tuyo parado, así que ninguno de los dos se llama más barato.

## Tres formas de ejecutar una orden

La pestaña Mercado ahora pregunta cómo debe ejecutarse una orden y pone precio a cada forma para tu tamaño, con el libro de ese momento: el precio de ejecución, la comisión de Hyperliquid, la de RXN y la probabilidad de que se ejecute.

```shot whats-new-smart
La pestaña Mercado con las tres formas de ejecutar, numerada | Pasiva (1), Balanceada (2) y Urgente (3), cada una con su precio total en puntos básicos y dólares.
```

- **Pasiva** deja una orden post-only en el mejor precio. Paga la comisión de maker y puede no ejecutarse nunca si el precio se aleja.
- **Balanceada** sigue el mejor precio hasta un 1% de distancia. A los 30 segundos, lo que falte va a mercado, nunca más allá de ese precio.
- **Urgente** es una orden de mercado ahora, a menos del 2% del precio medio.

Mientras no elijas, el ticket envía una orden de mercado, como siempre. Tu elección se guarda en este dispositivo.

## Un ticket sencillo para la primera operación

Un dispositivo nuevo abre ahora el ticket sencillo: un campo para el importe y dos botones. En una acción dicen Comprar y Vender; en cripto, Long y Short.

```shot whats-new-simple
El ticket sencillo de NVDA con el importe, los dos botones y las líneas de debajo, numerado | El importe (1), los dos botones (2) y cuánto puedes perder, cuánto pagas y si la bolsa está abierta (3).
```

Opera con un apalancamiento de 1 y margen aislado, así que una compra puede perder como mucho lo que pones, y una venta queda bajo Guard. Las líneas bajo los botones dicen cuánto puedes perder, cuánto pagas por abrir y si la bolsa de origen de la acción está cerrada. Avanzado abre el ticket completo con un toque, con las mismas cifras, y el ticket recuerda tu elección.

## Plan frente a hecho: el diario de algoritmos

Cada ejecución de Chase, Escalonada o TWAP tiene ahora su propia página, y en el Modo demo también cada ejecución de una grid o un bot. Guarda el plan que el ticket calculó al inicio, el tamaño, el peor precio y el precio medio, y pone a su lado lo que las órdenes ejecutaron de verdad: el precio medio, las partes maker y taker y ambas comisiones, al centavo.

```shot whats-new-journal
Un Chase en papel terminado en el Modo demo, con su plan frente a su hecho, numerado | La ejecución (1), el camino a su página en el Diario (2) y su plan frente a su hecho (3).
```

Las ejecuciones se cotejan con las que Hyperliquid marca con la etiqueta del algoritmo, y la página avisa si no coinciden. Un Chase que se detuvo porque se cerró la página aparece como interrumpido, nunca como terminado. Cada otra orden recibe un recibo con el mismo espíritu: lo que prometió el ticket frente a lo que se ejecutó.

Encuentras las ejecuciones en Portafolio, Diario, Algoritmos. En el Modo demo, Chase y TWAP funcionan con dinero de práctica y el mismo diario. Las ejecuciones se quedan en tu navegador, y cada una se puede guardar como CSV.

## Tus comisiones de un vistazo

Portafolio muestra ahora los últimos 30 días en cuatro cifras: volumen, comisiones, financiación y resultado neto. A su lado, los últimos 7 días: operaciones al día, el reparto maker y taker y cuántas veces saltó Guard.

```shot whats-new-fees
El medidor de comisiones en Portafolio con sus dos mitades numeradas | Los últimos 30 días (1) y los últimos 7 días (2).
```

Las cifras salen de tus ejecuciones y tu financiación en Hyperliquid, con cada comisión contada, la de Hyperliquid y la de RXN. Cada una se redondea hacia el lado menos favorable, y no hay puntuación ni consejo.

## El radar de probabilidades en Predicciones

El mismo evento puede cotizar en dos venues con probabilidades distintas. El tablero Radar de Predicciones busca esas parejas y muestra cuánto se separan las dos probabilidades, el dinero a menos de 2¢ del mejor precio de cada lado y lo que queda tras las comisiones de ambos venues.

```shot whats-new-radar
El tablero Radar de Predicciones en rxn.gg, numerado | Parejas de venues con probabilidades distintas (1), hoy ninguna con las mismas reglas, y los eventos de precio de Hyperliquid frente a sus perpetuos (2).
```

Solo empareja dos mercados cuando la pregunta, el resultado, la hora, la fuente y las reglas se conocen y son iguales. Hoy pocos venues dicen todo eso, así que la lista suele estar vacía, y las parejas parecidas aparecen aparte, con el motivo.

El segundo tablero pone cada evento de precio de Hyperliquid frente a la probabilidad que implican el precio y la volatilidad de su perpetuo: un modelo, no un pronóstico. El radar solo lee; nunca opera.

## Una API pública y webhooks

`rxn.gg/v1` es una API gratuita de solo lectura con las mismas lecturas y respuestas que el servidor MCP de RXN: mercados, libros, operaciones, velas, financiación, el screener, el calendario de eventos y el tamaño de posición para la pérdida que aceptas. Está descrita en OpenAPI en `rxn.gg/v1/openapi.json`, admite 60 peticiones por minuto por dirección y no necesita clave.

```shot whats-new-api
El capítulo para desarrolladores de la documentación con la API REST numerada | La API y su estado (1) y sus rutas (2).
```

Los webhooks envían tres eventos de mercado a tu servidor: `listing`, `price` y `funding-record`. Cada entrega va firmada con HMAC-SHA256 en la cabecera `RXN-Webhook-Signature`, para que compruebes que viene de RXN. Un `listing` o un `price` llega unos tres minutos después del mercado, y un `funding-record` dentro de la hora, lo que sirve para alertas y no para operar al segundo. Una dirección puede tener 5 suscripciones.

Ninguna ruta firma, envía órdenes, toma una clave o lee una cuenta. Cada ruta y límite está en [la documentación para desarrolladores](/docs/developers).

## También nuevo

- **Una escalera de precios en Scalping.** Cada precio con el tick de Hyperliquid junto al gráfico; un clic en una fila prepara una orden límite del tamaño del ticket.
- **Playbooks antes de resultados y fines de semana.** Una tarjeta en tu posición en una acción dice qué puede pasar y cuánto costaría.
- **La capitalización junto al precio** en la lista de mercados, para cripto y acciones, con una ordenación que dice hacia dónde va.

En desarrollo, en [la hoja de ruta](/roadmap): un piloto automático que funciona en tu propio ordenador, una arena para agentes y alertas que llegan a tu teléfono con RXN cerrado.

## Preguntas de los traders

### ¿Necesito una billetera para probar esto?

No. Varios mercados, el ticket sencillo y un Chase en papel funcionan en el Modo demo. Las tres formas de ejecutar y el mejor venue aparecen en el ticket de un mercado real antes de conectar nada. El radar y la API solo leen.

### ¿RXN mueve mi orden al venue más barato?

No. La línea solo compara. Cambiar cambia el mercado en el ticket, y no se envía nada hasta que revisas la orden y pulsas el botón.

### ¿La API es gratis? ¿Necesita clave?

Es gratis y no necesita clave, con 60 peticiones por minuto por dirección. Nunca opera y nunca lee una cuenta.

### ¿Dónde se guardan mis ejecuciones de algoritmos?

Solo en tu navegador. No se envía nada a un servidor, y puedes guardar cualquier ejecución como CSV.

## De dónde salen las cifras

Cada cifra viene de [la documentación de RXN](/docs) y del [mapa del producto](/docs/map) a 8 de noviembre de 2026. Las capturas se tomaron en una compilación de rxn.gg con sus interruptores, con datos grabados de Hyperliquid y una cuenta inventada; el Chase en papel corrió con los precios en vivo de Hyperliquid, y el radar es el propio rxn.gg. Los precios y los importes que aparecen son una ilustración.

Este artículo explica cómo funciona RXN; no es un consejo para operar.
