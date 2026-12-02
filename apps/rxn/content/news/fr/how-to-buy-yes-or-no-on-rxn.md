---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "locale": "fr",
  "of": "e6dc88d2d8f7c351",
  "translated": {
    "by": "RXN",
    "at": "2026-11-17T22:28:00Z"
  },
  "title": "Comment acheter Oui ou Non sur un marché de prédiction sur RXN",
  "description": "Choisissez un événement, Oui ou Non, saisissez un montant et achetez, sur les marchés de résultats d’Hyperliquid, dans votre propre compte. Cinq étapes sur de vrais écrans.",
  "lead": null,
  "imageAlt": "Une simple pièce qui tourne sur sa tranche sur une ardoise sombre, à côté des événements de prédiction de RXN.",
  "corrections": []
}
---
Dans cette leçon, vous achetez Oui (Yes) ou Non (No) sur un résultat, comme un prix à une date ou un match, sur les marchés de prédiction d’Hyperliquid lui-même, dans votre propre compte.

Une part paie $1 si son côté gagne et rien s’il perd : vous ne pouvez perdre que ce que vous avez payé.

```step predict-open predict-open-phone
Ouvrez Prédictions en haut de RXN. | Le haut de RXN avec Prédictions, repéré (1).
```

```step predict-event
Appuyez sur Ouvrir sur l’événement que vous voulez trader. | Les événements, avec Ouvrir repéré sur l’événement principal (2).
```

La chance affichée sur une carte est le prix du marché, pas une prévision : le prix d’une part, jusqu’à $1, se lit comme la chance que donne le marché.

```step predict-side predict-side-phone
Choisissez Yes ou No dans le ticket. | Le ticket avec Yes et No, repérés (3).
```

```step predict-amount predict-amount-phone
Saisissez le montant et appuyez sur le bouton Acheter. | Le ticket avec le montant, la ligne et le bouton Acheter, repéré (4).
```

La ligne au-dessus du bouton dit combien de parts le montant achète et ce qu’elles gagnent si votre côté l’emporte ; un achat ne paie pas de frais.

```step predict-review
Vérifiez les parts et le prix, puis appuyez sur Acheter dans la vérification. | La vérification avec Acheter, repéré (5).
```

Les parts sont sur votre compte Hyperliquid : retrouvez-les dans Portefeuille → Prédictions, où chaque ligne ouvre son événement de votre côté. Vendez-les là avec Tout vendre au prix du moment, ou attendez : Hyperliquid règle le résultat sur votre compte de lui-même. Des parts qui valent moins de 10 $ au prix acheteur ne se vendent pas d’un coup, car l’ordre minimal d’Hyperliquid est de 10 $ : gardez-les jusqu’au résultat, ou vendez avec une limite au prix que le ticket indique.

Sur un téléphone : Prédire est un onglet en bas de l’écran. Sur un événement, Yes et No sont aussi en bas, et le ticket s’ouvre en feuille avec le même montant et le même bouton.

```details Frais, règlement et chiffres
- Une part gagnante paie $1 et une part perdante ne paie rien. Il n’y a ni levier ni liquidation.
- Un achat ne paie pas de frais : Hyperliquid ne rémunère RXN que sur une vente, donc RXN prend 0,02% sur une vente qui peut prendre de la liquidité, et rien sur une Limite post-only. Une vente, et un règlement gagnant, paient les frais spot d’Hyperliquid.
- Les parts se paient avec votre USDC en spot. S’il manque, le ticket propose de transférer de l’USDC des perps vers le spot avec une signature dans votre wallet ; l’argent reste dans votre compte Hyperliquid.
- Marché achète aux prix du carnet, pas plus cher que le prix que montre la vérification. Limite pose votre propre prix dans le carnet.
- Un carnet peu liquide peut bouger vite sur une nouvelle ; RXN affiche Marché peu liquide quand l’écart est large.
- Une carte qui se règle sur Polymarket, Kalshi ou une autre plateforme via AGG se trade par AGG : vous vous connectez d’abord avec votre wallet et approvisionnez votre compte AGG. RXN prend 0,5% sur un achat via AGG, et un ordre AGG dépense au plus $25, frais compris.
- Là où les marchés de prédiction vous sont restreints, il vous revient de respecter vos règles locales.
```

```wrong Ce qui peut mal tourner
Le bouton dit Transférer vers le spot au lieu d’Acheter | Les parts se paient en USDC spot : appuyez dessus, signez une fois dans votre wallet, puis achetez.
Le ticket dit que le montant est sous le minimum d’Hyperliquid | Montez-le un peu au-dessus de $10 : les parts entières doivent valoir au moins $10 au prix de l’ordre.
Un côté affiche Illiquide au lieu de son prix | Peu d’ordres sont de ce côté : ouvrez le Carnet d’ordres sous l’événement, ou utilisez Limite avec votre propre prix.
```

## D’où viennent les chiffres

[Documentation RXN : prédictions](https://rxn.gg/docs/predictions) et [Documentation RXN : frais des prédictions](https://rxn.gg/docs/predictions#hip4). Cette leçon explique comment fonctionne RXN ; ce n’est pas un conseil pour trader.
