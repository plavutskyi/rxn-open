---
{
  "slug": "how-to-plan-a-trade-first-on-rxn",
  "locale": "es",
  "of": "220ce4d91d7d6b54",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Cómo planificar una operación antes de abrirla en RXN: tus reglas, la tendencia y un stop",
  "description": "Fija un presupuesto semanal en Mis reglas, lee la tendencia junto a Long y Short y deja que un plan de tres líneas mida la operación desde su stop. Cinco pasos.",
  "lead": {
    "value": "5%",
    "label": "del presupuesto semanal: riesgo por defecto de una operación"
  },
  "imageAlt": "El ticket de RXN en ángulo sobre el cielo nocturno, con Mis reglas y un plan de tres líneas junto al libro de órdenes.",
  "corrections": []
}
---
En esta lección fijas tus propios límites una vez, lees lo que hizo el precio y dejas que un plan de tres líneas calcule el tamaño de tu próxima operación desde su stop.

Tus reglas se guardan en este navegador para tu billetera, y nada aquí abre una operación por sí solo.

```step plan-rules plan-rules-phone
Pulsa «Fijar» en la línea «Mis reglas», encima del botón del ticket. | El ticket con «Mis reglas» y «Fijar», marcado con (1).
```

En el móvil, abre «Yo» abajo: ahí «Mis reglas» es un recuadro.

```step plan-budget
Escribe tu presupuesto semanal y pulsa «Guardar». | «Mis reglas» con un presupuesto semanal escrito y «Guardar», marcado con (2).
```

Una regla más estricta vale al instante, y una más flexible, desde el lunes. Cerrar, los stops, Guard y «Pánico» siempre funcionan.

```step plan-lights
Lee las luces de tendencia bajo «Long» y «Short». | Las luces de tendencia del mercado, marcadas con (3).
```

```step plan-card
Pulsa «Añadir» en la línea «Mi plan», elige «Por qué entro» y rellena «Dónde me equivoco» y «Dónde cobro». | El plan con «Por qué entro», «Dónde me equivoco» y «Dónde cobro», marcado con (4).
```

```step plan-use
Pulsa «Usar» para llevar el tamaño, el stop y el take al ticket. | El riesgo y el tamaño del plan con «Usar», marcado con (5).
```

Bajo las tres líneas, el plan dice lo que arriesgas en el stop, el tamaño y lo que queda del presupuesto de esta semana. Luego pulsa «Long» o «Short» como siempre: el stop y el take van con la orden.

```details Cómo calcula el plan, y las líneas amarillas
- **Riesgo por operación** es lo máximo que una operación puede perder en su stop, con comisiones y deslizamiento. Si lo dejas vacío, es el 5% del presupuesto semanal.
- **El tamaño** sale de tu riesgo en el stop, de ambas comisiones y de un 0.1% de deslizamiento en cada sentido. Con la orden va solo el plan de ahora: se calcula al precio medio del libro en el momento en que pulsas, y empieza de nuevo tras 30 minutos sin tocarlo.
- **La tendencia** es al alza, a la baja o lateral en tres marcos temporales de velas de Hyperliquid, de la hora al día. Es lo que hizo el precio, no un pronóstico.
- **Las líneas amarillas avisan y nunca bloquean**: una operación contra la tendencia en los tres marcos, Guard cerrando este mercado y este lado 2 veces en 6 horas, dinero añadido después del límite de pérdida del día, una posición mantenida durante la noche.
- **Solo con plan** está desactivado por defecto. Activado, una operación solo se abre con un plan de su mercado y su lado, y nunca más grande que el plan.
- **El presupuesto semanal** cuenta las operaciones cerradas, las comisiones y la financiación desde el lunes en tu dispositivo. Cuando se gasta, las operaciones nuevas esperan al lunes, y cerrar sigue funcionando.
```

```wrong Qué puede salir mal
El ticket no tiene «Mis reglas» ni la línea «Mi plan» | Conecta tu billetera: tus reglas y tu plan se guardan para una billetera. Sin ella, el ticket solo muestra las luces de tendencia.
El plan pregunta cuánto arriesgar | Fija un presupuesto semanal en «Mis reglas» o escribe el riesgo en el campo propio del plan.
«Long» o «Short» espera, con una línea encima | Lee la línea: «Solo con plan» pide primero un plan de este lado, o el presupuesto de esta semana está gastado. Cerrar siempre funciona.
```

## De dónde salen las cifras

[Docs de RXN: Mis reglas](https://rxn.gg/docs/portfolio#my-rules) y [Docs de RXN: tendencia y plan](https://rxn.gg/docs/portfolio#plan). Las reglas son tuyas; RXN dice lo que hizo el precio y lo que arriesga el plan. Esta lección explica cómo funciona RXN; no es un consejo para operar.
