---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "locale": "fr",
  "of": "0887b23801aa6fc8",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Comment créer un bot de trading à partir d’une phrase et le lancer en mode démo sur RXN",
  "description": "Écrivez simplement ce que doit faire votre bot, vérifiez ce que RXN a compris et son test sur les 30 derniers jours, puis lancez-le sur papier en mode démo.",
  "lead": {
    "value": "30",
    "label": "jours d’historique sur lesquels chaque bot est testé"
  },
  "imageAlt": "Le Pilote automatique RXN en biais dans le ciel nocturne : une phrase, le bot que RXN en a compris et son test sur l’historique.",
  "corrections": []
}
---
Dans cette leçon, vous écrivez une phrase, voyez le bot que RXN en tire avec son test sur l’historique, et le lancez en mode démo : sur papier, aux prix en direct, sans argent.

Un modèle d’IA ne fait que trier vos mots, et le moteur de RXN vérifie chaque chiffre.

```step sentence-open sentence-open-phone
Ouvrez « Bots » en haut et appuyez sur « Dites ce que votre bot doit faire ». | « Bots » avec « Dites ce que votre bot doit faire », repère (1).
```

Sur téléphone, « Bots » est un onglet en bas.

```step sentence-write
Écrivez ce que votre bot doit faire et appuyez sur « Créer le bot ». | Le champ avec une phrase et « Créer le bot », repère (2).
```

```step sentence-card
Lisez la carte : ce que RXN a compris, ce que le modèle de bot a fixé et le test. | La carte du bot avec ses chiffres et le test sur l’historique, repère (3).
```

Le test est une simulation, pas des résultats. « Modifier » vous ramène à votre phrase.

```step sentence-demo
Appuyez sur « Lancer en mode démo ». | La carte avec « Lancer en mode démo », repère (4).
```

```step sentence-run sentence-run-phone
Suivez votre bot en mode démo et appuyez sur son bouton « Arrêter » pour y mettre fin. | Le bot qui tourne en mode démo avec son bouton « Arrêter », repère (5).
```

Le terminal s’ouvre en mode démo avec le bot dans « Algo », et « Bots » l’affiche sous « Mes bots ». Il tourne tant que RXN est ouvert.

```details Ce que fait le modèle, ce que vérifie RXN, et les limites
- **Trois bots** : un bot DCA qui achète à intervalle régulier, un bot de tendance ou un grid. Écrivez dans n’importe quelle langue du site, avec les nombres en chiffres.
- **Le modèle d’IA ne fait que trier vos mots** : il choisit l’un des trois modèles de bot et y recopie vos chiffres. Il ne calcule rien, ne voit aucun compte et n’envoie rien.
- **Le moteur de RXN vérifie chaque chiffre** : le marché est l’un des perpétuels natifs d’Hyperliquid que tradent les bots, le levier reste dans la limite du bot, chaque ordre fait au moins $10, et le pire cas tient dans la limite de perte. Un bot qu’il ne peut pas créer est refusé en termes simples.
- **Ce que vous n’avez pas dit** est fixé par le modèle de bot, et la carte nomme chacune de ces valeurs.
- **Le test** tient en une ligne : le résultat après frais sur les 30 derniers jours et la plus forte baisse.
- **L’argent réel** ne passe que par le pilote automatique : ses étapes et votre signature. Sans le pilote automatique, une phrase ne mène jamais à de l’argent réel.
- **Limites** : 10 phrases en dix minutes et 40 par jour, jusqu’à 280 caractères chacune. Une phrase n’est pas conservée une fois lue.
```

```wrong Ce qui peut mal tourner
RXN ne peut pas créer ce bot | Lisez chaque ligne en dessous : elle nomme le chiffre à changer, comme le levier ou un ordre sous $10. Modifiez votre phrase et appuyez à nouveau sur « Créer le bot ».
RXN vous pose une question en retour | Nommez le marché, comme BTC ou ETH, et ce que le bot doit faire, puis renvoyez-la.
Trop d’essais | Attendez les minutes indiquées : une personne peut envoyer 10 phrases en dix minutes et 40 par jour.
```

## D’où viennent les chiffres

[Docs RXN : d’une phrase à un bot](https://rxn.gg/docs/automation#sentence) et [Docs RXN : le pilote automatique](https://rxn.gg/docs/automation#autopilot). Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
