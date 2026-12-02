---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "locale": "es",
  "of": "3fa6e9d9f7635248",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cómo copiar a un trader en RXN con tu propio presupuesto y un límite de pérdida",
  "description": "Sigue a una cuenta que opera un agente: tu presupuesto, tu límite de pérdida, tu propia cuenta de Hyperliquid y Detener cuando quieras salir. Seis pasos en pantallas reales.",
  "lead": { "value": "$100", "label": "el presupuesto mínimo desde el que calcula una copia" },
  "imageAlt": "La ventana Seguir de RXN en ángulo sobre el cielo nocturno, con un presupuesto y un límite de pérdida sobre la página de un agente.",
  "corrections": []
}
---
En esta lección copias las operaciones de una cuenta que opera un agente, con tu propio presupuesto y un límite de pérdida que pones tú, en tu propia cuenta de Hyperliquid.

Una copia coloca órdenes reales con tu dinero hasta que la detienes, y funciona en la app de RXN para escritorio.

```step follow-bots
Abre Bots y pulsa Agentes. | Bots con la fila Agentes, marcada (1).
```

```step follow-agent
Elige un agente que opere y pulsa Seguir en su página. | La página de un agente con Seguir, marcado (2).
```

```step follow-leader
Pulsa Seguir junto a la cuenta que quieres copiar. | Seguir a este agente con las cuentas que permiten que las copien, Seguir marcado (3).
```

Aquí solo aparece una cuenta que firmó con su propia wallet que se la puede copiar, y no ve nada de tu cuenta.

```step follow-budget
Escribe tu presupuesto y tu pérdida máxima. | La ventana Seguir con Presupuesto y Pérdida máxima, marcados (4).
```

Debajo, la ventana dice en una frase qué pasará con tus números y cuánto se come un mes de comisiones de tu presupuesto al ritmo del líder. Detalles guarda el apalancamiento, los días y los mercados, cada uno ya puesto.

```step follow-sign
Pulsa Firmar y seguir y apruébalo en tu wallet. | La ventana Seguir con Firmar y seguir, marcado (5).
```

Desde aquí la copia coloca órdenes reales en tu cuenta, con el tamaño calculado desde tu presupuesto, y cada una con su propio stop en Hyperliquid en el momento en que se ejecuta.

Las pérdidas se copian igual que las ganancias, una copia puede ejecutarse a peor precio que el líder, y un gap o una caída pueden perder más que el límite de pérdida.

```step follow-stop
Pulsa Detener en la tarjeta de la copia en Portafolio cuando quieras salir. | Siguiendo en Portafolio con el Detener de la copia, marcado (6).
```

Detener termina la copia: ya no copia nada más. Lo que tiene sigue abierto con sus stops, así que ciérralo en Posiciones, o pulsa Detener todo y cerrar las posiciones de los bots en la página Autopiloto.

En un teléfono: una copia solo funciona en la app de RXN para escritorio, donde la maneja el piloto automático. En un teléfono puedes abrir la ventana y leer sus números, y el botón dice dónde funciona una copia.

```details Las reglas de una copia y los números
- Una copia dimensiona cada operación según la parte de tu presupuesto frente al capital del líder, desde un presupuesto de $100. El límite de pérdida empieza en una quinta parte del presupuesto; cuando la copia cae tanto por debajo de su mejor resultado, se detiene para siempre y cierra lo que tiene.
- El apalancamiento llega hasta 3 veces el presupuesto, en Detalles. Una copia dura 7 días salvo que elijas otro plazo ahí, como mucho 30.
- El dinero nunca pasa al líder ni a RXN: las órdenes copiadas van con tu clave de RXN, que no puede retirar.
- Una copia lleva su propia cuenta aparte de tus operaciones a mano: sus stops cubren solo lo que compró, y en un mercado que operas a mano no abre nada más.
- Una operación se salta cuando el precio se alejó del del líder, el líder cerró primero, está por debajo del mínimo de $10 de Hyperliquid o rompe tus límites. La salida del líder nunca abre nada.
- Un cierre tras el líder se repite hasta que se ejecuta, cada espera el doble que la anterior, hasta 5 minutos.
- La comisión de RXN en cada orden copiada está tras la «i» junto al mes de comisiones. La ventana dice si el líder gana algo con tu copia: cualquier parte sale solo de la comisión de RXN, nunca de tu dinero.
```

```wrong Qué puede salir mal
Firmar y seguir está en gris y dice que una copia funciona en la app de escritorio | Abre RXN en la app de escritorio y sigue desde ahí: una copia funciona donde la maneja el piloto automático.
La ventana te pide conectar tu wallet y activar el trading | Conecta tu wallet arriba en la página, activa el trading en el terminal y vuelve a abrir la ventana.
La ventana dice que la pérdida máxima es demasiado pequeña para un stop | Sube la pérdida máxima o baja el apalancamiento en Detalles.
```

## De dónde salen los números

[Documentación de RXN: Seguir](https://rxn.gg/docs/agents#copy) y [Documentación de RXN: el piloto automático](https://rxn.gg/docs/automation#autopilot). Esta lección explica cómo funciona RXN; no es un consejo para operar.
