/**
 * Words of a results card, in French («vous»): what an account — or one of RXN's algorithms in it, or an agent —
 * did over a period, from Hyperliquid's fills and funding, drawn in the browser, posted on X and kept on its own page
 * rxn.gg/s/<id>. `{pct}`, `{usd}`, `{rate}` and `{days}` are figures already written. Honest words only: every fee as
 * charged, no promise of money. Past results say nothing of the next. A narrow no-break space before « : ; ».
 */
const results = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: written so. */
  card: {
    practice: 'Mode démo · sans argent réel',
    tagline: 'Tous les marchés. Un seul terminal.',
    // Across a practice card. Capitals.
    stamp: 'DÉMO',
    // Whose results. Capitals.
    scope: '{scope, select, grid {BOT DE GRID} twap {TWAP} chase {CHASE} scale {ORDRES ÉCHELONNÉS} agent {AGENT} other {COMPTE}}',
    // The span. Capitals.
    since: 'DEPUIS LE {day}',
    period: '{period, select, 24h {24 HEURES} 7d {7 JOURS} 30d {30 JOURS} weeks {{weeks, plural, one {DERNIÈRE SEMAINE} many {# DERNIÈRES SEMAINES} other {# DERNIÈRES SEMAINES}}} other {DEPUIS LE DÉBUT}}',
    // Under the large figure: what it is. « · » between the parts.
    caption: '{practice, select, yes {Démo · } other {}}{kind, select, usd {PnL net} account {Rendement sur la valeur du compte} balance {Rendement sur le solde} budget {Rendement sur le budget engagé} other {PnL net sur le volume}} · {funding, select, yes {après frais et funding} part {après frais, funding partiel} other {après frais, hors funding}}',
    // With dollars shown, the return beside them.
    second: '{pct} {kind, select, account {sur la valeur du compte} balance {sur le solde} other {sur le budget engagé}}',
    // The figures (drawn in capitals).
    volume: 'Volume',
    fees: 'Frais',
    feeRate: 'Frais / volume',
    funding: 'Funding',
    count: '{unit, select, trades {Trades} other {Clôtures}}',
    winRate: '{unit, select, trades {Trades gagnants} other {Clôtures gagnantes}}',
    drawdown: 'Drawdown · réalisé',
    open: '{n, plural, one {Position ouverte} many {# positions ouvertes} other {# positions ouvertes}}',
    fills: 'Exécutions',
    closedOnly: 'Positions clôturées uniquement',
    // The foot: where the figures come from, and the days.
    source: '{kind, select, practice {Compte démo · prix en direct} agent {Relevés de ses exécutions Hyperliquid} algo {Exécutions Hyperliquid de ses ordres} other {Exécutions et funding Hyperliquid}} · {days}',
  },
  /** The words of the post on X: what the period did and what each number is of. */
  post: {
    practice: 'Compte démo, sans argent réel.',
    who: '{scope, select, account {Mon compte RXN} grid {Mon bot de grid sur RXN} twap {Mes TWAP sur RXN} chase {Mes ordres chase sur RXN} scale {Mes ordres échelonnés sur RXN} other {L’agent {name} sur RXN}}',
    period: '{period, select, 24h {sur les dernières 24 heures} 7d {sur les 7 derniers jours} 30d {sur les 30 derniers jours} weeks {{weeks, plural, one {sur la dernière semaine} many {sur les # dernières semaines} other {sur les # dernières semaines}}} other {depuis le début}}',
    head: '{who}, {period} : {result} {kind, select, usd {net} account {sur la valeur du compte} balance {sur le solde} budget {sur le budget engagé} other {net sur le volume}}, {funding, select, yes {après frais et funding} part {après frais, funding partiel} other {après frais, hors funding}}.',
    since: 'depuis le {day}',
    open: '{n, plural, one {# position encore ouverte n’y figure pas.} many {# positions encore ouvertes n’y figurent pas.} other {# positions encore ouvertes n’y figurent pas.}}',
    past: 'Les résultats passés ne disent rien de la suite.',
    volume: '{usd} de volume',
    feesUsd: '{usd} de frais',
    feeRate: 'frais de {rate} du volume',
    count: '{count} {unit, select, trades {trades} other {clôtures}}{has, select, yes {, {win} {unit, select, trades {gagnants} other {gagnantes}}} other {}}',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters. `{period}` is «7 jours».
    title: '{practice, select, yes {Démo · } other {}}{who} · {period} {figure} · RXN',
    who: '{scope, select, account {Compte} grid {Bot de grid} twap {TWAP} chase {Chase} scale {Échelle} other {Agent {name}}}',
    periodShort: '{period, select, 24h {24 h} 7d {7 jours} 30d {30 jours} weeks {{weeks, plural, one {dernière semaine} many {# dernières semaines} other {# dernières semaines}}} other {depuis le début}}',
    since: 'depuis le {day}',
    // `{caption}` is the card's caption with its first « · » as a comma.
    description: '{caption}. {where}, {days}. {tagline}',
    where: '{kind, select, practice {Compte démo, prix en direct, sans argent réel} agent {Relevés hebdomadaires de ses exécutions Hyperliquid} algo {Exécutions Hyperliquid de ses propres ordres} other {Exécutions et funding Hyperliquid}}',
    // For a reader who cannot see the picture.
    alt: 'Carte de résultats RXN : {practice, select, yes {démo, } other {}}{who}, {period}, {figure} — {caption}.',
    trade: 'Ouvrir le terminal',
    agent: 'Voir {name} sur RXN',
    notePractice: 'Un compte démo : prix en direct, sans argent réel.',
    noteLive: 'Une carte qu’un trader a générée dans RXN à partir des exécutions et du funding de son propre compte.',
    noteAgent: 'Générée à partir des relevés hebdomadaires de l’agent, lus sur Hyperliquid.',
    noteRest: 'RXN l’affiche telle qu’elle a été partagée. Tous les frais y figurent tels qu’ils ont été prélevés. Les résultats passés ne disent rien de la suite.',
    noteRestPractice: 'RXN l’affiche telle qu’elle a été partagée. Les frais sont comptés comme RXN les prélèverait. Les résultats passés ne disent rien de la suite.',
    noteEarn: 'La personne qui a partagé ce lien peut recevoir une part des frais de RXN payés par les traders qui arrivent par lui.',
  },
  /** «Results» and its window: in the terminal, on Portfolio, on an agent's page, in practice. */
  dialog: {
    open: 'Résultats',
    openLabel: 'Partager vos résultats sur une période',
    title: 'Partager les résultats',
    period: 'Période',
    // The dialog's switch.
    periodTab: '{period, select, 24h {24h} 7d {7J} 30d {30J} weeks {{weeks}S} other {Tout}}',
    scope: 'Périmètre',
    scopeTab: '{scope, select, grid {Grid} twap {TWAP} chase {Chase} scale {Échelle} agent {Agent} other {Compte}}',
    reading: 'Lecture des exécutions et du funding sur Hyperliquid…',
    failed: 'Hyperliquid n’a pas répondu. Réessayez dans une minute.',
    retry: 'Réessayer',
    empty: 'Aucune exécution sur cette période.',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Générée dans votre navigateur à partir {kind, select, practice {de votre journal démo} agent {des relevés hebdomadaires de l’agent} other {des exécutions et du funding de votre compte sur Hyperliquid}}. « Publier sur X » place la carte large sur un lien qui lui est propre, rxn.gg/s/… : seule cette image, avec ce qu’elle montre, parvient à RXN, jamais votre adresse.',
    aboutFees: 'Les frais sont tous ceux des exécutions, ceux d’Hyperliquid et ceux de RXN réunis, tels qu’ils ont été prélevés.',
    aboutNet: 'Le PnL net est le PnL réalisé des exécutions de la période, moins tous les frais{funding, select, yes {, plus le funding reçu et moins le funding payé} other {}}. Les positions ouvertes n’y sont pas comptées.',
    aboutAlgo: 'La carte d’un algorithme compte les exécutions de ses propres ordres. Le funding est payé sur toute la position, pas sur les ordres d’un seul bot : il n’est donc pas réparti.',
    aboutBase: '{kind, select, account {Sans dollars, le rendement est rapporté à la valeur moyenne de votre compte sur la période, telle que la publie Hyperliquid.} balance {Sans dollars, le rendement est rapporté au solde démo du début de la période.} budget {Sans dollars, le rendement est rapporté au budget moyen engagé par l’agent.} other {Sans dollars, le résultat est rapporté au volume tradé.}}',
    aboutRound: 'Chaque chiffre est arrondi du côté défavorable : gains et volume vers le bas ; pertes, frais et drawdown vers le haut.',
    aboutTrades: 'Les trades comptent les positions ouvertes depuis zéro, revenues à zéro et clôturées dans la période ; une position ouverte avant les exécutions lues est exclue. Le drawdown max est la plus forte baisse du PnL net cumulé, exécution par exécution.',
    aboutPartner: 'Le lien contient votre code de parrainage : les traders qui arrivent par lui sont vos filleuls.',
    aboutPublic: 'Hyperliquid publie les exécutions avec leurs comptes : des montants exacts en dollars peuvent être rapprochés de votre adresse. Ne publiez que ce que vous acceptez de voir lié à elle.',
    readFrom: 'Hyperliquid fournit les 10 000 dernières exécutions : cette carte commence le {day}.',
    fundingPart: 'Le funding de cette période n’a été lu qu’en partie.',
    tagsSince: 'Les ordres de grid et les TWAP sont distingués depuis le début ; les ordres chase et échelonnés, depuis le 5 novembre 2026.',
  },
};

export default results;
