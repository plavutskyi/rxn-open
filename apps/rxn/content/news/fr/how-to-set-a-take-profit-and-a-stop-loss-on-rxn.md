---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "locale": "fr",
  "of": "5867009a7b0ee64f",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Comment placer un take profit et un stop loss sur RXN et dimensionner le trade selon le risque",
  "description": "Saisissez ce que vous acceptez de perdre, placez le take profit et le stop loss, et laissez le ticket calculer la taille. Puis placez des sorties sur une position, en entier ou par parties.",
  "lead": null,
  "imageAlt": "Le ticket RXN en biais dans le ciel nocturne : une taille selon le risque avec son take profit et son stop loss, et leurs lignes sur le graphique.",
  "corrections": []
}
---
Dans cette leçon, vous dimensionnez un trade selon la perte que vous acceptez à son stop et vous placez son take profit et son stop loss avant l’ouverture. Ensuite, vous placez des sorties sur une position que vous détenez déjà.

Avec « Risque », vous dites ce que vous pouvez perdre, et le ticket calcule la taille à partir de votre stop loss.

```step exit-risk
Appuyez sur « Avancé » en haut du ticket, puis sur « Risque », et saisissez ce que vous acceptez de perdre. | Le ticket avec « Avancé » et « Risque » choisis et « Perte possible » saisie, repère (1).
```

```step exit-prices
Saisissez votre take profit dans TP et votre stop loss dans SL. | TP et SL saisis, chacun avec son écart au prix, repère (2).
```

Les deux prix partent avec l’ordre, pour la part qu’il ouvre.

```step exit-line
Lisez la taille et la perte au stop au-dessus du bouton, puis appuyez dessus. | La ligne avec la taille et la perte au SL, et le bouton, repère (3).
```

```step exit-position
Sur une position que vous détenez, appuyez sur « Ajouter TP/SL » dans sa ligne. | « Positions » avec « Ajouter TP/SL » sur un long BTC, repère (4).
```

```step exit-parts
Choisissez « En entier » ou « Par parties », saisissez les prix et appuyez sur « Placer ». | La fenêtre TP/SL par parties : deux take profits de moitié chacun, repère (5).
```

Sur un téléphone, appuyez sur « Long » ou « Short » en bas de l’écran de trading : le même ticket s’ouvre en volet, et la carte de chaque position a son propre TP/SL.

```details Comment « Risque » dimensionne un trade, et les chiffres
- **Risque** est ce que vous perdez si votre stop loss s’exécute à son prix : le mouvement jusqu’au stop et les deux frais. Le ticket le change en taille, et la ligne au-dessus du bouton dit ce que vous perdez au stop.
- **Marge** dimensionne par les USDC que vous engagez, frais compris ; **Taille**, en coins.
- **Par parties** place jusqu’à 5 take profits ou stops sur une position, leurs parts faisant 100% ensemble. Sous « Plus », dans la ligne de la position, « Break-even » déplace le stop à votre entrée plus les deux frais.
- **Frais** : un take profit ou un stop paie 0,02% à RXN, comme une clôture.
- **Le contrôle du coût** : quand les frais aller-retour, l’impact sur le prix et une journée de funding prendraient plus de 10% de la marge, le ticket refuse et demande un levier plus bas.
- Derrière votre stop se tient Guard, actif par défaut partout où une position peut être liquidée.
```

```wrong Ce qui peut mal tourner
Le ticket dit de placer un stop loss pour dimensionner selon le risque | Saisissez votre stop loss dans SL : « Risque » calcule la taille à partir de lui.
Le ticket dit que les frais et une journée de funding prendraient trop de la marge | Baissez le levier : les mêmes coûts pèsent alors moins dans la marge.
Le stop s’est exécuté plus loin que son prix | Un stop s’exécute au prix suivant disponible : sur un marché rapide, prenez une taille plus petite.
```

Un stop ne promet pas son prix : un gap au-delà peut coûter plus que le « Risque » que vous avez fixé.

## D’où viennent les chiffres

[Docs RXN : ordres](https://rxn.gg/docs/trading#orders) et [Docs RXN : outils de position](https://rxn.gg/docs/tools#position). Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
