---
{
  "slug": "agents-trade-inside-a-budget",
  "locale": "fr",
  "of": "8c6911cd05f6e3a6",
  "translated": {
    "by": "RXN",
    "at": "2026-11-05T00:33:39Z"
  },
  "title": "Sur RXN, un agent IA trade dans les limites d’un budget que vous signez",
  "description": "Votre agent lit les marchés de RXN et trade depuis votre compte, dans une limite de perte, un plafond de taille et une durée que vous fixez.",
  "lead": {
    "value": "30",
    "label": "jours au maximum, puis vous signez à nouveau"
  },
  "imageAlt": null,
  "corrections": []
}
---
Un agent IA peut lire chaque marché affiché par RXN et trader depuis votre compte Hyperliquid. Il le fait dans des limites que vous signez : combien il peut perdre, combien il peut détenir, sur quels marchés et pendant combien de temps. Sa clé peut trader, mais jamais retirer.

```figures
12 | outils pour lire les marchés, n’importe quel compte et le calendrier
20 | fois la limite de perte : le maximum qu’il peut détenir
30 | jours au maximum, puis vous signez à nouveau
```

## Les limites que vous signez

- **Limite de perte.** Le maximum qu’il peut perdre à partir de votre signature : frais, financement, et ce que chaque position perdrait à son stop. Un gain après une perte ne recharge rien.
- **Taille.** Ses positions ne dépassent jamais 20 fois la limite de perte, aussi serrés que soient ses stops. Une limite de perte de $50 autorise $1 000 de positions.
- **Effet de levier et marchés.** Le levier maximal et les marchés sur lesquels il peut trader, jamais au-delà du maximum propre à chaque marché.
- **Durée.** Jusqu’à 30 jours. Ensuite, vous signez à nouveau.

## Comment il se connecte

Le serveur de RXN tourne sur votre propre ordinateur, à côté de votre agent, et parle MCP. Claude Code, Claude Desktop ou votre propre bot peuvent l’appeler, via stdio ou HTTP, et chaque réponse est en JSON. Ensuite, vous posez vos questions en langage courant, par exemple : « Quels marchés versent le plus de financement aux shorts ? »

Pour le laisser trader, vous approuvez une clé pour l’agent sur la page API d’Hyperliquid. C’est la clé propre de l’agent, pas la clé RXN de votre navigateur, et Hyperliquid l’autorise à trader, mais jamais à retirer.

```details Où en est la fonctionnalité aujourd’hui
Les limites ci-dessus sont celles auxquelles le serveur de RXN soumet un agent, telles que rxn.gg/docs les liste à partir du code.

Un agent peut perdre de l’argent dans ses limites, comme n’importe quel trader. Les contrats perpétuels comportent un risque de perte.
```
