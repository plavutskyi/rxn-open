---
{
  "slug": "what-a-trade-costs-on-rxn",
  "locale": "fr",
  "of": "ed4bff8af380691b",
  "translated": {
    "by": "RXN",
    "at": "2026-11-05T00:33:39Z"
  },
  "title": "Ce que coûte un trade sur RXN, affiché avant de cliquer",
  "description": "Les frais RXN s’ajoutent à ceux d’Hyperliquid. Le ticket parcourt le carnet d’ordres pour votre taille et affiche le prix total avant votre signature.",
  "lead": {
    "value": "2 pb",
    "label": "frais RXN sur la plupart des marchés"
  },
  "imageAlt": null,
  "corrections": []
}
---
Chaque ordre passé sur RXN part sur Hyperliquid et y est réglé. Il paie les frais d’Hyperliquid, et ceux de RXN en plus. Avant votre signature, le ticket affiche le prix total de l’ordre pour votre taille : son prix d’exécution, son écart au prix médian et les deux frais.

```figures
2 pb | frais RXN sur la plupart des marchés
0,5 pb | sur les marchés HIP-3 en mode croissance
0,045% | frais taker de base d’Hyperliquid, perpétuels principaux
```

## Les deux frais

**Ceux d’Hyperliquid.** Sur ses perpétuels principaux, sa grille tarifaire commence à 0,045% pour un taker et 0,015% pour un maker, et baisse à mesure qu’un compte trade davantage. Les marchés HIP-3 ont leurs propres taux, fixés avec leurs déployeurs. Le ticket applique votre propre taux sur chaque marché.

**Ceux de RXN.** 2 pb (0,02%) sur la crypto et les marchés standard, et 0,5 pb (0,005%) sur les marchés HIP-3 en mode croissance, que leurs déployeurs activent marché par marché. Un ordre limite post-only que vous placez ne paie pas de frais RXN. Un chase ou un ordre échelonné paie 1 pb sur chaque ordre post-only qu’il laisse dans le carnet, ou le taux propre du marché s’il est plus bas.

## Un exemple chiffré

Un ordre au marché de $10 000 sur un perpétuel crypto, au taux de base d’Hyperliquid : ses frais sont de $4,50, et ceux de RXN de $2. Au total, $6,50 avant slippage. Le ticket ajoute ce que l’ordre perdrait dans le carnet en le traversant : le chiffre affiché est donc celui que vous payez à ce moment-là.

## Comment le prix total est calculé

« Tout compris » parcourt le carnet d’ordres en direct, niveau par niveau, pour votre taille : le prix moyen d’exécution, son écart au prix médian, les frais d’Hyperliquid à votre taux et les frais RXN. Un ordre limite qui reste dans le carnet ne compte aucun slippage et paie les frais maker. Quand les 20 niveaux qu’Hyperliquid affiche de chaque côté ne suffisent pas à exécuter la taille, le ticket indique « carnet trop mince » au lieu de deviner.

```details Comment les frais sont approuvés
Votre wallet approuve une seule fois un plafond pour les frais RXN, 5 pb, et Hyperliquid ne prélève jamais plus que ce que vous avez approuvé. Chaque ordre porte ensuite le taux de son marché. Sans cette approbation, les ordres partent sans frais RXN : ils ne sont jamais refusés pour cette raison.

Hyperliquid prélève les frais de builder par ordre, pas par exécution. Un ordre limite qui reste dans le carnet paie les frais RXN même s’il est exécuté en maker ; seul un ordre post-only que vous placez est assuré de n’en payer aucun.
```
