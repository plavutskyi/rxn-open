---
{
  "slug": "how-to-trade-from-the-keyboard-on-the-scalp-desk",
  "locale": "fr",
  "of": "a3648d78fd79f8ef",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:14:48Z"
  },
  "title": "Comment trader au clavier sur la vue Scalping de RXN",
  "description": "Ouvrez la vue Scalping, réglez le montant d’une touche, activez le trading en un clic et les touches, puis changez-en une. Cinq étapes sur de vrais écrans.",
  "lead": null,
  "imageAlt": "La vue Scalping de RXN en biais dans le ciel nocturne : le carnet de scalper, le flux des trades et le graphique à côté du ticket.",
  "corrections": []
}
---
Dans cette leçon, vous préparez la vue Scalping et tradez au clavier : une touche agit sur le marché affiché et envoie l’ordre aussitôt.

La vitesse rend une erreur plus coûteuse. Les touches restent désactivées tant que vous ne les activez pas, et n’envoient rien sans le trading en un clic.

```step keys-view
Ouvrez le menu « Disposition » en haut à droite et choisissez « Scalping ». | Le menu « Disposition » avec la vue « Scalping », repère (1).
```

Le carnet de scalper prend la place du carnet d’ordres : les trades à chaque prix, la profondeur visible du carnet et, en dessous, le flux des gros trades.

```step keys-amount
Appuyez sur « Avancé » dans le ticket et saisissez le montant qu’enverra une touche. | Le ticket « Avancé » avec le montant en USDC, repère (2).
```

```step keys-oneclick
Cochez « Trading en un clic » sous le ticket. | « Trading en un clic » sous le bouton du ticket, repère (3).
```

```step keys-on
Appuyez sur la touche ?, puis cochez « Touches activées ». | La liste des touches avec « Touches activées », repère (4).
```

```step keys-change
Cliquez sur une touche de la liste, puis appuyez sur la touche que vous voulez à la place. | Une touche de la liste qui attend sa nouvelle touche, repère (5).
```

Suppr efface une touche. Sous « Sur la vue Scalping », la liste montre les touches propres à cette vue.

```details Ce que fait chaque touche, et les freins
- **B et S** lancent un chase à l’achat ou à la vente avec le montant du ticket, et **C** l’arrête. Un chase depuis une touche prend le montant en marge ou en taille, jamais en risque.
- **F, R, E et H** mettent le marché à plat, retournent la position, placent le stop au break-even et clôturent la moitié de la position affichée. **X** annule les ordres du marché.
- **Sur la vue Scalping**, Shift B et Shift S envoient un ordre au marché, refusé si le carnet date de plus d’une seconde. Shift C clôture la position et Shift X annule tous les ordres.
- **Le trading en un clic** envoie aussitôt depuis le graphique, le carnet ou une touche, sans seconde validation. Il se désactive à nouveau quand vous rechargez la page.
- **Scalp Guard** vous ralentit quand il le faut : 30 ordres par minute au plus, une pause de 5 minutes après 3 pertes d’affilée, et aucun ordre dans un spread de plus de 0,1%.
- **Vos touches** et « Touches activées » sont gardées sur cet appareil. Une touche n’agit jamais pendant que vous tapez dans un champ ou qu’une fenêtre est ouverte.
```

```wrong Ce qui peut mal tourner
Une touche affiche une ligne au lieu de trader | Le trading en un clic est désactivé : cochez « Trading en un clic » sous le ticket. Une touche n’envoie jamais rien sans lui.
Un chase depuis une touche demande le montant en marge ou en taille | Le ticket est dimensionné par « Risque » : appuyez sur « Marge » ou « Taille » et saisissez le montant.
Une touche indique qu’il n’y a pas de position | R, E et H agissent sur la position du marché affiché : ouvrez d’abord le marché où vous avez une position.
```

## D’où viennent les chiffres

[Docs RXN : raccourcis et vue de scalping](https://rxn.gg/docs/tools#scalp) et [Docs RXN : confirmations et sécurités](https://rxn.gg/docs/trading#confirm). Cette leçon explique le fonctionnement de RXN ; ce n’est pas un conseil pour trader.
