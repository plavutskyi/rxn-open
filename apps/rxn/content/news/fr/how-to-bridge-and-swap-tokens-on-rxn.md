---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "locale": "fr",
  "of": "7bbfefbf9013f923",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:14:48Z"
  },
  "title": "Comment utiliser le bridge et le swap de RXN, avec tous les frais affichés avant de signer",
  "description": "Envoyez un token vers une autre chaîne, échangez-le ou versez-le directement sur votre compte Hyperliquid depuis la page Bridge. Six étapes sur de vrais écrans.",
  "lead": null,
  "imageAlt": "La page Bridge de RXN en biais dans le ciel nocturne : ce que vous payez, ce que vous recevez et tous les frais avant de signer.",
  "corrections": []
}
---
Dans cette leçon, vous envoyez un token vers une autre chaîne, vous l’échangez contre un autre token ou vous le versez directement sur votre compte Hyperliquid, et vous lisez tous les frais avant que votre wallet signe.

Relay déplace l’argent et RXN ne le détient jamais : chaque étape est signée dans votre propre wallet.

```step swap-open swap-open-phone
Ouvrez « Bridge » dans la barre en haut de n’importe quelle page de RXN. | La barre en haut de RXN avec « Bridge », repère (1).
```

Sur téléphone, touchez « Moi » en bas : « Bridge » y est une tuile.

```step swap-pay
Appuyez sur le token sous « Vous payez » et choisissez son réseau et son token. | La fenêtre « Choisir un token » avec le réseau Base et USDC choisis, repère (2).
```

```step swap-get
Appuyez sur le token sous « Vous recevez » et choisissez ce qui doit arriver. | La fenêtre « Choisir un token » avec le réseau Base et ETH choisis, repère (3).
```

Le swap fonctionne sur une seule chaîne comme entre deux. Pour alimenter votre compte de trading, choisissez Hyperliquid sous « Vous recevez », ou appuyez sur « Déposer sur Hyperliquid » en haut du formulaire.

```step swap-fees
Saisissez le montant et appuyez sur « Détail des frais » pour voir tous les frais avant de signer. | Le formulaire avec le montant, le minimum reçu, le coût total et le détail des frais, repère (4).
```

```step swap-sign
Appuyez sur « Swap » ou « Déposer sur Hyperliquid » et signez chaque étape dans votre wallet. | Le bouton sous les lignes de prix, repère (5).
```

```step swap-transfers
Appuyez sur « Vos transferts » pour suivre chaque ordre jusqu’à son arrivée. | « Vos transferts », chaque ordre avec son état, repère (6).
```

```details Ce que RXN prend, vérifie et refuse
- **Les frais RXN** sont de 0,1% pour le même token vers une autre chaîne et de 0,2% quand le token change. Un dépôt sur Hyperliquid ne paie rien à RXN. Ces frais font partie de la cotation de Relay et ont leur propre ligne.
- **Les frais Relay et les frais de réseau** ont aussi leurs lignes, à côté de l’impact sur le prix, du coût total et du minimum reçu.
- **RXN lit chaque étape** avant que votre wallet la voie, et refuse toute la route si l’une d’elles fait quelque chose que RXN ne sait pas lire.
- **Limites :** une route qui perd plus de 30% en impact sur le prix, ou dont le minimum est inférieur à 90% de ce que Relay annonce à l’arrivée, est refusée.
- **Réseaux :** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base et Arbitrum viennent en premier, et tous les autres réseaux que dessert Relay sont à une recherche près. Bitcoin ne fonctionne que comme destination.
- **Un prix peut bouger** entre la cotation et l’exécution : l’ordre s’exécute au moins au minimum affiché, ou il est remboursé.
```

```wrong Ce qui peut mal tourner
Le bouton affiche « Connecter un wallet » | Connectez le wallet qui détient le token : un wallet EVM pour Ethereum, Base, Arbitrum et Hyperliquid, un wallet Solana pour Solana.
Le formulaire indique qu’il n’y a pas de route, ou que RXN n’a pas pu la vérifier | Essayez un autre montant ou un autre token : RXN ne propose que les routes lisibles étape par étape.
Un ordre affiche « Remboursé » dans « Vos transferts » | Relay n’a pas pu l’exécuter au minimum affiché et a renvoyé l’argent d’où il venait. Demandez à nouveau un prix à jour.
```

## D’où viennent les chiffres

[Docs RXN : bridge et swap](https://rxn.gg/docs/account#bridge) et [Docs RXN : tous les frais](https://rxn.gg/docs/fees#other). Les prix et montants affichés sur les écrans sont une illustration. Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
