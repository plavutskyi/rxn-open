---
{
  "slug": "what-a-trade-costs-on-rxn",
  "locale": "es",
  "of": "ed4bff8af380691b",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:51Z"
  },
  "title": "Cuánto cuesta una operación en RXN, a la vista antes de hacer clic",
  "description": "La comisión de RXN se suma a la propia de Hyperliquid. El ticket recorre el libro de órdenes para tu tamaño y muestra el precio total antes de que firmes.",
  "lead": {
    "value": "2 pb",
    "label": "comisión de RXN en la mayoría de los mercados"
  },
  "imageAlt": null,
  "corrections": []
}
---
Cada orden en RXN va a Hyperliquid y se liquida allí. Paga la comisión de Hyperliquid y, además, la de RXN. Antes de que firmes, el ticket muestra el precio total de la orden para tu tamaño: a qué precio se ejecuta, qué tan lejos queda del precio medio y las dos comisiones.

```figures
2 pb | comisión de RXN en la mayoría de los mercados
0.5 pb | en mercados HIP-3 en modo de crecimiento
0.045% | comisión taker base de Hyperliquid, perpetuos principales
```

## Las dos comisiones

**La de Hyperliquid.** En sus perpetuos principales, su tabla de comisiones empieza en 0.045% para un taker y 0.015% para un maker, y baja a medida que una cuenta opera más. Los mercados HIP-3 tienen tarifas propias, fijadas con sus deployers. El ticket usa tu propia tarifa en cada mercado.

**La de RXN.** 2 pb (0.02%) en mercados cripto y estándar, y 0.5 pb (0.005%) en mercados HIP-3 en modo de crecimiento, que sus deployers fijan mercado por mercado. Una orden límite post only que colocas tú no paga comisión de RXN. Un chase o una orden escalonada paga 1 pb por cada orden post only que deja en el libro, o la tarifa propia del mercado si es menor.

## Un ejemplo con números

Una orden de mercado de $10,000 en un perpetuo cripto, a la tarifa base de Hyperliquid: su comisión es de $4.50 y la de RXN, de $2. En total, $6.50 antes del deslizamiento. El ticket suma lo que la orden perdería contra el libro al atravesarlo, así que la cifra que ves es la que pagas en ese momento.

## Cómo se calcula el precio total

“Todo incluido” recorre el libro de órdenes en vivo nivel por nivel para tu tamaño: el precio promedio de ejecución, su distancia al precio medio, la comisión de Hyperliquid según tu tarifa y la comisión de RXN. Una orden límite que queda en el libro no cuenta deslizamiento y paga la comisión maker. Si los 20 niveles que muestra Hyperliquid de cada lado no alcanzan para el tamaño, el ticket dice “poca liquidez en el libro” en lugar de adivinar.

```details Cómo se aprueba la comisión
Tu billetera aprueba una sola vez un tope para la comisión de RXN, 5 pb, y Hyperliquid nunca cobra más de lo que aprobaste. Cada orden lleva luego la tarifa de su mercado. Sin esa aprobación, las órdenes van sin comisión de RXN: nunca se rechazan por eso.

Hyperliquid cobra la comisión de builder por orden, no por ejecución. Una orden límite en el libro paga la comisión de RXN aunque se ejecute como maker; solo una orden post only que colocas tú nunca la paga.
```
