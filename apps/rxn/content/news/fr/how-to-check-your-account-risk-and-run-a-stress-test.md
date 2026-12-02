---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "locale": "fr",
  "of": "cf9fed2c06a39466",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:53:03Z"
  },
  "title": "Comment vérifier le risque de tout votre compte sur RXN et lancer un test de résistance",
  "description": "Une carte dans Portefeuille compte chaque plateforme où vous tradez : l’écart avant la première liquidation, ce que vous détenez par classe et un test de résistance.",
  "lead": null,
  "imageAlt": "La carte Risque de RXN en biais dans le ciel nocturne : l’écart jusqu’à la première liquidation, le test de résistance et l’exposition par classe.",
  "corrections": []
}
---
Dans cette leçon, vous lisez le risque de tout votre compte sur un seul écran : de combien les prix peuvent bouger avant que quoi que ce soit soit liquidé, ce que vous détenez par classe, et ce que ferait un mouvement de tous les prix, ou d’une classe.

La carte compte vos positions sur Hyperliquid et sur chaque plateforme HIP-3 : il faut donc un wallet connecté avec des positions ouvertes.

```step risk-mark
Ouvrez votre compte en haut du terminal et appuyez sur la ligne de risque sous sa valeur. | Le menu du compte avec l’étiquette de risque, son chiffre et l’accès au Portefeuille, repère (1).
```

```step risk-room
Lisez le premier chiffre : de combien les prix peuvent bouger avant la première liquidation. | Le haut de la carte Risque : l’écart jusqu’à la première liquidation et ce qui bouge pour y arriver, repère (2).
```

```step risk-stress
Choisissez dans le test de résistance ce qui bouge et de combien. | Le test de résistance avec une classe et un mouvement choisis, et ce que cela change, repère (3).
```

```step risk-positions
Trouvez dans Par position la position la plus proche de la liquidation. | Par position, avec la position la plus proche de la liquidation, repère (4).
```

```details Ce que dit l’étiquette, et comment c’est calculé
- **De la marge** : aucune liquidation dans un mouvement de 20%. **À surveiller** : une liquidation dans les 20%. **Proche de la liquidation** : dans les 5%.
- **Le premier chiffre** est le plus petit mouvement qui liquide quelque chose : un marché seul, une classe ensemble ou tous les prix ensemble. La ligne en dessous dit lequel.
- **Le test de résistance** fait bouger tous les prix, ou une classe, de 5%, 10% ou 20% à la baisse ou à la hausse : la variation, le compte après et ce qui est liquidé, à ces prix et avant toute liquidation.
- **Les positions en cross** partagent le solde de leur plateforme (sur un compte unifié, celui de leur jeton) et sont liquidées ensemble ; une position isolée repose sur sa propre marge.
- **Financement par jour** est le taux de cette heure sur 24 heures, en dollars.
- **La marge de portefeuille** n’a pas de prix de liquidation : le chiffre est un tiret, et la ligne cite le ratio de marge de 95% au-delà duquel Hyperliquid liquide le compte par parties.
- **Incomplet** : une plateforme ou les conditions d’un marché ne se sont pas chargées. Ce qui n’a pas été lu n’est jamais compté comme De la marge.
```

```wrong Ce qui peut mal tourner
L’étiquette dit Incomplet | Une plateforme ou les conditions d’un marché ne se sont pas chargées. Rouvrez Portefeuille dans une minute : rien de non lu n’est compté comme De la marge.
La carte dit Aucune position ouverte sur aucune plateforme | Le wallet connecté n’a pas de positions. Vérifiez que c’est bien le wallet avec lequel vous tradez.
Le chiffre est un tiret et l’étiquette dit Par ratio de marge | Votre compte est en marge de portefeuille, qui n’a pas de prix de liquidation : lisez le ratio de marge dans la ligne en dessous.
```

La carte donne des faits aux prix déplacés, pas ce qu’il faut faire. Une liquidation peut coûter toute la marge derrière une position, et les prix peuvent dépasser n’importe quel chiffre de cette carte.

## D’où viennent les chiffres

[Docs RXN : risque sur tout le compte](https://rxn.gg/docs/portfolio#risk) et [Docs Hyperliquid : liquidations](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
