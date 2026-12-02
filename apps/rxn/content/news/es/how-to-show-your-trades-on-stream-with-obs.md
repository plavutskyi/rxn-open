---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "locale": "es",
  "of": "2d7530033a92585c",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:53:03Z"
  },
  "title": "Cómo mostrar tus operaciones en directo en un stream con un overlay de RXN para OBS",
  "description": "Crea un enlace de tu cuenta en el terminal y añádelo a OBS: posiciones abiertas en porcentaje, la escalera y tus últimas operaciones, con tamaños y billetera ocultos.",
  "lead": null,
  "imageAlt": "El overlay de stream de RXN en ángulo sobre el cielo nocturno, con sus tarjetas sobre el terminal que transmite.",
  "corrections": []
}
---
En esta lección pones en OBS un overlay en vivo de tu cuenta: tus posiciones abiertas en porcentaje, la escalera del mercado en el que operas y tus últimas operaciones.

Los tamaños, los dólares y tu billetera quedan ocultos salvo que lo desactives. Necesitas un ordenador y una billetera conectada.

```step stream-button
Pulsa Directo, la antena junto al mercado. | La parte de arriba del terminal con Directo junto al mercado, marcada con (1).
```

```step stream-make
Deja activado Ocultar tamaños, dólares y billetera y pulsa Firmar y crear enlace. | La ventana Modo stream con Firmar y crear enlace, marcada con (2).
```

```step stream-copy
Pulsa Copiar enlace. | La ventana bajo tu enlace, que sigue oculto en pantalla, con Copiar enlace marcado con (3).
```

```step stream-obs
En OBS añade una fuente de navegador, pega el enlace y fija su tamaño. | El overlay tal como OBS lo dibuja sobre un stream, marcado con (4).
```

```step stream-off
Pulsa Desactivar enlace cuando ya no lo necesites. | La ventana con Desactivar enlace, marcada con (5).
```

```details Qué muestra el overlay, cada cuánto y qué queda oculto
- **El tamaño**: 1920 por 1080 para un stream horizontal, 1080 por 1920 para uno vertical. El fondo es transparente: sobre tu stream solo se ven las tarjetas.
- **Oculto**: con Ocultar tamaños, dólares y billetera activado, el cuadro muestra mercados, lados y porcentajes, marca tus órdenes en la escalera sin tamaños y da las horas de las operaciones al minuto. Desactivado, añade tamaños, dólares, entrada, apalancamiento, horas exactas y la billetera abreviada.
- **Lo que aún puede llevar hasta ti**: el feed público de operaciones de Hyperliquid nombra las dos billeteras de cada operación, así que unas pocas operaciones del overlay cruzadas por mercado, lado y minuto aún pueden llevar a tu billetera.
- **Quién lee qué**: el servidor de RXN lee tu cuenta en los datos públicos de Hyperliquid por su dirección, sin ninguna clave, y el overlay le pide un cuadro nuevo cada 2 segundos. La página detrás del enlace nunca recibe la dirección de tu billetera.
- **Lo que firmas**: unas palabras que dicen que esta cuenta es tuya, y nada más. Sin transacción, sin aprobación, sin gas.
- **Un enlace por cuenta**: uno nuevo desactiva el anterior. Guárdalo para ti, como una clave de transmisión: quien lo abra verá el mismo overlay.
- **El porcentaje** de una posición es su rendimiento sobre el margen antes de comisiones, como en Posiciones.
```

```wrong Qué puede salir mal
No hay Directo junto al mercado | Conecta tu billetera en un ordenador: el overlay se crea ahí, y en el móvil no hay Directo.
El overlay dice Reconectando… | El servidor de RXN espera la respuesta de Hyperliquid. El último cuadro sigue a la vista, y el overlay continúa solo.
El overlay dice En vivo · más lento | Hay muchos overlays en vivo a la vez, así que cada uno se lee menos a menudo. El cuadro sigue moviéndose a ese ritmo.
```

El overlay muestra lo que hizo tu cuenta, no un consejo para quien mira. Los perps con apalancamiento pueden hacerte perder tu margen rápido, en stream o fuera de él.

## De dónde salen las cifras

[Docs de RXN: modo stream](https://rxn.gg/docs/portfolio#stream), con cómo añadir el enlace a OBS. Esta lección explica cómo funciona RXN; no es un consejo para operar.
