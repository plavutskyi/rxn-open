---
{
  "slug": "agents-trade-inside-a-budget",
  "locale": "es",
  "of": "8c6911cd05f6e3a6",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:51Z"
  },
  "title": "Un agente de IA en RXN opera dentro de un presupuesto que tú firmas",
  "description": "Tu agente lee los mercados de RXN y opera desde tu cuenta con un límite de pérdida, un tope de tamaño y un plazo que tú fijas.",
  "lead": {
    "value": "30",
    "label": "días como máximo; luego vuelves a firmar"
  },
  "imageAlt": null,
  "corrections": []
}
---
Un agente de IA puede leer cada mercado que muestra RXN y operar desde tu cuenta de Hyperliquid. Lo hace dentro de límites que tú firmas: cuánto puede perder, cuánto puede tener en posiciones, en qué mercados y durante cuánto tiempo. Su clave opera y nunca puede retirar.

```figures
12 | herramientas para leer mercados, cualquier cuenta y el calendario
20 | veces el límite de pérdida: lo máximo que puede tener en posiciones
30 | días como máximo; luego vuelves a firmar
```

## Los límites que firmas

- **Límite de pérdida.** Lo máximo que puede perder desde que firmas: comisiones, financiación y lo que cada posición perdería en su stop. Una ganancia después de una pérdida no repone nada.
- **Tamaño.** Lo que tiene en posiciones se mantiene dentro de 20 veces el límite de pérdida, por ajustados que sean sus stops. Un límite de pérdida de $50 permite $1,000 en posiciones.
- **Apalancamiento y mercados.** El apalancamiento máximo y los mercados en los que puede operar, nunca por encima del máximo propio de cada mercado.
- **Tiempo.** Hasta 30 días. Luego vuelves a firmar.

## Cómo se conecta

El servidor de RXN corre en tu propia computadora, junto a tu agente, y habla MCP. Claude Code, Claude Desktop o tu propio bot pueden llamarlo, por stdio o HTTP, y cada respuesta es JSON. Después le preguntas con tus propias palabras, por ejemplo: “¿Qué mercados pagan más financiación a los shorts?”

Para que opere, apruebas una clave para el agente en la página de API de Hyperliquid. Es la clave propia del agente, no la clave de RXN de tu navegador, y Hyperliquid le permite operar pero nunca retirar.

```details En qué punto está hoy
Los límites de arriba son los que el servidor de RXN le impone a un agente, tal como los lista rxn.gg/docs a partir del código.

Un agente puede perder dinero dentro de sus límites, como cualquier trader. Los futuros perpetuos conllevan riesgo de pérdida.
```
