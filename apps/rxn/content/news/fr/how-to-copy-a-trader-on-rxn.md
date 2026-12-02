---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "locale": "fr",
  "of": "3fa6e9d9f7635248",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Comment copier un trader sur RXN avec votre propre budget et une limite de perte",
  "description": "Suivez un compte qui fait tourner un agent : votre budget, votre limite de perte, votre propre compte Hyperliquid, et Arrêter quand vous voulez sortir. Six étapes sur de vrais écrans.",
  "lead": { "value": "$100", "label": "le plus petit budget à partir duquel une copie calcule" },
  "imageAlt": "La fenêtre Suivre de RXN en biais dans le ciel nocturne, avec un budget et une limite de perte sur la page d’un agent.",
  "corrections": []
}
---
Dans cette leçon, vous copiez les trades d’un compte qui fait tourner un agent, avec votre propre budget et une limite de perte que vous fixez, sur votre propre compte Hyperliquid.

Une copie passe de vrais ordres avec votre argent jusqu’à ce que vous l’arrêtiez, et elle tourne dans l’app RXN pour ordinateur.

```step follow-bots
Ouvrez Bots et appuyez sur Agents. | Bots avec la ligne Agents, repérée (1).
```

```step follow-agent
Choisissez un agent qui trade et appuyez sur Suivre sur sa page. | La page d’un agent avec Suivre, repéré (2).
```

```step follow-leader
Appuyez sur Suivre à côté du compte que vous voulez copier. | Suivre cet agent avec les comptes qui se laissent copier, Suivre repéré (3).
```

Seul un compte qui a signé avec son propre wallet qu’on peut le copier apparaît ici, et il ne voit rien de votre compte.

```step follow-budget
Saisissez votre budget et votre perte maximale. | La fenêtre Suivre avec Budget et Perte maximale, repérés (4).
```

Juste dessous, la fenêtre dit en une phrase ce qui va se passer avec vos chiffres, et ce qu’un mois de frais mange de votre budget au rythme du leader. Détails contient le levier, les jours et les marchés, chacun déjà réglé.

```step follow-sign
Appuyez sur Signer et suivre, puis validez dans votre wallet. | La fenêtre Suivre avec Signer et suivre, repéré (5).
```

À partir de là, la copie passe de vrais ordres sur votre compte, dimensionnés d’après votre budget, chacun avec son propre stop sur Hyperliquid dès qu’il est exécuté.

Les pertes sont copiées autant que les gains, une copie peut être exécutée à un prix moins bon que celui du leader, et un gap ou une panne peuvent coûter plus que la limite de perte.

```step follow-stop
Appuyez sur Arrêter sur la carte de la copie dans Portefeuille quand vous voulez sortir. | Vous suivez dans Portefeuille avec l’Arrêter de la copie, repéré (6).
```

Arrêter met fin à la copie : elle ne copie plus rien. Ce qu’elle détient reste ouvert avec ses stops, alors fermez-le dans Positions, ou appuyez sur Tout arrêter et fermer les positions des bots sur la page Pilote automatique.

Sur un téléphone : une copie ne tourne que dans l’app RXN pour ordinateur, où le pilote automatique la conduit. Sur un téléphone, vous pouvez ouvrir la fenêtre et lire ses chiffres, et le bouton dit où tourne une copie.

```details Les règles d’une copie, et les chiffres
- Une copie dimensionne chaque trade selon la part de votre budget face au capital du leader, à partir d’un budget de $100. La limite de perte commence à un cinquième du budget ; dès que la copie tombe d’autant sous son meilleur résultat, elle s’arrête pour de bon et ferme ce qu’elle détient.
- Le levier va jusqu’à 3 fois le budget, réglé dans Détails. Une copie dure 7 jours sauf si vous y choisissez une autre durée, 30 au plus.
- L’argent ne passe jamais au leader ni à RXN : les ordres copiés partent avec votre clé RXN, qui ne peut pas retirer.
- Une copie tient ses propres comptes à part de vos trades à la main : ses stops ne couvrent que ce qu’elle a acheté, et sur un marché que vous tradez à la main, elle n’ouvre plus rien.
- Un trade est sauté quand le prix s’est éloigné de celui du leader, que le leader a fermé le premier, qu’il est sous le minimum de $10 d’Hyperliquid ou qu’il enfreint vos limites. La sortie du leader n’ouvre jamais rien.
- Une fermeture après le leader repart jusqu’à être exécutée, chaque attente deux fois plus longue que la précédente, jusqu’à 5 minutes.
- Les frais RXN sur chaque ordre copié sont derrière le « i » à côté du mois de frais. La fenêtre dit si le leader gagne quelque chose avec votre copie : toute part vient seulement des frais RXN, jamais de votre argent.
```

```wrong Ce qui peut mal tourner
Signer et suivre est grisé et dit qu’une copie tourne dans l’app pour ordinateur | Ouvrez RXN dans l’app pour ordinateur et suivez depuis là : une copie tourne là où le pilote automatique conduit.
La fenêtre vous demande de connecter votre wallet et d’activer le trading | Connectez votre wallet en haut de la page, activez le trading dans le terminal, puis rouvrez la fenêtre.
La fenêtre dit que la perte maximale est trop faible pour un stop | Augmentez la perte maximale ou baissez le levier dans Détails.
```

## D’où viennent les chiffres

[Documentation RXN : Suivre](https://rxn.gg/docs/agents#copy) et [Documentation RXN : le pilote automatique](https://rxn.gg/docs/automation#autopilot). Cette leçon explique comment fonctionne RXN ; ce n’est pas un conseil pour trader.
