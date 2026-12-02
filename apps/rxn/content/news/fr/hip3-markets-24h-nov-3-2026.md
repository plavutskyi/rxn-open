---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "locale": "fr",
  "of": "398a22133e4bf7d7",
  "translated": {
    "by": "RXN",
    "at": "2026-11-05T00:33:39Z"
  },
  "title": "Les marchés HIP-3 ont échangé environ $4,5 milliards en une journée, le pétrole en tête",
  "description": "Sur les 24 heures jusqu’au 3 novembre à 15:35 UTC, les 167 marchés HIP-3 d’Hyperliquid ont échangé environ $4,5 milliards, soit 43% du volume des perpétuels. Le brut en tête.",
  "lead": {
    "value": "$4,5 milliards",
    "label": "volume HIP-3 sur 24 heures"
  },
  "imageAlt": null,
  "corrections": []
}
---
Sur les 24 heures précédant le 3 novembre 2026 à 15:35 UTC, les 167 marchés HIP-3 d’Hyperliquid ont échangé environ $4,5 milliards. Sur la même période, les perpétuels principaux d’Hyperliquid ont échangé environ $6,0 milliards : HIP-3 a donc représenté 43% de tout le volume des perpétuels de la plateforme.

```figures
$4,5 milliards | volume HIP-3 sur 24 heures
43% | de tout le volume des perpétuels sur Hyperliquid
$4,4 milliards | intérêt ouvert HIP-3
```

## Le pétrole a mené la journée

Le marché HIP-3 le plus actif a été le pétrole brut (WTI), avec environ $580 millions échangés. Le Brent a suivi avec environ $470 millions, puis le perpétuel sur indice `XYZ100` avec environ $380 millions. Plus bas dans le classement, l’argent métal a échangé environ $190 millions.

Ces marchés sont des contrats perpétuels sur des actions, des indices, des matières premières et des devises, déployés par des builders dans le cadre de HIP-3. Ils s’échangent en continu, jour et nuit. Tant que les Bourses qui cotent les sous-jacents sont fermées, le prix vient du carnet d’ordres et peut s’écarter du cours d’ouverture du sous-jacent.

## Méthode

- **Source.** L’API publique d’Hyperliquid : la liste des DEX HIP-3, puis la journée de chaque marché via `metaAndAssetCtxs`.
- **Heure.** Une seule lecture, le 3 novembre 2026 à 15:35 UTC. Le volume est celui des 24 heures glissantes que donne l’API à ce moment-là.
- **Volume.** Notionnel, en dollars. L’intérêt ouvert est valorisé au prix de marque de chaque marché.
- **Arrondi.** Deux chiffres significatifs.

```details Ce que les chiffres ne disent pas
Une période glissante de 24 heures n’est pas une journée calendaire, et une seule lecture ne fait pas une tendance : à une autre heure, les chiffres sont autres.

Le volume n’est pas l’intérêt ouvert, et ni l’un ni l’autre ne dit où iront les prix.
```
