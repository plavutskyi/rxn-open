---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "locale": "es",
  "of": "7bbfefbf9013f923",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:14:48Z"
  },
  "title": "Cómo usar el puente y el swap de tokens en RXN, con cada comisión a la vista antes de firmar",
  "description": "Lleva un token a otra red, cámbialo por otro o envíalo directo a tu cuenta de Hyperliquid desde la página Puente. Seis pasos en pantallas reales.",
  "lead": null,
  "imageAlt": "La página Puente de RXN en ángulo sobre el cielo nocturno: lo que pagas, lo que recibes y cada comisión antes de firmar.",
  "corrections": []
}
---
En esta lección llevas un token a otra red, lo cambias por otro token o lo envías directo a tu cuenta de Hyperliquid, y lees cada comisión antes de que tu billetera firme.

Relay mueve el dinero y RXN nunca lo guarda: cada paso se firma en tu propia billetera.

```step swap-open swap-open-phone
Abre «Puente» en la barra superior de cualquier página de RXN. | La barra superior de RXN con «Puente», marcada con (1).
```

En el móvil, toca «Yo» abajo: ahí «Puente» es un recuadro.

```step swap-pay
Pulsa el token bajo «Pagas» y elige su red y su token. | La ventana «Elige un token» con la red Base y USDC elegidos, marcada con (2).
```

```step swap-get
Pulsa el token bajo «Recibes» y elige lo que debe llegar. | La ventana «Elige un token» con la red Base y ETH elegidos, marcada con (3).
```

El swap funciona en una misma red y entre dos redes. Para fondear tu cuenta de trading, elige Hyperliquid bajo «Recibes» o pulsa «Depositar en Hyperliquid» arriba del formulario.

```step swap-fees
Escribe el monto y pulsa «Detalle de comisiones» para ver cada comisión antes de firmar. | El formulario con el monto, el mínimo a recibir, el costo total y cada comisión, marcado con (4).
```

```step swap-sign
Pulsa «Swap» o «Depositar en Hyperliquid» y firma cada paso en tu billetera. | El botón bajo las líneas de precio, marcado con (5).
```

```step swap-transfers
Pulsa «Tus transferencias» para seguir cada orden hasta que llegue. | «Tus transferencias», cada orden con su estado, marcado con (6).
```

```details Lo que RXN cobra, revisa y rechaza
- **La comisión de RXN** es del 0.1% con el mismo token hacia otra red y del 0.2% cuando el token cambia. Un depósito en Hyperliquid no le paga nada a RXN. La comisión forma parte de la cotización de Relay y va en su propia línea.
- **La comisión de Relay y la comisión de red** también tienen sus líneas, junto al impacto en el precio, el costo total y el mínimo a recibir.
- **RXN lee cada paso** antes de que tu billetera lo vea, y rechaza toda la ruta si uno de ellos hace algo que RXN no puede leer.
- **Límites:** se rechaza una ruta que pierde más del 30% por impacto en el precio, o cuyo mínimo queda por debajo del 90% de lo que Relay dice que llega.
- **Redes:** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base y Arbitrum van primero, y cualquier otra red que Relay atiende está a una búsqueda. Bitcoin solo funciona como destino.
- **Un precio puede moverse** entre la cotización y la ejecución: la orden se ejecuta a no menos del mínimo mostrado, o se reembolsa.
```

```wrong Qué puede salir mal
El botón dice «Conectar billetera» | Conecta la billetera que tiene el token: una billetera EVM para Ethereum, Base, Arbitrum y Hyperliquid, y una billetera de Solana para Solana.
El formulario dice que no hay ruta, o que RXN no pudo verificarla | Prueba otro monto u otro token: RXN solo ofrece rutas que puede leer paso a paso.
Una orden aparece como «Reembolsada» en «Tus transferencias» | Relay no pudo ejecutarla al mínimo mostrado y devolvió el dinero al lugar de donde vino. Pide de nuevo un precio actualizado.
```

## De dónde salen las cifras

[Docs de RXN: puente y swap](https://rxn.gg/docs/account#bridge) y [Docs de RXN: cada comisión](https://rxn.gg/docs/fees#other). Los precios y los montos de las capturas son una ilustración. Esta lección explica cómo funciona RXN; no es un consejo para operar.
