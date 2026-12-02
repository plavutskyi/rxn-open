---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "locale": "es",
  "of": "0887b23801aa6fc8",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cómo crear un bot de trading con una frase e iniciarlo en modo demo en RXN",
  "description": "Di con palabras sencillas qué debe hacer tu bot, revisa lo que entendió RXN y su prueba con los últimos 30 días, e inícialo en papel en modo demo, sin dinero.",
  "lead": {
    "value": "30",
    "label": "días de historial con los que se prueba cada bot"
  },
  "imageAlt": "El Autopiloto de RXN en ángulo sobre el cielo nocturno: una frase, el bot que RXN entendió de ella y su prueba con el historial.",
  "corrections": []
}
---
En esta lección escribes una frase, ves el bot que RXN crea a partir de ella con su prueba sobre el historial, y lo inicias en modo demo: en papel, a precios en vivo, sin dinero.

Un modelo solo ordena tus palabras, y el motor de RXN revisa cada número.

```step sentence-open sentence-open-phone
Abre «Bots» arriba y pulsa «Di qué debe hacer tu bot». | «Bots» con «Di qué debe hacer tu bot», marcado con (1).
```

En el móvil, «Bots» es una pestaña abajo.

```step sentence-write
Escribe qué debe hacer tu bot y pulsa «Crear el bot». | El campo con una frase y «Crear el bot», marcado con (2).
```

```step sentence-card
Lee la tarjeta: lo que entendió RXN, lo que fijó la plantilla y la prueba. | La tarjeta del bot con sus números y la prueba sobre el historial, marcada con (3).
```

La prueba es una simulación, no resultados. «Cambiar» te devuelve a tu frase.

```step sentence-demo
Pulsa «Iniciar en modo demo». | La tarjeta con «Iniciar en modo demo», marcada con (4).
```

```step sentence-run sentence-run-phone
Sigue tu bot en modo demo y pulsa su botón «Detener» para pararlo. | El bot en marcha en modo demo con su botón «Detener», marcado con (5).
```

El terminal se abre en modo demo con el bot en «Algos», y «Bots» lo muestra en «Mis bots». Funciona mientras RXN está abierto.

```details Qué hace el modelo, qué revisa RXN y los límites
- **Tres bots**: un bot DCA que compra cada cierto tiempo, un bot de tendencia o un grid. Escribe en cualquier idioma del sitio, con los números en cifras.
- **El modelo solo ordena tus palabras**: elige una de las tres plantillas y copia en ella tus números. No calcula nada, no ve ninguna cuenta y no envía nada.
- **El motor de RXN revisa cada número**: el mercado es uno de los perpetuos propios de Hyperliquid que operan los bots, el apalancamiento está dentro del límite del bot, cada orden es de al menos $10 y el peor caso cabe en el límite de pérdida. Un bot que no puede crear se rechaza con palabras sencillas.
- **Lo que no dijiste** lo fija la plantilla, y la tarjeta nombra cada uno de esos valores.
- **La prueba** es una línea: el resultado tras comisiones en los últimos 30 días y la mayor caída.
- **El dinero real** solo pasa por el piloto automático: sus pasos y tu firma. Sin el piloto automático, una frase nunca lleva a dinero real.
- **Límites**: 10 frases en diez minutos y 40 al día, de hasta 280 caracteres cada una. Una frase no se guarda después de leerla.
```

```wrong Qué puede salir mal
RXN no puede crear este bot | Lee cada línea debajo: nombra el número que hay que cambiar, como el apalancamiento o una orden de menos de $10. Cambia tu frase y vuelve a pulsar «Crear el bot».
Te devuelve una pregunta | Nombra el mercado, como BTC o ETH, y lo que debe hacer el bot, y envíala de nuevo.
Demasiados intentos | Espera los minutos que indica: una persona puede enviar 10 frases en diez minutos y 40 al día.
```

## De dónde salen las cifras

[Docs de RXN: de una frase a un bot](https://rxn.gg/docs/automation#sentence) y [Docs de RXN: el piloto automático](https://rxn.gg/docs/automation#autopilot). Esta lección explica cómo funciona RXN; no es un consejo para operar.
