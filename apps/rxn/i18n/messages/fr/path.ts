import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Parcours démo',
  of: '{n} sur {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Étape {n} sur {total} : {title}',
  close: 'Fermer le parcours démo pour de bon',
  fold: 'Replier le parcours démo',
  folded: 'Parcours démo',
  skip: 'Passer',
  done: 'fait',
  skipped: 'passé',
  steps: {
    trade: 'Trade',
    stop: 'Stop',
    exit: 'Sortie',
    plan: 'Mon plan',
    bot: 'Bot',
  },
  trade: {
    title: 'Votre premier trade',
    do: 'Choisissez un montant, puis Long ou Short.',
    why: 'Avant le clic, le ticket indique votre perte maximale et ce que vous payez.',
    go: 'Ouvrir le ticket',
    glow: 'À lire avant de cliquer',
  },
  stop: {
    title: 'Ne laissez pas une perte grandir',
    do: 'Placez un stop sur votre position.',
    why: 'Il limite la perte près de votre prix ; un marché rapide peut l’exécuter un peu plus mal.',
    at: 'Votre position se clôture à {price}.',
    none: 'Ouvrez d’abord un trade : étape 1.',
    go: 'Placer le stop',
    change: 'Modifier le stop',
    glow: 'Votre stop',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Votre position',
  },
  exit: {
    title: 'Sortir',
    do: 'Clôturez la moitié, puis le reste, sur votre position.',
    why: 'Clôturer la moitié fige une partie du résultat ; le reste demeure ouvert.',
    go: 'Ouvrir ma position',
    glow: 'Clôturer la moitié ou tout',
  },
  plan: {
    title: 'Votre propre plan',
    do: 'Trois lignes avant le prochain trade.',
    why: 'Décidez où vous avez tort avant que le marché ne vous teste.',
    lights: 'Mouvement du prix',
    lightsAbout: 'Où le prix est allé sur 1 heure, 4 heures et une journée. Ce qu’il a fait, pas une prévision.',
    frame: '{frame, select, 1h {1 h} 4h {4 h} other {1 j}}',
    way: '{way, select, up {haussière} down {baissière} flat {latérale} other {non lue}}',
    side: 'Sens',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Pourquoi j’entre',
    whys: {
      trend: 'Tendance',
      level: 'Niveau',
      news: 'Actu',
      other: 'Autre',
    },
    wrong: 'Où j’ai tort',
    take: 'Où je prends',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Ici, Guard ferme au marché ; un saut peut le dépasser.',
    keep: 'Garder le plan',
    kept: 'Plan gardé. Le stop et le take sont sur votre position.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Plan gardé. Le stop est sur votre position.',
    keptNoPosition: 'Plan gardé. Votre prochain trade peut s’en servir.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Ce navigateur n’a pas gardé le plan : il ne vaut que pour cette visite.',
    notKeptOnPosition: 'Le stop et le take sont sur votre position, mais ce navigateur n’a pas gardé le plan.',
    notKeptOnPositionStop: 'Le stop est sur votre position, mais ce navigateur n’a pas gardé le plan.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Les prix ont été alignés sur le pas du marché. Vérifiez-les et appuyez à nouveau.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Suivant',
    change: 'Modifier',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Si le stop est touché, la position perd environ {usd}, frais compris.',
    lossShare: 'Si le stop est touché, un trade perd environ {pct} de sa taille, frais compris.',
    problems: {
      price: 'En attente du prix…',
      wrong: 'Pour un long, le stop va sous le prix ; pour un short, au-dessus.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard ferme la position avant ce stop. Placez le stop plus près du prix.',
      take: 'Pour un long, le take va au-dessus du prix ; pour un short, en dessous.',
    },
  },
  bot: {
    title: 'Confiez-le à un bot',
    do: 'Lancez un bot en démo.',
    doPlanTake: 'Une phrase confie votre plan, avec stop et take, à un bot en démo.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Une phrase confie votre plan, avec son stop, à un bot en démo.',
    why: 'Les bots tournent tant que RXN est ouvert, d’abord sur papier.',
    sentence: 'Bot en une phrase',
    grid: 'Grid dans le ticket',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Ouvrir Bots',
    say: '{side} {coin}, stop à {wrong}',
    sayTake: '{side} {coin}, stop à {wrong}, take à {take}',
    sayTrend: '{side} {coin} quand la tendance va dans le sens, stop à {wrong}',
    sayTrendTake: '{side} {coin} quand la tendance va dans le sens, stop à {wrong}, take à {take}',
    glow: 'Bots en démo',
  },
  end: {
    title: 'Cinq sur cinq',
    line: 'Prêt pour l’argent réel ? Connectez un wallet. Votre compte démo reste.',
    wallet: 'Connecter un wallet',
    learn: 'Comment marche un wallet',
    finish: 'Terminer',
  },
  offer: {
    title: 'Nouveau sur les futures ?',
    line: 'Cinq étapes courtes en démo, avec {amount} d’argent fictif.',
    go: 'Commencer en démo',
    close: 'Plus tard',
  },
} satisfies Messages['path'];

export default path;
