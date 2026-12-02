---
{
  "slug": "hip3-weekend-volume-sep-oct-2026",
  "locale": "fr",
  "of": "4e35aeb9a309aff3",
  "translated": {
    "by": "RXN",
    "at": "2026-11-05T00:33:39Z"
  },
  "title": "HIP-3 a échangé environ $8,9 milliards le week-end, du 7 septembre au 31 octobre",
  "description": "Le samedi et le dimanche, les marchés HIP-3 d’Hyperliquid ont échangé environ $590 millions par jour, contre environ $2,9 milliards en semaine. Estimé d’après les bougies journalières.",
  "lead": {
    "value": "$8,9 milliards",
    "label": "le week-end, du 7 septembre au 31 octobre"
  },
  "imageAlt": null,
  "corrections": []
}
---
Du 7 septembre au 31 octobre 2026, les marchés HIP-3 d’Hyperliquid ont échangé environ $8,9 milliards les samedis et dimanches. Sur 15 jours de week-end, cela représente environ $590 millions par jour. Sur les mêmes semaines, un jour de semaine moyen a échangé environ $2,9 milliards : un jour de week-end a donc porté environ un cinquième du volume d’un jour de semaine.

```figures
$8,9 milliards | le week-end, du 7 septembre au 31 octobre
$590 millions | un jour de week-end moyen
$2,9 milliards | un jour de semaine moyen
```

## Trader quand les Bourses sont fermées

HIP-3 permet aux builders de déployer leurs propres marchés perpétuels sur Hyperliquid, notamment sur des actions, des indices et des matières premières. Ces marchés s’échangent en continu, y compris quand les Bourses qui cotent les sous-jacents sont fermées.

Le week-end, les prix viennent du carnet d’ordres jusqu’à l’ouverture. Ils peuvent s’écarter du cours auquel le sous-jacent ouvre le lundi.

## Méthode

- **Source.** L’API publique d’Hyperliquid : les bougies journalières de chaque marché HIP-3.
- **Marchés.** 166 marchés HIP-3 : ceux qui étaient cotés et actifs au moment de la lecture des bougies, le 2 novembre 2026.
- **Jours.** UTC. Le samedi et le dimanche vont chacun de 00:00 à 24:00 UTC.
- **Volume.** Notionnel, en dollars, estimé à partir des bougies. C’est notre estimation, pas un chiffre officiel.
- **Arrondi.** Deux chiffres significatifs.

```details Ce que les chiffres ne disent pas
Les journées UTC ne correspondent pas aux horaires des Bourses. Les grandes places boursières ferment le vendredi soir et ouvrent le lundi après-midi, heure UTC : une partie des heures de fermeture tombe donc ici sur des jours de semaine.

L’estimation compte les marchés HIP-3 cotés et actifs au moment de la lecture des bougies, quel que soit leur actif. Un marché retiré de la cote avant cette date, ou inactif ce jour-là, n’y figure pas : les totaux peuvent donc être légèrement sous-estimés.

Le volume n’est pas l’intérêt ouvert, et il ne dit rien de l’évolution future des prix.
```
