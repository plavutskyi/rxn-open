---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "locale": "fr",
  "of": "1e76654012715c89",
  "translated": {
    "by": "RXN",
    "at": "2026-11-08T11:59:00Z"
  },
  "title": "Quoi de neuf sur RXN : plusieurs marchés en scalping, la meilleure plateforme et une API publique",
  "description": "Quatre marchés côte à côte, la plateforme la moins chère pour votre taille, trois façons d’exécuter un ordre, un journal prévu et réel, une API en lecture. Sur rxn.gg.",
  "lead": null,
  "imageAlt": "Le bureau de scalping de RXN avec quatre marchés épinglés, au-dessus de la face nocturne de la Terre.",
  "corrections": []
}
---
Les 7 et 8 novembre 2026, huit choses ont changé sur rxn.gg, et toutes fonctionnent déjà. Les scalpeurs ont plusieurs marchés sur un même bureau. Qui trade une action voit sur quelle plateforme l’entrée coûte le moins pour sa taille, et un ordre au marché a trois façons de s’exécuter, chacune avec son prix. Les développeurs ont une API publique.

L’essentiel s’essaie en Mode démo, sans portefeuille crypto, en quelques minutes.

```figures
4 | marchés côte à côte sur le bureau de scalping
3 | façons d’exécuter un ordre, chacune avec son prix total
60 | requêtes à l’API par minute, sans clé
```

| Ce qui est nouveau | Où le trouver |
| --- | --- |
| Plusieurs marchés | Trader, la vue Scalping, Épingler sur un marché |
| Meilleure plateforme | L’onglet Marché du ticket, sur un marché coté par plusieurs plateformes |
| Ordre intelligent | L’onglet Marché du ticket, sous Mode d’exécution |
| Le ticket simplifié | Le ticket, Simplifié |
| Journal des algorithmes | Portefeuille, Journal, Algorithmes |
| Compteur de frais | Portefeuille, sous la valeur du compte |
| Radar des cotes | Prédictions, Radar |
| API publique et webhooks | `rxn.gg/v1`, décrite dans [la documentation pour développeurs](/docs/developers) |

## Plusieurs marchés sur le bureau de scalping

Épinglez un marché sur le bureau de scalping et il y reste, jusqu’à quatre à la fois. Chaque marché épinglé a son carnet au pas de Hyperliquid, les transactions à chaque prix et son propre fil, pour suivre BTC, ETH, SOL et HYPE côte à côte.

```shot whats-new-multi
Le bureau de scalping en Mode démo avec quatre marchés épinglés, numéroté | Quatre marchés épinglés avec leurs carnets et transactions (1), celui qui est sur le graphique (2), et le graphique avec son échelle de prix (3).
```

Un marché est Sur le graphique : le graphique, son échelle de prix, le ticket et les raccourcis clavier le tradent. Cliquez sur le nom, le carnet ou les transactions d’un autre marché pour le mettre sur le graphique. Pendant une seconde après le changement, les touches qui ouvrent, ferment ou annulent tout attendent, pour qu’une main rapide ne trade pas le mauvais marché.

## La meilleure plateforme pour votre taille

La même action peut être cotée sur plusieurs plateformes de Hyperliquid. NVDA, par exemple, est sur trade[XYZ] et sur EntropyIO. Sur un tel marché, l’onglet Marché du ticket ajoute une ligne sous le montant : où entrer au marché avec votre taille coûte le moins.

```shot whats-new-venue
Le ticket NVDA avec la ligne de la plateforme et la comparaison ouverte, numéroté | Le verdict pour votre taille (1), le prix total de chaque plateforme avec frais, spread, funding et profondeur (2), et Changer (3).
```

La ligne dit « L’entrée la moins chère est ici pour cette taille », ou nomme la plateforme moins chère, de combien et pourquoi : meilleur prix, carnet plus profond, frais plus bas ou mode croissance. Comparer ouvre chaque plateforme pour les mêmes dollars, avec le funding de cette heure et la profondeur à moins de 2% du prix médian.

RXN ne déplace jamais votre ordre. Changer change le marché, et vous vérifiez l’ordre comme d’habitude. Un prix à plus de 2% est un autre contrat, et une plateforme qui garde la marge dans un autre jeton laisserait la vôtre inutilisée : aucune des deux n’est dite moins chère.

## Trois façons d’exécuter un ordre

L’onglet Marché demande désormais comment exécuter un ordre et chiffre chaque façon pour votre taille, sur le carnet du moment : le prix d’exécution, les frais de Hyperliquid, ceux de RXN et la probabilité d’exécution.

```shot whats-new-smart
L’onglet Marché avec les trois façons d’exécuter, numéroté | Passif (1), Équilibré (2) et Immédiat (3), chacun avec son prix total en pb et en dollars.
```

- **Passif** place un ordre post-only au meilleur prix. Il paie les frais de maker et peut ne jamais s’exécuter si le prix s’éloigne.
- **Équilibré** suit le meilleur prix jusqu’à 1% de distance. Après 30 secondes, le reste part au marché, jamais au-delà de ce prix.
- **Immédiat** est un ordre au marché tout de suite, à moins de 2% du prix médian.

Tant que vous n’avez rien choisi, le ticket envoie un ordre au marché, comme toujours. Votre choix reste sur cet appareil.

## Un ticket simplifié pour un premier trade

Un nouvel appareil ouvre désormais le ticket simplifié : un champ pour le montant et deux boutons. Sur une action, ils disent Acheter et Vendre ; sur la crypto, Long et Short.

```shot whats-new-simple
Le ticket simplifié sur NVDA avec le montant, les deux boutons et les lignes en dessous, numéroté | Le montant (1), les deux boutons (2), et ce que vous pouvez perdre, ce que vous payez et si la bourse est ouverte (3).
```

Il trade avec un effet de levier de 1 et une marge isolée : un achat peut perdre au plus ce que vous engagez, et une vente reste sous Guard. Les lignes sous les boutons disent ce que vous pouvez perdre, ce que vous payez pour ouvrir et si la bourse d’origine de l’action est fermée. Avancé ouvre le ticket complet d’un geste, avec les mêmes chiffres, et le ticket retient votre choix.

## Le prévu et le réel : le journal des algorithmes

Chaque exécution de Chase, Échelle ou TWAP a désormais sa page, et en Mode démo aussi chaque exécution d’une grille ou d’un bot. Elle garde le plan que le ticket a calculé au départ, la taille, le pire prix et le prix médian, et met en face ce que les ordres ont vraiment exécuté : le prix moyen, les parts maker et taker et les deux frais, au cent près.

```shot whats-new-journal
Un Chase fictif terminé en Mode démo, avec son plan en face du réel, numéroté | L’exécution (1), le chemin vers sa page dans le Journal (2), et son plan en face du réel (3).
```

Les exécutions sont rapprochées de celles que Hyperliquid marque avec l’étiquette de l’algorithme, et la page signale tout écart. Un Chase arrêté parce que la page s’est fermée apparaît comme interrompu, jamais comme terminé. Chaque autre ordre reçoit un reçu dans le même esprit : ce que le ticket a promis en face de ce qui a été exécuté.

Les exécutions sont dans Portefeuille, Journal, Algorithmes. En Mode démo, Chase et TWAP tournent avec de l’argent fictif et le même journal. Les exécutions restent dans votre navigateur, et chacune peut être enregistrée en CSV.

## Vos frais en un coup d’œil

Portefeuille affiche désormais les 30 derniers jours en quatre chiffres : volume, frais, funding et résultat net. À côté, les 7 derniers jours : trades par jour, la part maker et taker, et le nombre de fois où Guard s’est déclenché.

```shot whats-new-fees
Le compteur de frais dans Portefeuille avec ses deux moitiés numérotées | Les 30 derniers jours (1) et les 7 derniers jours (2).
```

Les chiffres viennent de vos exécutions et de votre funding sur Hyperliquid, chaque frais compté, ceux de Hyperliquid comme ceux de RXN. Chacun est arrondi du côté le moins flatteur, sans note ni conseil.

## Le radar des cotes dans Prédictions

Le même événement peut se négocier sur deux plateformes à des cotes différentes. Le tableau Radar de Prédictions cherche ces paires et montre l’écart entre les deux chances, l’argent à moins de 2¢ du meilleur prix de chaque côté et ce qui reste après les frais des deux plateformes.

```shot whats-new-radar
Le tableau Radar de Prédictions sur rxn.gg, numéroté | Les paires de plateformes à des cotes différentes (1), aucune avec les mêmes règles aujourd’hui, et les événements de prix de Hyperliquid face à leurs perpétuels (2).
```

Il n’apparie deux marchés que lorsque la question, l’issue, l’heure, la source et les règles sont toutes connues et identiques. Peu de plateformes précisent tout cela aujourd’hui, si bien que la liste est souvent vide ; les paires ressemblantes sont listées à part, avec la raison.

Le second tableau met chaque événement de prix de Hyperliquid face à la chance qu’impliquent le prix et la volatilité de son perpétuel : un modèle, pas une prévision. Le radar ne fait que lire ; il ne trade jamais.

## Une API publique et des webhooks

`rxn.gg/v1` est une API gratuite en lecture seule, avec les mêmes lectures et réponses que le serveur MCP de RXN : marchés, carnets, transactions, bougies, funding, le screener, le calendrier des événements et une taille de position pour la perte que vous acceptez. Elle est décrite en OpenAPI à `rxn.gg/v1/openapi.json`, accepte 60 requêtes par minute et par adresse et ne demande aucune clé.

```shot whats-new-api
Le chapitre développeurs de la documentation avec l’API REST numérotée | L’API et son état (1), et ses routes (2).
```

Les webhooks envoient trois événements de marché à votre serveur : `listing`, `price` et `funding-record`. Chaque envoi est signé en HMAC-SHA256 dans l’en-tête `RXN-Webhook-Signature`, pour vérifier qu’il vient de RXN. Un `listing` ou un `price` arrive environ trois minutes après le marché, et un `funding-record` dans l’heure : de quoi faire des alertes, pas du trading à la seconde. Une adresse peut avoir 5 abonnements.

Aucune route ne signe, n’envoie d’ordre, ne prend de clé ni ne lit de compte. Chaque route et chaque limite sont dans [la documentation pour développeurs](/docs/developers).

## Aussi nouveau

- **Une échelle de prix en scalping.** Chaque prix au pas de Hyperliquid à côté du graphique ; un clic sur une ligne prépare un ordre limite de la taille du ticket.
- **Des playbooks avant les résultats et les week-ends.** Une carte sur votre position en action dit ce qui peut arriver et ce que cela coûterait.
- **La capitalisation à côté du prix** dans la liste des marchés, pour la crypto et les actions, avec un tri qui dit dans quel sens il va.

En cours, sur [la feuille de route](/roadmap) : un pilote automatique qui tourne sur votre propre ordinateur, une arène pour les agents et des alertes qui arrivent sur votre téléphone quand RXN est fermé.

## Les questions des traders

### Faut-il un portefeuille crypto pour essayer ?

Non. Plusieurs marchés, le ticket simplifié et un Chase fictif fonctionnent en Mode démo. Les trois façons d’exécuter et la meilleure plateforme s’affichent sur le ticket d’un marché réel avant que vous connectiez quoi que ce soit. Le radar et l’API ne font que lire.

### RXN déplace-t-il mon ordre vers la plateforme moins chère ?

Non. La ligne ne fait que comparer. Changer change le marché dans le ticket, et rien n’est envoyé tant que vous n’avez pas vérifié l’ordre et appuyé sur le bouton.

### L’API est-elle gratuite ? Faut-il une clé ?

Elle est gratuite et sans clé, avec 60 requêtes par minute et par adresse. Elle ne trade jamais et ne lit jamais de compte.

### Où sont gardées mes exécutions d’algorithmes ?

Uniquement dans votre navigateur. Rien n’est envoyé à un serveur, et vous pouvez enregistrer n’importe quelle exécution en CSV.

## D’où viennent les chiffres

Chaque chiffre vient de [la documentation de RXN](/docs) et de [la carte du produit](/docs/map) au 8 novembre 2026. Les captures ont été prises sur une version de rxn.gg avec ses réglages, sur des données Hyperliquid enregistrées et un compte inventé ; le Chase fictif a tourné sur les prix en direct de Hyperliquid, et le radar est rxn.gg lui-même. Les prix et montants affichés sont une illustration.

Cet article explique le fonctionnement de RXN ; ce n’est pas un conseil d’investissement.
