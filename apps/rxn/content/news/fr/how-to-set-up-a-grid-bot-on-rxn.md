---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "locale": "fr",
  "of": "7fd75f9d7170d6fd",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Comment configurer un bot grid sur RXN",
  "description": "Réglez une fourchette, les lignes et les dollars par ordre, lisez ce que le grid peut perdre avant de le lancer, puis lancez-le et arrêtez-le. Cinq étapes sur de vrais écrans.",
  "lead": null,
  "imageAlt": "Le panneau du grid de RXN en biais dans le ciel nocturne : la fourchette, les lignes, les dollars par ordre et les trois chiffres.",
  "corrections": []
}
---
Dans cette leçon, vous configurez un grid sur ordinateur : une fourchette, les lignes et les dollars par ordre. Ensuite, vous lisez ce qu’il peut perdre, vous le lancez et vous l’arrêtez.

Un grid place de vrais ordres sur votre propre compte Hyperliquid et tourne tant que RXN est ouvert. Le même panneau tourne en Démo, sur les prix en direct et sans argent : essayez-le d’abord là.

```step grid-open
Appuyez sur « Avancé » en haut du ticket, puis sur « Algo » et « Grid ». | Le ticket avec « Avancé », « Algo » et « Grid » choisis, repère (1).
```

« Long » ou « Short » au-dessus règle le sens du grid : un grid long achète sur une ligne et revend une ligne plus haut, un grid short vend sur une ligne et rachète une ligne plus bas.

```step grid-form
Réglez la fourchette, les lignes et les dollars par ordre. | « Prix bas » et « Prix haut », les fourchettes autour du prix, « Lignes » et « Par ordre », repère (2).
```

```step grid-numbers
Choisissez le levier et lisez les trois chiffres en dessous. | « Levier » et les trois chiffres : « En ordres », « Par paire » et « Hors fourchette », repère (3).
```

Si une ligne rouge apparaît en dessous, votre levier place une liquidation avant le stop du grid, et la ligne dit à quel prix. Baissez le levier jusqu’à ce qu’elle disparaisse.

```step grid-start
Appuyez sur « Lancer le grid ». | « Lancer le grid » sous les chiffres, repère (4).
```

```step grid-stop
Appuyez sur « Arrêter le grid » sur son panneau quand vous voulez y mettre fin. | Un grid en marche, avec « Arrêter le grid », repère (5).
```

« Arrêter le grid » retire les ordres du grid. Ce qu’il détient reste ouvert, avec son Guard si la position peut être liquidée : clôturez-la dans « Positions ».

Sur un téléphone, un grid en réel ne se lance pas : le ticket dit qu’il se lance sur ordinateur, et qu’en mode démo il se lance dans l’onglet « Bots ». Un grid en marche s’y affiche aussi, avec son « Arrêter le grid ».

```details Comment un grid trade, et les chiffres
- **Lignes** : de 3 à 41 entre « Prix bas » et « Prix haut », 11 au départ. L’écart « Égal en $ » ou « Égal en % » se règle dans « Détails ».
- **Par ordre** : n’importe quel montant à partir des $10 d’Hyperliquid, un ordre de cette taille sur chaque ligne.
- **Levier** : n’importe quel nombre entier jusqu’au maximum du marché lui-même, en marge isolée. Il démarre à 2.
- **En ordres** est la plus grande position que le grid peut construire. **Par paire** est ce que rapporte une paire clôturée après les deux frais. **Hors fourchette** est le maximum que le grid peut perdre si le prix traverse la fourchette : à son stop ou, si la liquidation vient avant, la marge des ordres exécutés jusque-là.
- **Frais** : chaque ligne est en post-only, et chaque exécution paie les frais maker d’Hyperliquid et 0,01% de RXN.
- **Au-delà de la fourchette** : passé le bord lointain, le grid attend 15 minutes, puis pose la même fourchette autour du prix. Au stop, il clôture d’abord la position, puis pose une nouvelle fourchette seulement avec ce qui reste de la limite de perte. Au plus 6 déplacements par jour.
- **Il s’arrête seul** à sa limite de perte ou à un plancher de marge libre, tous deux dans « Détails ». Au plus 2 grids tournent en même temps.
```

```wrong Ce qui peut mal tourner
Le bouton dit « Clôturer la position BTC » ou « Annuler les ordres BTC » | Un grid démarre sur un marché sans position ni ordres à vous. Appuyez dessus pour libérer le marché, ou choisissez un autre marché.
Le panneau dit que chaque paire paierait plus de frais que son pas ne rapporte | Les lignes sont trop serrées : mettez moins de lignes ou une fourchette plus large.
Une ligne rouge dit « Liquidé à …, avant le stop » | Votre levier place la liquidation avant le stop du grid : baissez-le jusqu’à ce que la ligne disparaisse.
```

Le résultat compte les paires clôturées, la position ouverte au prix de marque, le funding et chaque frais. Une tendance qui traverse la fourchette laisse le grid avec une position en perte, et les résultats passés ne promettent rien.

## D’où viennent les chiffres

[Docs RXN : grid](https://rxn.gg/docs/tools#grid) et [Docs RXN : le grid suit le prix](https://rxn.gg/docs/tools#grid-follow). Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
