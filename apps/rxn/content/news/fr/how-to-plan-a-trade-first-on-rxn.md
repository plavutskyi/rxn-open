---
{
  "slug": "how-to-plan-a-trade-first-on-rxn",
  "locale": "fr",
  "of": "220ce4d91d7d6b54",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Comment planifier un trade avant de l’ouvrir sur RXN : vos règles, la tendance et un stop",
  "description": "Fixez un budget de la semaine dans Mes règles, lisez la tendance près de Long et Short, et laissez un plan de trois lignes calibrer le trade sur son stop.",
  "lead": {
    "value": "5%",
    "label": "du budget de la semaine : le risque d’un trade par défaut"
  },
  "imageAlt": "Le ticket RXN en biais dans le ciel nocturne, avec Mes règles et un plan de trois lignes à côté du carnet d’ordres.",
  "corrections": []
}
---
Dans cette leçon, vous fixez vos propres limites une fois, vous lisez ce qu’a fait le prix et vous laissez un plan de trois lignes calculer la taille de votre prochain trade d’après son stop.

Vos règles sont gardées dans ce navigateur pour votre wallet, et rien ici n’ouvre un trade de lui-même.

```step plan-rules plan-rules-phone
Appuyez sur « Fixer » sur la ligne « Mes règles », au-dessus du bouton du ticket. | Le ticket avec « Mes règles » et « Fixer », repère (1).
```

Sur téléphone, ouvrez « Moi » en bas : « Mes règles » y est une tuile.

```step plan-budget
Saisissez votre budget de la semaine et appuyez sur « Enregistrer ». | « Mes règles » avec un budget de la semaine saisi et « Enregistrer », repère (2).
```

Une règle plus stricte s’applique tout de suite, une plus souple dès lundi. Clôturer, les stops, Guard et « Panique » fonctionnent toujours.

```step plan-lights
Lisez les voyants de tendance sous « Long » et « Short ». | Les voyants de tendance du marché, repère (3).
```

```step plan-card
Appuyez sur « Ajouter » sur la ligne « Mon plan », choisissez « Pourquoi j’entre » et remplissez « Où j’ai tort » et « Où je prends ». | Le plan avec « Pourquoi j’entre », « Où j’ai tort » et « Où je prends », repère (4).
```

```step plan-use
Appuyez sur « Utiliser » pour mettre la taille, le stop et le take dans le ticket. | Le risque et la taille du plan avec « Utiliser », repère (5).
```

Sous les trois lignes, le plan indique ce que vous risquez au stop, la taille et ce qui reste du budget de cette semaine. Appuyez ensuite sur « Long » ou « Short » comme d’habitude : le stop et le take partent avec l’ordre.

```details Comment le plan calcule, et les lignes jaunes
- **Risque par trade** est le maximum qu’un trade peut perdre à son stop, frais et slippage compris. Laissé vide, il vaut 5% du budget de la semaine.
- **La taille** vient de votre risque au stop, des deux frais et de 0,1% de slippage dans chaque sens. Seul le plan de maintenant part avec l’ordre : son prix est le milieu du carnet au moment où vous appuyez, et il repart de zéro après 30 minutes sans y toucher.
- **La tendance** est haussière, baissière ou latérale sur trois unités de temps des bougies d’Hyperliquid, de l’heure au jour. C’est ce qu’a fait le prix, pas une prévision.
- **Les lignes jaunes avertissent et ne bloquent jamais** : un trade contre la tendance sur les trois unités de temps, Guard qui ferme ce marché et ce côté 2 fois en 6 heures, de l’argent ajouté après la limite de perte du jour, une position gardée pendant la nuit.
- **Seulement avec un plan** est désactivé par défaut. Activé, un trade ne s’ouvre qu’avec un plan de son marché et de son côté, et jamais plus grand que le plan.
- **Le budget de la semaine** compte les trades clôturés, les frais et le funding depuis lundi sur votre appareil. Une fois qu’il est épuisé, les nouveaux trades attendent lundi, et la clôture fonctionne toujours.
```

```wrong Ce qui peut mal tourner
Le ticket n’a ni « Mes règles » ni ligne « Mon plan » | Connectez votre wallet : vos règles et votre plan sont gardés pour un wallet. Sans lui, le ticket n’affiche que les voyants de tendance.
Le plan demande combien risquer | Fixez un budget de la semaine dans « Mes règles », ou saisissez le risque dans le champ du plan lui-même.
« Long » ou « Short » attend, avec une ligne au-dessus | Lisez la ligne : « Seulement avec un plan » veut d’abord un plan de ce côté, ou le budget de cette semaine est épuisé. La clôture fonctionne toujours.
```

## D’où viennent les chiffres

[Docs RXN : Mes règles](https://rxn.gg/docs/portfolio#my-rules) et [Docs RXN : tendance et plan](https://rxn.gg/docs/portfolio#plan). Les règles sont les vôtres ; RXN dit ce qu’a fait le prix et ce que le plan risque. Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
