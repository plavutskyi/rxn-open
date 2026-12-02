---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "locale": "fr",
  "of": "2d7530033a92585c",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:53:03Z"
  },
  "title": "Comment montrer vos trades en direct sur votre stream avec un overlay RXN dans OBS",
  "description": "Créez un lien de votre compte dans le terminal et ajoutez-le à OBS : positions ouvertes en pourcentage, l’échelle et vos derniers trades, tailles et wallet masqués.",
  "lead": null,
  "imageAlt": "L’overlay de stream RXN en biais dans le ciel nocturne, ses cartes posées sur le terminal qu’il diffuse.",
  "corrections": []
}
---
Dans cette leçon, vous placez dans OBS un overlay en direct de votre compte : vos positions ouvertes en pourcentage, l’échelle du marché que vous tradez et vos derniers trades.

Les tailles, les dollars et votre wallet restent masqués, sauf si vous désactivez cette option. Il vous faut un ordinateur et un wallet connecté.

```step stream-button
Cliquez sur Direct, l’antenne à côté du marché. | Le haut du terminal avec Direct à côté du marché, repère (1).
```

```step stream-make
Laissez Masquer tailles, dollars et portefeuille activé et cliquez sur Signer et créer le lien. | La fenêtre Mode stream avec Signer et créer le lien, repère (2).
```

```step stream-copy
Cliquez sur Copier le lien. | La fenêtre sous votre lien, qui reste masqué à l’écran, avec Copier le lien, repère (3).
```

```step stream-obs
Dans OBS, ajoutez une source navigateur, collez le lien et réglez sa taille. | L’overlay tel qu’OBS le dessine sur un stream, repère (4).
```

```step stream-off
Cliquez sur Désactiver le lien quand vous n’en avez plus besoin. | La fenêtre avec Désactiver le lien, repère (5).
```

```details Ce que montre l’overlay, à quelle fréquence, et ce qui reste masqué
- **La taille** : 1920 sur 1080 pour un stream horizontal, 1080 sur 1920 pour un stream vertical. Le fond est transparent : seules les cartes apparaissent sur votre stream.
- **Masqué** : avec Masquer tailles, dollars et portefeuille activé, l’image montre les marchés, les sens et les pourcentages, marque vos ordres sur l’échelle sans tailles et donne l’heure des trades à la minute près. Désactivé, elle ajoute les tailles, les dollars, l’entrée, le levier, les heures exactes et le wallet abrégé.
- **Ce qui peut encore mener à vous** : le flux public des trades de Hyperliquid nomme les deux wallets de chaque trade, donc quelques trades de l’overlay rapprochés par marché, sens et minute peuvent encore mener à votre wallet.
- **Qui lit quoi** : le serveur de RXN lit votre compte dans les données publiques de Hyperliquid à partir de son adresse, sans aucune clé, et l’overlay lui demande une nouvelle image toutes les 2 secondes. La page derrière le lien ne reçoit jamais l’adresse de votre wallet.
- **Ce que vous signez** : des mots qui disent que ce compte est le vôtre, rien de plus. Aucune transaction, aucune autorisation, aucun gas.
- **Un lien par compte** : un nouveau désactive le précédent. Gardez-le pour vous, comme une clé de stream : quiconque l’ouvre voit le même overlay.
- **Le pourcentage** d’une position est son rendement sur la marge avant frais, comme dans Positions.
```

```wrong Ce qui peut mal tourner
Il n’y a pas de Direct à côté du marché | Connectez votre wallet sur un ordinateur : l’overlay se crée là, et le téléphone n’a pas de Direct.
L’overlay affiche Reconnexion… | Le serveur de RXN attend la réponse de Hyperliquid. La dernière image reste affichée, et l’overlay reprend de lui-même.
L’overlay affiche En direct · ralenti | Beaucoup d’overlays sont en direct en même temps, donc chacun est lu moins souvent. L’image bouge toujours, à ce rythme.
```

L’overlay montre ce qu’a fait votre compte, pas un conseil pour ceux qui regardent. Les perps avec effet de levier peuvent vous faire perdre votre marge vite, en stream ou hors stream.

## D’où viennent les chiffres

[Docs RXN : mode stream](https://rxn.gg/docs/portfolio#stream), avec la façon d’ajouter le lien à OBS. Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
