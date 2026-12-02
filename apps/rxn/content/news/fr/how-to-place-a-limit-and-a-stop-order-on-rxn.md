---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "locale": "fr",
  "of": "b16759add6ed4430",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Comment placer un ordre limite et un ordre stop sur RXN",
  "description": "Entrez à votre propre prix avec un ordre limite, attrapez un mouvement à un déclencheur avec un stop, et annulez l’un ou l’autre sous le graphique. Quatre étapes sur de vrais écrans.",
  "lead": null,
  "imageAlt": "Le terminal RXN en biais dans le ciel nocturne : un ordre limite et un stop en attente sur le graphique et dans l’onglet « Ordres ».",
  "corrections": []
}
---
Dans cette leçon, vous placez un ordre limite qui attend votre prix et un ordre stop qui se déclenche à un seuil. Ensuite, vous les retrouvez sous le graphique et vous en annulez un.

Un ordre au marché s’exécute tout de suite aux meilleurs prix du carnet. Un ordre limite attend votre prix, et un stop attend que le prix atteigne votre déclencheur.

```step limit-price
Appuyez sur « Avancé » en haut du ticket, puis sur « Limite », et saisissez votre prix. | Le ticket avec « Avancé » et « Limite » choisis et le prix saisi, repère (1).
```

GTC en dessous garde l’ordre jusqu’à son exécution ou son annulation. « Mid » met le milieu du carnet dans le champ.

```step limit-send
Saisissez le montant et appuyez sur le bouton en bas du ticket. | Le montant, la ligne au-dessus du bouton et le bouton, repère (2).
```

Au-dessus du bouton, le ticket affiche la taille, le prix de liquidation et le coût avant l’envoi.

```step limit-stop
Appuyez sur « Stop », saisissez le déclencheur et choisissez « Au marché » ou « À la limite ». | « Stop » choisi, le déclencheur saisi et son exécution, repère (3).
```

Saisissez ensuite le montant et appuyez sur le bouton, comme pour un ordre limite. Un stop d’achat attend au-dessus du prix, un stop de vente en dessous.

```step limit-orders
Ouvrez « Ordres » sous le graphique et appuyez sur × pour annuler un ordre. | L’onglet « Ordres » avec un stop et un ordre limite, le × du stop repère (4).
```

Chaque ordre en attente apparaît aussi sur le graphique comme une ligne, avec son propre ×.

Sur un téléphone, appuyez sur « Long » ou « Short » en bas de l’écran de trading : le même ticket s’ouvre en volet, avec « Limite » et « Stop » à côté de « Marché ».

```details Ce que fait chaque ordre, et les chiffres
- **Marché** s’exécute tout de suite aux meilleurs prix du carnet, à moins de 2% du prix médian. Ce qui ne s’exécute pas là est annulé.
- **Limite** attend à votre prix. **GTC** attend jusqu’à l’exécution ou l’annulation, **IOC** exécute ce qu’il peut tout de suite et annule le reste, et **Post-only** reste seulement dans le carnet et ne prend jamais.
- **Stop** devient un ordre au marché quand le prix de marque atteint votre déclencheur, ou un ordre limite à votre prix avec **À la limite**.
- **Réduction seule** ne peut que réduire une position, jamais l’ouvrir ni la retourner.
- **Frais** : RXN prend 0,02% sur un ordre qui peut prendre dans le carnet, un ordre limite GTC aussi. Un ordre post-only que vous placez ne paie pas de frais à RXN.
- Hyperliquid ne prend aucun ordre de moins de $10.
```

```wrong Ce qui peut mal tourner
Le ticket dit qu’en post-only, ce prix serait exécuté tout de suite | Éloignez le prix du carnet : sous la meilleure offre pour acheter, au-dessus de la meilleure demande pour vendre.
Le ticket dit que le déclencheur est du mauvais côté du prix | Un stop d’achat attend au-dessus du prix, un stop de vente en dessous.
Un stop s’est exécuté à un prix pire que son déclencheur | « Au marché », il s’exécute au prix suivant disponible, et sur un marché rapide il peut être loin. « À la limite » plafonne le prix, mais l’ordre peut ne pas s’exécuter.
```

Un stop ne promet pas son prix, et un ordre limite ne promet pas de s’exécuter.

## D’où viennent les chiffres

[Docs RXN : ordres](https://rxn.gg/docs/trading#orders) et [Docs RXN : les frais de RXN sur les trades](https://rxn.gg/docs/fees#rxn). Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
