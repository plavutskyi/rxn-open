import type { DocsTranslation } from '../model.ts';

/**
 * rxn.gg/docs in French: each chapter is the English one block for block (`lib/docs/docs.test.mjs`). Words follow
 * the glossary and the interface: « Activer le trading », « Déposer », « Retirer », « Panique »,
 * « Mode démo ». « Vous », French typography (narrow no-break space before ; : ? ! and inside « »). No promise of profit.
 */
const docs: DocsTranslation = {
  intro: {
    title: 'Introduction',
    description: 'RXN : un terminal pro pour chaque marché d’Hyperliquid — crypto, actions, indices, or, pétrole, forex — et votre argent reste sur votre propre compte.',
    lead: 'RXN, un terminal pour tout Hyperliquid — crypto, actions, or, forex — où votre argent reste à vous.',
    blocks: [
      {
        steps: [
          { title: 'Regardez sans wallet', text: 'Marchés, graphiques et carnets sont en direct sur [rxn.gg/trade](/trade).' },
          { title: 'Essayez en mode démo', text: '{practiceBalance} d’argent fictif aux prix en direct, avec le même ticket.' },
          { title: 'Tradez depuis votre compte', text: 'Connectez un wallet, déposez des USDC : RXN envoie vos ordres.' },
        ],
      },
      {
        flow: [
          { title: 'Votre wallet', text: 'Signe dépôts et retraits. Lui seul peut déplacer l’argent.' },
          { title: 'RXN', text: 'Envoie vos ordres avec une clé qui trade et ne peut jamais retirer.' },
          { title: 'Votre compte Hyperliquid', text: 'Garde votre argent et vos positions, sur la blockchain.' },
        ],
        caption: 'RXN ne reçoit jamais votre argent : il reste sur votre propre compte Hyperliquid.',
      },
      { h2: 'Ce qu’est RXN', id: 'what' },
      { p: 'Un seul écran pour le graphique, le carnet, le ticket et vos positions, plus ce que RXN ajoute à Hyperliquid.' },
      {
        shot: 'desk',
        caption: 'Le terminal sur un écran : le graphique, le carnet d’ordres, le ticket et vos positions ; ici chaque chiffre est grisé.',
        alt: 'Le terminal RXN en pleine largeur : la barre des sections, le graphique et ses outils, le carnet d’ordres, le ticket avec Long, Short et le montant, et le tableau des positions sous le graphique ; chaque chiffre est une barre grise.',
      },
      {
        more: 'Tout ce que contient RXN',
        body: [
          { p: 'RXN est un site et une application — un terminal — qui envoie vos ordres à Hyperliquid, un exchange décentralisé doté de son propre carnet d’ordres.' },
          { p: 'Vous voyez le graphique, le carnet, le ticket et vos positions sur un seul écran, avec ce que RXN ajoute à Hyperliquid : **Guard** (un stop automatique avant la liquidation), le coût complet d’un trade avant de cliquer, Chase et une vue de scalping, le mode démo aux prix en direct, les prédictions d’autres plateformes via AGG, des agents IA, des bots dans un budget que vous signez, et un bridge cross-chain. Chaque partie de cette documentation indique son état. [Carte du produit](/docs/map).' },
          {
            ul: [
              '**Terminal** — graphique, carnet d’ordres, ticket, positions et un screener de tous les marchés sur [rxn.gg/trade](/trade).',
              '**Marchés** — crypto, actions, indices, pré-IPO, matières premières comme l’or et le pétrole, et forex : tous les marchés listés par Hyperliquid, de ses propres perpétuels aux marchés que d’autres équipes y déploient (HIP-3).',
              '**Protection** — Guard activé par défaut sur toute position qui peut être liquidée, un contrôle du coût avant chaque ordre, une confirmation au-delà de {consentAbove} de levier.',
              '**Outils** — TWAP, Chase, Scale, trailing stops, échelles de TP/SL, raccourcis clavier et une vue de scalping. [Outils](/docs/tools).',
              '**Automatisation** — des bots et un pilote automatique qui tradent dans un budget de perte que vous signez. [Automatisation et bots](/docs/automation).',
              '**Prédictions** — les marchés d’issues d’Hyperliquid (HIP-4) et, via AGG, Polymarket et d’autres, {aggViewOnly} en consultation seule. [Prédictions](/docs/predictions).',
              '**Agents** — des agents IA qui tradent sur votre compte dans un budget que vous signez, et un serveur MCP pour votre propre agent (accès anticipé). [Agents](/docs/agents), [Pour les développeurs](/docs/developers).',
              '**Entrées et sorties d’argent** — dépôt depuis n’importe quel réseau, retrait vers n’importe quel réseau, swap et bridge sur [rxn.gg/bridge](/bridge). [Compte et argent](/docs/account).',
              '**Saison** — points, classements et parrainage. [Saison et parrainage](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'À qui s’adresse RXN', id: 'who' },
      { p: 'Aux débutants en perpétuels, aux traders actifs et aux scalpers, et à ceux qui créent des bots et des agents IA.' },
      {
        more: 'Ce que chacun y trouve',
        body: [
          {
            ul: [
              '**Débutants en perpétuels** — essayez tout avec {practiceBalance} d’argent fictif aux prix en direct, où, à 1× en marge isolée, vous perdez au plus ce que vous engagez ; le ticket affiche votre coût avant de cliquer ; par défaut, Guard est actif dès le premier trade sur toute position qui peut être liquidée.',
              '**Traders actifs et scalpers** — une vue de scalping avec le carnet au tick d’Hyperliquid, des raccourcis clavier, Chase et le trading en un clic.',
              '**Traders d’actions et de matières premières** — les actions et indices US, l’or et le pétrole continuent de se négocier la nuit et le week-end, quand leurs bourses d’origine sont fermées.',
              '**Développeurs** — un serveur MCP (accès anticipé) et des liens qui ouvrent un ticket prérempli, pour votre propre bot ou agent IA. [Pour les développeurs](/docs/developers).',
              '**Partenaires** — un lien de parrainage qui vous verse {partnerShare} des frais RXN payés par vos filleuls, et {creatorShare} pour les créateurs d’agents, en gain comme en perte.',
              '**Frais** — comment RXN gagne de l’argent et ce qui est en ligne : [Pour les partenaires](/docs/partners).',
            ],
          },
        ],
      },
      { h2: 'Construit sur Hyperliquid', id: 'hyperliquid' },
      { p: 'Un exchange sur sa propre blockchain, où chaque ordre et tous les frais sont publics. RXN est l’écran placé devant.' },
      {
        more: 'Autres plateformes, marchés d’issues et comment RXN gagne de l’argent',
        body: [
          { p: 'Hyperliquid est un exchange décentralisé qui fait tourner sa propre blockchain avec un carnet d’ordres complet : chaque ordre, exécution, frais et liquidation y est public. RXN est une interface vers cet exchange — il ne tient pas son propre carnet, ne prend pas la contrepartie de vos trades et ne fixe pas les prix.' },
          { p: 'Hyperliquid permet à d’autres équipes d’y déployer des marchés (**HIP-3**) — par exemple, trade[XYZ] liste des actions, des indices et des matières premières US. RXN lit chacune de ces plateformes en direct : un nouveau marché apparaît dans le terminal dès qu’Hyperliquid le liste. Les marchés d’issues d’Hyperliquid (**HIP-4**) sont dans l’onglet Prédictions.' },
          { p: 'RXN se rémunère par le mécanisme d’Hyperliquid, les **frais de builder** : de petits frais sur les ordres envoyés via RXN, versés à l’adresse publique de RXN. Vous approuvez leur plafond une fois dans votre wallet. Sur les bridges, les swaps et les achats AGG, les frais RXN sont des frais d’application affichés dans la cotation. [Frais](/docs/fees).' },
        ],
      },
      { h2: 'Où est votre argent', id: 'money' },
      { p: 'Sur **votre propre compte Hyperliquid**, lié à votre wallet. RXN ne le reçoit jamais et ne peut pas le déplacer.' },
      { note: 'Si rxn.gg tombe en panne, vos positions restent sur Hyperliquid : gérez-les sur app.hyperliquid.xyz.', tone: 'info' },
      {
        more: 'La clé, et la seule exception',
        body: [
          { p: 'Votre argent est sur votre propre compte Hyperliquid, qui appartient à l’adresse de votre wallet. Seule exception : les prédictions via AGG, dont l’argent se trouve sur votre compte AGG, ouvert avec le même wallet. [Prédictions](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Votre argent est sur votre propre compte Hyperliquid, qui appartient à l’adresse de votre wallet. Les prédictions via AGG se paient aussi depuis ce compte ou votre wallet. L’argent déjà sur un ancien solde AGG est dépensé en premier, tant qu’il couvre l’opération. [Prédictions](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'Pour trader, vous confiez à RXN une **clé** qu’Hyperliquid autorise à placer, modifier et annuler des ordres — et à laquelle il refuse tout retrait ou transfert. La clé reste scellée dans votre navigateur, pour {keyDays} jours, et vous pouvez la désactiver à tout moment. [Sécurité et risques](/docs/security#key).' },
        ],
      },
      { h2: 'Pour vous repérer', id: 'map' },
      { p: 'Chaque fonction de RXN, ce qui marche déjà et ce qui est en construction, figure sur la [carte du produit](/docs/map).' },
      {
        cards: [
          { title: 'Premiers pas', text: 'Du premier coup d’œil au premier trade.', href: '/docs/start' },
          { title: 'Compte et argent', text: 'Dépôt, retrait, bridge et swap.', href: '/docs/account' },
          { title: 'Trading', text: 'Ordres, levier, liquidation et Guard.', href: '/docs/trading' },
          { title: 'Frais', text: 'Tous les frais, avec des exemples en dollars.', href: '/docs/fees' },
          { title: 'Sécurité et risques', text: 'Ce que RXN peut et ne peut jamais faire.', href: '/docs/security' },
          { title: 'FAQ et glossaire', text: 'Réponses courtes et tous les termes.', href: '/docs/faq' },
        ],
      },
      { note: 'Le levier peut vite vous coûter votre marge, et plus en marge croisée. RXN est un logiciel, pas un conseil.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Carte du produit',
    description: 'Chaque fonction de RXN avec son état — en ligne, accès anticipé, en démo, en construction ou prévue — et un lien vers sa description complète.',
    lead: 'Tout ce que RXN est et sera, chaque fonction avec son état et un lien vers sa description complète.',
    blocks: [
      { note: 'Les plans peuvent changer. Aucune date ici : chaque état est lu sur le site où cette page est intégrée.', tone: 'info' },
      { scheme: 'states', labels: ['En ligne', 'Accès anticipé', 'En démo', 'En construction', 'Prévu'], caption: 'Combien de fonctions se trouvent dans chaque état sur ce site, comptées sur la même liste que la carte ci-dessous.' },
      { h2: 'En ligne', id: 'live' },
      { p: 'Sur rxn.gg aujourd’hui, pour tout le monde.' },
      { map: 'live' },
      { h2: 'Accès anticipé', id: 'early' },
      { p: 'Ouvert aux premiers utilisateurs ; le fonctionnement peut encore changer.' },
      { map: 'early' },
      { h2: 'En démo', id: 'practice' },
      { p: 'Fonctionne en mode démo, avec de l’argent fictif aux prix en direct ; le trading réel viendra ensuite.' },
      { map: 'practice' },
      { h2: 'En construction', id: 'building' },
      { p: 'Code écrit ou en cours, pas encore sur rxn.gg. Chaque partie dit comment cela fonctionnera.' },
      { map: 'building' },
      { h2: 'Prévu', id: 'planned' },
      { p: 'Décrit en entier, pour que vous voyiez où va RXN ; le travail n’a pas commencé.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Premiers pas',
    description: 'Du premier coup d’œil au premier trade sur RXN : mode démo avec {practiceBalance}, connexion d’un wallet, dépôt, activation du trading avec la clé RXN.',
    lead: 'Regardez les marchés sans wallet, essayez sans argent ; quatre étapes mènent à votre premier vrai trade.',
    blocks: [
      {
        steps: [
          { title: 'Entraînez-vous en démo', text: '{practiceBalance} d’argent fictif aux prix en direct, avec les mêmes règles.' },
          { title: 'Connectez, puis déposez', text: 'Un wallet de navigateur ; des USDC de tout réseau sur votre compte Hyperliquid.' },
          { title: 'Activez le trading', text: 'Signez la clé RXN une fois. Par défaut, Guard se place sur toute position qui peut être liquidée.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'Le terminal sur téléphone, en démo : prix en direct, sans wallet et sans argent réel.',
        alt: 'Le terminal RXN sur téléphone en mode démo : le marché, son prix et le graphique.',
      },
      { h2: 'Regarder sans wallet', id: 'look' },
      { p: 'Ouvrez [rxn.gg/trade](/trade) : prix, graphiques, carnet et screener de tous les marchés, en direct et sans wallet.' },
      {
        more: 'Marchés et dispositions',
        body: [{ p: 'Le terminal s’ouvre sur BTC. Choisissez n’importe quel marché dans la recherche ou l’onglet **Marchés** : il liste tous les marchés de toutes les plateformes d’Hyperliquid avec la variation sur une heure et sur un jour, le volume, l’intérêt ouvert (la taille de toutes les positions ouvertes), le funding et le levier maximal. Trois dispositions — **Trading**, **Scalping** et **Analyse** — organisent les blocs selon ce que vous faites ; vous pouvez déplacer, ajouter et détacher des blocs.' }],
      },
      { h2: 'Mode démo', id: 'practice' },
      { p: 'De l’argent fictif aux prix en direct, avec les mêmes règles qu’en réel. [Commencer en mode démo](/trade?practice=1).' },
      { note: 'La démo s’ouvre sur les perpétuels d’Hyperliquid ; pas encore sur les actions, l’or et le pétrole.', tone: 'off' },
      {
        more: 'Exécutions en démo, replay et passage en réel',
        body: [
          { p: 'Les exécutions suivent les règles d’Hyperliquid — le carnet, le slippage, les frais ({hlTaker} taker et {hlMaker} maker, plus les {feeStd} de RXN), le funding toutes les heures et la liquidation. Positions et ordres restent dans ce navigateur quand vous revenez ; ce que le marché a fait en votre absence leur est appliqué comme en temps réel.' },
          {
            ul: [
              '**Ticket** — celui de la démo : le montant en marge, taille ou risque, le mode d’exécution et Réduction seule (au marché en Demo).',
              '**Replay** — rejouez la veille à une vitesse de ×1 à ×60 sur un compte séparé, à côté du compte en direct.',
              '**Grid** — le bot de grid tourne en mode démo. [Grid](/docs/tools#grid).',
              '**Réel / Démo** — l’interrupteur dans l’en-tête. La démo ne s’active que si vous la choisissez : l’interrupteur, un lien de démo ou **Démarrer en mode démo** dans les réglages ; un rechargement garde le mode où vous étiez ; une nouvelle visite s’ouvre en réel, ou en démo avec **Démarrer en mode démo**. Votre compte démo reste dans tous les cas.',
            ],
          },
        ],
      },
      { h2: 'Cinq étapes en démo', id: 'path' },
      { p: 'Nouveau sur les futures ? Cinq étapes courtes en démo vous mènent de deux boutons à un plan qu’un bot peut tenir.' },
      { note: 'Le parcours démo n’est pas encore activé sur ce site.', tone: 'off', when: '!path' },
      {
        more: 'Les cinq étapes',
        body: [
          {
            ol: [
              '**Premier trade** — choisissez un montant, puis **Long** ou **Short**. Avant le clic, le ticket indique votre perte maximale et ce que vous payez.',
              '**Stop** — placez un stop sur votre position et voyez le prix auquel elle se clôture. Guard se tient déjà partout où une position peut être liquidée, avant la liquidation.',
              '**Sortie** — clôturez la moitié, puis le reste. Clôturer la moitié fige une partie du résultat ; le reste demeure ouvert.',
              '**Plan** — trois lignes : pourquoi vous entrez, où vous avez tort et, si vous voulez, où vous prenez.',
              '**Bot** — lancez un bot en démo : un bot en une phrase reprend votre plan avec son stop, et son take s’il en a un ; un grid se lance dans le ticket ; sur un téléphone, dans Bots. Les bots en démo tournent tant que RXN est ouvert. Puis, quand vous êtes prêt, connectez un wallet.',
            ],
          },
          { p: 'Chaque étape éclaire la partie du terminal dont elle parle et se coche quand vous la faites là. **Passer** garde une étape pour plus tard, la rangée de cinq ramène n’importe quelle étape, et la croix ferme le parcours pour de bon. Sur ordinateur, c’est une carte au-dessus du ticket ; sur téléphone, un volet sous le graphique. Il n’apparaît pas sur un appareil où un wallet a déjà été connecté. Tout se joue en argent fictif : sans wallet et sans aucun ordre sur Hyperliquid.' },
          { h3: 'Plan' },
          { p: 'À côté des trois lignes du plan, la tendance sur 1 heure, 4 heures et une journée : ce que le prix a fait, pas une prévision. En dessous, ce que coûte le stop s’il est touché, frais compris.' },
          {
            ul: [
              'Tant que la position n’a pas de stop, « où j’ai tort » part du prix de Guard, juste avant la liquidation, et le suit jusqu’à ce que vous tapiez le vôtre : un nouveau prix quand Guard bouge, un champ vide quand vous coupez Guard.',
              'La ligne sous le champ dit à qui est ce prix. Là, Guard ferme au marché, avant la liquidation, et un prix qui saute peut être exécuté au-delà.',
              'Placez votre propre stop plus près : un stop au-delà du prix de Guard, plus près de la liquidation, n’est pas gardé, car le prix atteint Guard avant lui.',
              '**Garder le plan** pose le stop sur votre position ouverte, et le take seulement si vous en avez donné un.',
            ],
          },
        ],
      },
      { h2: 'Connecter un wallet', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet ou tout wallet de navigateur. Votre compte Hyperliquid est celui de ce wallet.' },
      {
        more: 'Sur téléphone',
        body: [
          { p: 'RXN fonctionne avec les wallets EVM de votre navigateur qui se signalent à la page. Votre compte Hyperliquid est celui de cette adresse de wallet — le même que vous voyez sur app.hyperliquid.xyz.' },
          {
            ul: [
              'Sur téléphone, **Connecter un wallet** propose d’ouvrir la page où vous êtes dans le navigateur de votre application de wallet — MetaMask, Coinbase, Trust ou Bitget en un geste : votre wallet s’y trouve et se connecte comme sur ordinateur.',
              'Pour un autre wallet, copiez-y le lien et collez-le dans le navigateur du wallet. Votre wallet ne fait que signer ; il ne donne jamais sa clé à RXN.',
            ],
          },
        ],
      },
      { h2: 'Déposer', id: 'deposit' },
      { p: 'Ouvrez **Déposer** dans le menu du compte : tout token de tout réseau arrive en USDC. RXN ne prend pas de frais.' },
      {
        more: 'Les voies d’entrée, et de sortie',
        body: [{ p: 'Ouvrez **Déposer** dans le menu du compte ou dans le ticket : un compte sans argent y voit quatre étapes — **Connecter**, **Ajouter des fonds**, **Activer le trading**, **Trader** — avec **Déposer** sur l’étape en cours. Envoyez n’importe quel token depuis n’importe quel réseau et il arrive en USDC sur votre compte Hyperliquid, ou transférez des USDC depuis Arbitrum par le bridge officiel. [Déposer](/docs/account#deposit). Retirez à tout moment depuis le même menu — votre wallet signe. [Retirer](/docs/account#withdraw).' }],
      },
      { h2: 'Activer le trading', id: 'enable' },
      { p: 'Appuyez sur **Activer le trading** et signez la clé RXN, qui trade sans jamais pouvoir retirer, et le plafond des frais.' },
      {
        more: 'Ce que vous signez',
        body: [{ p: 'Vous signez la **clé RXN**, valable {keyDays} jours ({keyDefault} par défaut), et, une seule fois, le plafond des frais RXN ({builderCeiling}). RXN prélève moins que ce plafond : {feeStd} sur la plupart des ordres. [La clé RXN](/docs/security#key).' }, { p: 'Sur un compte standard, une ligne discrète sous le bouton propose aussi **un seul solde** : vos USDC servent alors sur tous les marchés en USDC, et aucun marché n’affiche $0 tant que votre argent est ailleurs. C’est facultatif et signé à part : le trading s’active sans lui. [Compte unifié](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'Votre premier trade', id: 'first' },
      { p: 'Saisissez le montant et appuyez sur **Long** ou **Short**. Un Long à 1× n’a pas de prix de liquidation : aucun stop automatique n’est placé.', when: 'simpleOpens' },
      { p: 'Saisissez le montant et appuyez sur **Long** ou **Short**.', when: '!simpleOpens' },
      {
        more: 'Pas à pas, et comment clôturer',
        body: [
          { p: 'Sur un nouvel appareil, [le ticket simple](/docs/trading#simple) s’ouvre en premier : un montant et deux boutons, à 1× en marge isolée. Sur un Short, Guard ferme la position avant la liquidation, mais un prix qui saute — à une ouverture, sur une nouvelle — peut le dépasser. **Avancé** ouvre le ticket complet, pas à pas :', when: 'simpleOpens' },
          {
            ol: [
              'Choisissez un marché, puis **Long** (vous gagnez si le prix monte) ou **Short** (vous gagnez s’il baisse).',
              'Saisissez **votre argent** en USDC — la marge ; dessous, dans le même cadre, la position qu’il ouvre à votre levier et ses jetons. Le menu au bout du champ prend à la place la **taille de la position** ou les **jetons**.',
              'Réglez le **levier** en tête du ticket ({defaultLeverage} sauf choix contraire ; jusqu’au maximum du marché sur Hyperliquid, avec une confirmation au-delà de {consentAbove}), et **Isolée** ou **Croisée** à côté.',
              'Lisez la ligne au-dessus du bouton : le prix de liquidation et les frais complets ; le reste sous **Détails**.',
              'Appuyez sur le bouton : il indique votre argent et la position qu’il ouvre. Pour un ordre placé depuis le graphique, une **vérification** s’affiche d’abord. Votre position apparaît en dessous ; si elle peut être liquidée, Guard s’y place par défaut.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Choisissez un marché, puis **Long** (vous gagnez si le prix monte) ou **Short** (vous gagnez s’il baisse).',
              'Saisissez la **marge** en USDC — l’argent que vous engagez —, ou passez à la taille en unités de l’actif, ou au **Risque** : le maximum que vous acceptez de perdre à votre stop.',
              'Réglez le **levier** ({defaultLeverage} sauf choix contraire ; jusqu’au maximum du marché sur Hyperliquid, avec une confirmation au-delà de {consentAbove}).',
              'Lisez la ligne au-dessus du bouton : prix de liquidation, coût, ce que vous perdez au stop.',
              'Appuyez sur le bouton. Pour un ordre placé depuis le graphique, une **vérification** s’affiche d’abord. Votre position apparaît en dessous ; si elle peut être liquidée, Guard s’y place par défaut.',
            ],
            when: '!ticket2',
          },
          { p: 'Pour clôturer, appuyez sur **Clôturer** sur la position (ou la moitié, ou une part). **Panique** clôture toutes les positions et annule tous les ordres après une confirmation. [Trading](/docs/trading).' },
        ],
      },
      { h2: 'Les interrupteurs du ticket', id: 'switches' },
      { p: 'Long ou Short et le montant ; dans **Plus d’options**, le type d’ordre et des interrupteurs éteints : TP, SL, break-even, trailing, DCA.' },
      {
        more: 'Ce que fait chaque interrupteur',
        body: [
          {
            ul: [
              '**Montant** — votre propre argent, la marge ; dessous, dans le même cadre, la position qu’il ouvre à votre levier et ses jetons. Le menu de l’unité accepte à la place la taille de la position ou des jetons — le trade reste le même — et retient votre choix sur cet appareil. 25 · 50 · 75 · 100% sont des parts de votre argent disponible.',
              '**Le « i » à côté du montant** — rappelle que le montant est votre propre argent et que la position vaut le montant × votre levier.',
              '**Take profit** — un prix ou un pourcentage depuis votre entrée ; jusqu’à 5 cibles, chacune clôturant une part égale de ce que cet ordre exécute, placées à côté de vos autres sorties une fois l’ordre exécuté : aucune des vôtres n’est retirée. Plusieurs objectifs partent avec Marché ou Limite ; une entrée Stop porte un seul take profit.',
              '**Stop loss** — un prix ou un pourcentage depuis votre entrée ; il part avec l’ordre. Activé sans prix, l’ordre attend que vous en saisissiez un.',
              '**Stop au break-even** — quand le profit de ce trade atteint votre pourcentage, son propre stop passe à son entrée plus les deux frais ; il faut un stop loss. C’est la page qui le déplace : cela fonctionne tant que la page est ouverte.',
              '**Trailing stop** — celui d’Hyperliquid, placé sur ce que cet ordre a exécuté une fois exécuté ; sans frais RXN. Dans Plus, **Trailing stop** en place un sur une position que vous tenez déjà.',
              '**Ordres DCA** — 2 à 10 ordres post-only espacés d’un pas, du côté perdant de votre entrée, chacun égal au précédent multiplié par votre multiplicateur, posés comme une Échelle. Chacun porte votre take profit et votre stop à sa taille, le stop au-delà du dernier ; l’entrée et tous les ordres DCA sont vérifiés selon vos règles et votre marge libre avant tout envoi. Avec DCA : un take profit et un stop. Leurs exécutions paient {feeAlgo} à RXN. La perte au stop, le maximum que vous pouvez perdre, le prix de liquidation et Guard comptent toute la position, chaque ordre DCA exécuté.',
              '**Réduction seule** — l’ordre ne peut que réduire votre position ; son montant est la taille de la position, en dollars ou en jetons.',
            ],
          },
          { p: 'Avant le bouton : une ligne avec le prix de liquidation et les frais complets, ceux de Hyperliquid et de RXN, le reste sous Détails ; le bouton dit les deux chiffres, votre argent et la position. À côté de Marché et Limite, Plus réunit Échelle, TWAP, Chase et Stop. Ce qui attend une exécution est posé sur l’exécution de cet ordre-là : si la position se ferme avant — par son stop, son take profit ou votre main —, rien n’est posé sur une position ouverte ensuite.' },
        ],
      },
      { h2: 'TWAP et stop suiveur par RXN', id: 'own-algos' },
      { p: 'TWAP et stop suiveur peuvent tourner sur RXN au lieu de la plateforme : chaque partie est un ordre ordinaire avec les frais de RXN. Fonctionne tant que cet onglet est ouvert.' },
      { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'Comment RXN les exécute',
        body: [{ p: 'Choisissez RXN dans TWAP ou stop suiveur sur le ticket. Un TWAP est découpé en parties sur sa durée : chaque partie s’exécute aussitôt, sans s’éloigner du milieu du carnet au-delà de votre limite de prix ; ce qu’une partie n’a pas rempli passe aux suivantes, et l’exécution s’arrête à votre limite de perte.' }, { p: 'Un stop suiveur est un stop ordinaire que RXN remonte derrière le meilleur prix (le descend pour une position courte) : le nouveau stop est placé avant que l’ancien ne soit retiré.' }, { p: 'Chaque ordre paie à RXN {feeStd} ({feeGrowth} sur un marché HIP-3 en mode croissance), comme un ordre passé à la main, et vos limites le contrôlent comme tout ordre. Fermez l’onglet : le TWAP s’arrête et le dernier stop reste où il est. « Plateforme » les exécute sur Hyperliquid elle-même, sans frais RXN.' }, { p: 'Un TWAP s’arrête aussi quand cet onglet ne peut pas le mener pendant deux minutes (un ordinateur en veille), quand RXN met le trading en pause, ou sur Panic dans n’importe quel onglet de ce navigateur. Un ordre dont la réponse s’est perdue est recherché par son id avant tout nouvel envoi. Si l’on ne peut pas savoir ce qu’il a fait en une minute et demie environ, l’exécution s’arrête et le dit : elle n’envoie jamais une part à côté d’une autre qui a pu être exécutée.' }, { p: 'Chaque ordre porte une expiration selon l’horloge d’Hyperliquid : un ordre bloqué en route est refusé, jamais exécuté en retard. Les parts gardent leurs horaires aussi dans un onglet en arrière-plan. Un stop suiveur qui se termine retire d’abord son stop en trop ; s’il ne peut pas, il dit que le stop est toujours là.' }],
      },
      { h2: 'Où RXN fonctionne', id: 'apps' },
      { p: 'Aujourd’hui dans tout navigateur, en application web et en version téléphone ; Windows et le bot Telegram en accès anticipé, Android en construction.', when: 'monitor' },
      { p: 'Aujourd’hui dans tout navigateur, en application web et en version téléphone ; Windows en accès anticipé, Android et le bot Telegram en construction.', when: '!monitor' },
      {
        more: 'Chaque application et son état',
        body: [{ p: 'rxn.gg fonctionne dans tout navigateur, sur ordinateur ou sur téléphone, et s’installe en application web depuis [rxn.gg/apps](/apps). La version téléphone, l’application Android pour Seeker, l’application Windows et le bot Telegram sont décrits, chacun avec son état, dans [Téléphone et applications](/docs/apps).' }],
      },
      { h2: 'Aujourd’hui', id: 'today' },
      { p: 'rxn.gg/today : quoi regarder aujourd’hui, et votre liste du jour.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!today' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Le marché en une ligne** — BTC et sa variation, la part des marchés en hausse, et le funding le plus fort avec le côté qui le paie. Quand la plupart des marchés montent et que BTC ne baisse pas (ou l’inverse), le marché a une direction ; sinon, il dit qu’il n’y en a pas — soyez sélectif aujourd’hui.',
              '**Événements** — les publications américaines sur l’inflation, l’emploi et la Fed, les rapports sur le brut et les résultats d’entreprises d’aujourd’hui et de demain, selon votre propre calendrier : une heure là où le calendrier en a une, sinon avant l’ouverture aux États-Unis, après la clôture ou seulement le jour.',
              '**À regarder aujourd’hui** — trois à cinq marchés parmi crypto, actions, indices et matières premières, classés selon le score d’activité du détecteur (volume, mouvement, funding, intérêt ouvert, niveaux), avec quelques points de plus pour un marché qui a son propre événement aujourd’hui et jusqu’à deux places gardées pour une action, un indice ou une matière première en jeu.',
              '**Pourquoi, et où ça se rompt** — une raison simple, les 24 dernières heures en courbe, et où la situation prend fin : au-delà du bord éloigné d’un niveau, ou du plus bas (plus haut) sur quatre heures après un grand mouvement — jamais plus près que le bruit du marché. Sans direction : la fourchette sur quatre heures.',
              'Ce n’est pas un signal d’achat ou de vente : **Détails** montre les chiffres derrière.',
              '**La lecture reste figée** — elle est prise une fois les marchés chargés ; prix, raisons et graphiques restent en direct, et les marchés ne bougent pas tant que vous n’appuyez pas sur **Relire**.',
              '**Liste du jour** — un à trois marchés, gardés sur cet appareil : épinglés avec une ★ dans le terminal et dans la vue Scalping, à un geste du graphique.',
              '**Mes règles du jour** — votre risque par trade, votre limite de perte quotidienne et Seulement avec un plan, tels que vous les avez fixés dans Mes règles ; **Modifier** ouvre le même écran. Rien de nouveau n’est imposé ici.',
              '**Gratuit** — sans abonnement ; les données sont celles d’Hyperliquid.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Compte et argent',
    description: 'Dépôt depuis tout réseau ou depuis Arbitrum, retrait vers tout réseau, le compte unifié Hyperliquid, et swaps et bridges sur rxn.gg/bridge avec leurs frais.',
    lead: 'Votre compte est votre compte Hyperliquid : RXN aide à le remplir et à le vider, sans jamais détenir l’argent.',
    blocks: [
      {
        steps: [
          { title: 'Déposez', text: 'Tout token de tout réseau arrive en USDC. RXN ne prend pas de frais.' },
          { title: 'Tradez', text: 'Ces USDC sont votre marge. Le ticket indique ce qui est disponible.' },
          { title: 'Retirez', text: 'Vers tout réseau, à tout moment. Votre wallet signe, jamais la clé RXN.' },
        ],
      },
      {
        flow: [
          { title: 'Tout réseau, tout token', text: 'Solana, Ethereum, Base, Arbitrum et bien d’autres.' },
          { title: 'Relay ou Arbitrum', text: 'Une route que vous voyez en entier avant de signer.' },
          { title: 'Votre compte Hyperliquid', text: 'Des USDC, prêts à servir de marge.' },
        ],
        caption: 'Un dépôt, de bout en bout. Un retrait fait le chemin inverse, signé par votre wallet.',
      },
      { h2: 'Votre compte Hyperliquid', id: 'hl-account' },
      { p: 'Chaque wallet a un compte sur Hyperliquid, et ses USDC sont votre marge. [rxn.gg/portfolio](/portfolio) montre tout.' },
      {
        more: 'Les soldes sur les autres plateformes',
        body: [{ p: 'Sur un compte unifié (la plupart des nouveaux comptes), les mêmes USDC servent aussi de marge aux plateformes HIP-3 qui règlent en USDC, comme trade[XYZ]. Sur un compte standard, chaque plateforme garde son propre solde en USDC : le ticket indique combien se trouve où et le transfère en une seule signature. Une plateforme qui règle dans un autre token exige ce token. Le terminal affiche votre solde, ce qui est libre et ce qui est immobilisé en marge, dans le menu du compte et sur [rxn.gg/portfolio](/portfolio) — chaque solde, position, ordre, trade, paiement de funding, dépôt et retrait, lu directement sur Hyperliquid.' }],
      },
      { h2: 'Compte unifié', id: 'unified' },
      { p: 'La plupart des nouveaux comptes sont unifiés : un solde par token, rien à déplacer entre « spot » et « perpétuels ».' },
      {
        more: 'Comment la marge est comptée',
        body: [{ p: 'Sur un compte **unifié**, il y a un seul solde spot par token, et les USDC qu’il contient servent de marge pour les perpétuels d’Hyperliquid et pour les plateformes HIP-3 qui règlent en USDC. Le disponible correspond au solde moins ce que les positions et ordres ouverts immobilisent. RXN lit le mode de votre compte et compte la marge comme le fait Hyperliquid.' }],
      },
      {
        more: 'Sur un compte standard',
        when: 'trading',
        body: [
          { p: 'Quand le solde propre d’un marché est vide et que vos USDC sont ailleurs, le ticket indique combien se trouve où et les amène en une seule signature. Cela marche sur tous les marchés : actions, indices, or et perpétuels de Hyperliquid.' },
          { ul: ['**Un seul solde** passe tout le compte en unifié : plus rien à transférer ensuite. Hyperliquid le recommande à la plupart des gens et le limite à {unifiedActions} actions par jour, alors restez en standard pour des bots à fort volume. RXN ne le propose jamais à son adresse de builder : Hyperliquid ne paie les frais de builder qu’en standard.', '**Transférer** envoie le montant voulu, ou tout, depuis votre compte principal, le spot ou une autre plateforme vers ce marché. Rien d’autre ne change et RXN ne prend aucuns frais.'] },
          { p: 'Votre wallet signe l’un comme l’autre, et seulement quand vous le demandez. La clé RXN ne signe ni l’un ni l’autre.' },
        ],
      },
      { h2: 'Déposer', id: 'deposit' },
      { p: 'Ouvrez **Déposer** dans le menu du compte : tout token de tout réseau, ou des USDC d’Arbitrum par la voie officielle.' },
      { note: 'Moins de {arbitrumMin} envoyés au bridge d’Hyperliquid sur Arbitrum sont perdus : Hyperliquid ne les crédite pas.', tone: 'warn' },
      { note: 'Le dépôt depuis n’importe quel réseau via Relay n’est pas activé sur ce site.', tone: 'off', when: '!bridge' },
      {
        more: 'Les deux voies, leurs délais et leurs frais',
        body: [
          { scheme: 'money', labels: ['Votre wallet sur Arbitrum', 'Votre compte Hyperliquid', 'Dépôt · dès {arbitrumMin} · ~1 min', 'Retrait · frais {hlWithdrawFee} · ~5 min'], caption: 'La voie officielle dans les deux sens : votre wallet signe chaque opération, les frais de retrait sont ceux de Hyperliquid, et RXN ne prend rien.' },
          { p: 'Avec un wallet connecté, **Déposer** s’ouvre sur une seule carte. De l’argent déjà sur votre compte Hyperliquid : **Trader ici** active le trading, sans dépôt. De l’argent dans votre wallet : RXN lit Arbitrum, Base, Ethereum, Solana et les autres réseaux qu’il dessert, cote le solde le moins cher (USDC d’abord) et propose **Déplacer $100 et trader**, avec le coût, le minimum reçu, le délai et le nombre de signatures affichés avant d’appuyer. Le trading est activé dans le même élan, et le ticket s’ouvre avec l’argent arrivé. Tous les autres moyens sont sous **Autres moyens**.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Voie', 'Depuis', 'Ce qui arrive', 'Délai', 'Frais'],
              rows: [
                ['**Tous réseaux** (Relay)', 'N’importe quel token sur n’importe quel réseau desservi par Relay — Solana, Ethereum, Base, Arbitrum, Robinhood Chain et bien d’autres', 'Des USDC sur votre compte Hyperliquid', 'En général de quelques secondes à quelques minutes', 'RXN 0. Les frais de Relay et du réseau sont affichés avant votre signature'],
                ['**Arbitrum · officiel**', 'Des USDC sur Arbitrum', 'Des USDC sur votre compte Hyperliquid', 'Environ une minute', 'RXN 0. Gas d’Arbitrum en ETH. Au moins {arbitrumMin}'],
              ],
            },
          },
          { p: 'Avec **Tous réseaux**, vous choisissez le réseau et le token, saisissez le montant et signez une fois (deux fois quand un token demande d’abord une approbation). Un solver verse les USDC sur votre compte ; si l’ordre n’est pas exécuté, il est remboursé sur le réseau d’origine. Le premier dépôt sur un nouveau compte Hyperliquid inclut l’activation unique de $1 d’Hyperliquid.', when: 'bridge' },
          { p: 'La fenêtre ne vous laisse pas envoyer moins de {arbitrumMin} au bridge d’Hyperliquid sur Arbitrum.' },
        ],
      },
      {
        more: 'Depuis un exchange, et des cryptos comme le BTC',
        body: [
          { p: 'Depuis un exchange, retirez des USDC vers l’adresse de votre wallet sur Arbitrum (ou un autre réseau), puis déposez comme ci-dessus. N’envoyez jamais depuis un exchange directement au contrat du bridge d’Hyperliquid : Hyperliquid crédite l’expéditeur, et l’expéditeur serait l’exchange.' },
          { p: 'Les BTC, ETH, SOL natifs et d’autres cryptos peuvent aussi arriver via **Unit**, la couche d’actifs d’Hyperliquid, sous forme d’UBTC, UETH, USOL sur le spot. RXN garde cette voie dans son code mais affiche les deux voies ci-dessus, qui vous donnent directement des USDC — la marge.' },
        ],
      },
      { h2: 'E-mail et carte', id: 'email-card' },
      { p: 'Pas de wallet ? **Continuer avec un e-mail** en ouvre un qui est le vôtre, et **Payer par carte** y achète des USDC.' },
      { note: 'La connexion par e-mail et le paiement par carte ne sont pas activés sur ce site.', tone: 'off', when: '!privy' },
      {
        more: 'Comment cela fonctionne et ce que cela coûte',
        body: [
          {
            ul: [
              '**Connexion** — saisissez votre e-mail et les six chiffres reçus, ou utilisez Google. La première fois, un wallet est créé pour vous et reste le même. Dans RXN pour Android, seul l’e-mail est proposé.',
              '**Le wallet est le vôtre** — sa clé est conservée scellée par Privy, jamais par RXN. Il n’a pas de fenêtre propre : seul ce sur quoi vous venez d’appuyer est signé sans bruit — la clé de trading de RXN, les frais de RXN et le transfert de la carte. Tout le reste s’affiche d’abord dans la fenêtre de RXN, avec le montant et le destinataire. **Exporter la clé** dans le compte affiche la clé, et avec elle le wallet s’ouvre dans MetaMask ou Rabby.',
              '**Une seconde étape** — votre e-mail ouvre le wallet : quiconque peut lire votre boîte pourrait donc l’ouvrir aussi. Avant toute sortie d’argent du compte, avant d’activer le trading dans un navigateur et avant d’afficher la clé, RXN demande un code d’une application d’authentification.',
              'RXN vous demande de l’ajouter juste après votre première connexion ; d’ici là, aucun argent n’entre dans le wallet ni ne quitte le compte, et la clé n’est pas affichée. Les retraits vont à une adresse que vous saisissez.',
              '**Paiement par carte** — choisissez un montant et la fenêtre de MoonPay s’ouvre : elle affiche ses propres frais et prend la carte. Au premier paiement, MoonPay vérifie votre identité. Les USDC arrivent dans votre wallet sur Arbitrum en quelques minutes. Là où Meld est aussi proposé, choisissez-le au-dessus du montant pour payer en dollars ou en euros : sa fenêtre fonctionne de la même façon.',
              '**Vers votre compte, sans gas** — à l’arrivée des USDC, un bouton portant le montant les transfère : une signature, et ils sont sur votre compte Hyperliquid en quelques secondes. Rien ne bouge tout seul. Le coût est affiché avant le paiement : environ un cent, ou environ 1,20 $ la première fois, dont le 1 $ que Hyperliquid prélève pour un nouveau compte. RXN ne prend aucuns frais. Le paiement par carte est masqué là où RXN n’est pas proposé ; MoonPay décide des cartes et des pays qu’il sert.',
            ],
          },
        ],
      },
      { h2: 'Retirer', id: 'withdraw' },
      { p: 'Ouvrez **Retirer** à côté de Déposer. Votre wallet signe ; RXN ne peut ni bloquer ni retenir un retrait.' },
      {
        more: 'Les deux voies, leurs délais et leurs frais',
        body: [
          { p: 'La fenêtre indique combien vous pouvez retirer maintenant : ce que les positions et ordres ouverts immobilisent en marge reste en place. Deux onglets :', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Voie', 'Vers', 'Délai', 'Frais'],
              rows: [
                ['**Tous réseaux** (Relay)', 'Tout réseau et tout token desservis par Relay, vers votre propre wallet ou une autre adresse', 'En général de quelques secondes à quelques minutes', 'RXN {bridgeBridge} quand des USDC vont vers des USDC sur un autre réseau, {bridgeSwap} quand le token change. Les frais de Relay et du réseau sont affichés avant votre signature'],
                ['**Arbitrum · officiel**', 'Des USDC sur Arbitrum, vers le même wallet', 'Environ 5 minutes', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Votre wallet signe lui-même le retrait — la clé RXN ne le peut pas. Si le montant dépasse ce qui est libre, la fenêtre indique combien est libre et que clôturer ou réduire une position en libère davantage.', when: 'withdraw' },
          { note: 'Sur un compte unifié, Relay voit les USDC spot comme un actif à part, si bien qu’un retrait d’USDC vers USDC peut être coté au taux d’un swap. La cotation indique les frais RXN avant votre signature.', tone: 'info', when: 'withdraw' },
          { p: 'Vous pouvez aussi toujours retirer sur app.hyperliquid.xyz avec le même wallet.' },
        ],
      },
      { h2: 'Bridge et swap', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) déplace des tokens entre réseaux et vers Hyperliquid, tous frais affichés avant votre signature.', when: 'bridge' },
      { note: 'rxn.gg/bridge n’est pas activé sur ce site.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'Les routes et les frais RXN sur chacune',
        body: [
          { p: 'Swap sur un réseau, bridge d’un réseau à l’autre, dépôt sur votre compte Hyperliquid ou retrait depuis celui-ci, sur les routes de Relay, dans la fenêtre propre à RXN.' },
          {
            table: {
              head: ['Route', 'Exemple', 'Frais RXN', 'Sur {exBridgeSize}'],
              rows: [
                ['Dépôt sur Hyperliquid', 'Tout token → USDC sur votre compte', '0', '$0'],
                ['Bridge — le même token vers un autre réseau', 'USDC sur Base → USDC sur Arbitrum', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Swap — le token change', 'ETH → USDC sur Base ; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'Les frais propres à Relay, les frais de réseau, le gas sur l’autre réseau, l’impact de prix, le coût total et le minimum que vous recevrez sont affichés ligne par ligne avant votre signature. Les réseaux principaux d’abord — Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum — et tous les autres réseaux desservis par Relay via la recherche. **Vos transferts** liste chaque ordre passé par votre wallet sur Relay, ici ou ailleurs : terminé, en cours, échoué ou remboursé.' },
        ],
      },
      {
        more: 'Ce que RXN vérifie avant votre signature',
        body: [
          { p: 'RXN ne croit pas Relay sur parole. Avant que votre wallet ne voie une étape, RXN la décode et refuse toute la route si une étape fait quelque chose qu’il ne sait pas lire :' },
          {
            ul: [
              'une approbation uniquement pour le montant, uniquement vers le contrat suivant ;',
              'un dépôt dans le contrat de dépôt de Relay d’exactement le montant, avec vous comme déposant ;',
              'un swap reconstruit octet par octet : les frais de Relay dans leur plafond, le contrat de swap issu du registre de 0x lui-même, le minimum reçu au moins égal à celui affiché, la sortie vers vous ;',
              'sur Solana, uniquement le programme de Relay ou Jupiter, vous comme seule autorité, pas de frais de plateforme cachés, la sortie vers votre propre compte, des frais de priorité dans la limite de 0,005 SOL ;',
              'depuis Hyperliquid, exactement le montant vers le contrat de dépôt de Relay ;',
              'une adresse Bitcoin vérifiée par sa somme de contrôle ; les contrats de Relay figés dans le code de RXN, jamais repris de la réponse de Relay ;',
              'un impact de prix au-delà de 30% ou un plancher sous 90% de ce que Relay annonce à l’arrivée — refusé.',
            ],
          },
          { p: 'Limites : pas de swaps sur un réseau où 0x n’a pas de route (HyperEVM a des bridges et des dépôts, pas de swaps) ; Bitcoin uniquement comme destination ; Tron, TON et XRP ne sont pas desservis.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'HYPE et USDC entre Elysium, votre compte Hyperliquid et d’autres réseaux sur [rxn.gg/bridge](/bridge), via Relay.', when: 'bridgeElysium' },
      { note: 'Elysium sur rxn.gg/bridge est en construction et n’est pas activé sur ce site.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Pour sortir d’Elysium, vous voyez deux prix avant de signer : une route rapide via Relay et le pont d’Elysium.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'Ce qu’est Elysium, comment en sortir et les frais RXN',
        body: [
          { p: 'Elysium est le L2 de Kinetiq sur Hyperliquid, réseau 99901, avec HYPE comme gas. Le réseau 1339 de Vulcan Forged s’appelle aussi Elysium : c’est un autre réseau.' },
          { p: 'Pour sortir d’Elysium, il y a deux voies, et la cotation montre les deux avant que vous signiez. La rapide est celle de Relay : un solver vous paie tout de suite sur l’autre réseau et prend son prix pour cela — le chiffre de la cotation elle-même, avec une ligne jaune quand il dépasse {elysiumExitWarn}. Une route depuis ou vers Elysium qui vous coûterait plus de {elysiumMaxLoss} n’est pas proposée. Le pont propre à Elysium prend environ {elysiumExitDays} jours, sans frais de rapidité ; RXN ne l’envoie pas pour vous.' },
          { p: 'Les frais RXN sont ceux du bridge : 0 vers votre compte Hyperliquid, {bridgeBridge} quand HYPE ou USDC va vers le même token sur un autre réseau, {bridgeSwap} quand le token change. Un swap sur Elysium passe uniquement par 0x, son contrat lu dans le registre de 0x lui-même sur Elysium ; chaque étape est vérifiée avant votre signature, comme sur tout réseau.' },
        ],
      },
      { h2: 'Gagner', id: 'earn' },
      { p: '[rxn.gg/earn](/earn) : les pools de Hyperliquid — HLP, staking de HYPE, vaults de traders — chacun avec son rendement, son blocage et son risque.', when: 'earn' },
      { note: 'rxn.gg/earn n’est pas encore activé sur ce site.', tone: 'off', when: '!earn' },
      { note: 'Dépôts et staking ouvrent sur RXN après un test sur testnet. D’ici là, le bouton de chaque pool l’ouvre sur Hyperliquid.', tone: 'warn', when: 'earn' },
      {
        more: 'Les pools, leurs blocages et le calcul des chiffres',
        body: [
          {
            ul: [
              '**HLP** — le vault de Hyperliquid elle-même : il fait le marché et reprend les liquidations. Son chiffre, ce sont ses 30 derniers jours tels qu’ils ont été, avec le même rythme sur un an à côté. Vous pouvez retirer 4 jours après votre dernier dépôt. Risque : moyen.',
              '**Staking de HYPE** — soutenez un validateur pour des récompenses en HYPE, au taux que Hyperliquid fixe selon le total en staking, moins la commission du validateur. Votre stake reste en HYPE : sa valeur en dollars suit le prix du HYPE ; sortir prend 1 jour pour le retirer du validateur puis 7 jours dans la file, avec au plus 5 retraits en attente à la fois. Risque : moyen.',
              '**Vaults de traders** — tous les vaults ouverts parmi les plus grands, d’au moins un mois, du plus grand au plus petit ; une perte se voit aussi clairement qu’un gain : les 30 derniers jours de chacun pour un déposant, les 10 % de gains du leader déjà déduits, jamais ramenés à l’année. Vous pouvez retirer 1 jour après votre dernier dépôt. Risque : élevé.',
              '**Un blocage par vault** — chaque nouveau dépôt bloque à nouveau tout le montant dans ce vault.',
            ],
          },
          { p: 'Vos dépôts, ce qu’ils ont rapporté et ce que vous pouvez retirer maintenant sont lus dans les données publiques de Hyperliquid pour l’adresse connectée ; rien n’est signé. Des résultats passés, pas une promesse : un pool peut perdre de l’argent.' },
        ],
      },
    ],
  },

  trading: {
    title: 'Trading',
    description: 'Ordres, le ticket simple, levier jusqu’au maximum du marché, marge, liquidation, Guard, funding, horaires et week-ends sur RXN.',
    lead: 'Un ticket pour chaque marché d’Hyperliquid : coût, prix de liquidation et risque, affichés avant l’envoi.',
    blocks: [
      {
        steps: [
          { title: 'Choisissez un marché et un sens', text: '**Long** gagne si le prix monte, **Short** s’il baisse.' },
          { title: 'Saisissez le montant', text: 'Votre propre argent ; la position qu’il ouvre s’affiche dessous. Le levier démarre à {defaultLeverage}.' },
          { title: 'Lisez la ligne, puis envoyez', text: 'Au-dessus du bouton : le prix de liquidation et les frais ; le reste sous **Détails**.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'Le ticket sur BTC : Long ou Short, votre argent et la ligne au-dessus du bouton.',
        alt: 'Le ticket RXN sur BTC : marge isolée à 5× et l’interrupteur Guard, Long et Short, la tendance sur une heure, quatre heures et un jour, $250 de votre propre argent saisis et dessous, dans le même cadre, la position qu’il ouvre à 5× avec ses jetons, des parts rapides de 25 à 100%, Plus d’options, la ligne avec le prix de liquidation et les frais, part de RXN comprise, et le bouton Long avec votre argent et la position.',
      },
      { h2: 'Horaires et week-ends', id: 'hours' },
      { p: 'Chaque marché se négocie 24 h/24, actions US comprises : leur prix continue de bouger pendant que la bourse de New York est fermée.' },
      { note: 'À l’ouverture, une action peut sauter par-dessus votre stop. Le stop est alors exécuté au prix suivant.', tone: 'warn' },
      {
        more: 'Horaires de la bourse et calendrier des événements',
        body: [
          { p: 'Sur Hyperliquid, les perpétuels se négocient 24 h/24, tous les jours — les actions et indices US aussi, pendant que le New York Stock Exchange est fermé (il est ouvert de 9 h 30 à 16 h, heure de New York, en semaine). Le terminal indique si le NYSE est ouvert, ses jours fériés et ses fermetures anticipées.' },
          { p: 'Le **calendrier** à côté du ticket liste ce qui fait bouger les marchés hors crypto : résultats d’entreprises, inflation US (CPI) et chiffres de l’emploi à 8 h 30 heure de New York, décisions de la Réserve fédérale à 14 h. Avant un événement, le ticket vous prévient et conseille un levier plus faible : {eventEarnings} pendant des résultats, {eventMacro} pendant une publication macro, {eventClosed} pendant une séance fermée. C’est un conseil, pas une prévision.' },
        ],
      },
      { h2: 'Ordres', id: 'orders' },
      { p: '**Marché** s’exécute tout de suite, **Limite** attend à votre prix, **Stop** part quand le prix atteint votre déclencheur.' },
      {
        more: 'Chaque type d’ordre et trois façons de fixer la taille',
        body: [
          {
            table: {
              head: ['Ordre', 'Ce qu’il fait'],
              rows: [
                ['Marché', 'S’exécute tout de suite aux meilleurs prix du carnet, dans la limite de {marketSlippage} autour du milieu de fourchette ; ce qui ne peut pas s’y exécuter est annulé.'],
                ['Limite', 'Attend à votre prix. **GTC** — jusqu’à exécution ou annulation ; **IOC** — exécute ce qu’il peut tout de suite et annule le reste ; **Post-only** — reste uniquement dans le carnet, ne prend jamais (placé par vous, il ne paie rien à RXN).'],
                ['Stop', 'Devient un ordre au marché (ou limite) quand le prix atteint votre déclencheur.'],
                ['TP / SL', 'Take profit et stop loss attachés à l’ordre, pour la partie qui ouvre. Avec une position ouverte sur le marché, le ticket place aussi le TP/SL de la position elle-même — en entier ou par parts, sans nouvel ordre.'],
                ['Réduction seule', 'Ne peut que réduire votre position, jamais l’ouvrir ni la retourner.'],
              ],
            },
          },
          { p: 'À côté de Marché et Limite, **Plus** réunit Échelle, TWAP, Chase, Stop et un trailing stop sur votre position. [Outils](/docs/tools).', when: 'ticket2' },
          { p: '**Algo** réunit Chase, Scale, un trailing stop et TWAP. [Outils](/docs/tools).', when: '!ticket2' },
          { p: 'Vous pouvez dimensionner un ordre de trois façons : **Marge** (les USDC que vous engagez, frais compris), **Taille** (en unités de l’actif) ou **Risque** (ce que vous perdez si votre stop loss s’exécute à son prix — le ticket calcule la taille ; un gap au-delà du stop peut coûter davantage). L’ordre minimal d’Hyperliquid est de {minOrder}.', when: '!ticket2' },
          { p: 'Vous saisissez le montant de trois façons, depuis le menu au bout du champ : **Mon argent** (la marge, les USDC que vous engagez), **Taille de la position** (votre argent multiplié par le levier) ou **Jetons**. 25 · 50 · 75 · 100% sont des parts de votre argent disponible. La taille par **Risque** reste dans le ticket de la démo. L’ordre minimal d’Hyperliquid est de {minOrder}.', when: 'ticket2' },
          { p: 'Sur un marché négocié sur plusieurs plateformes, une ligne sous le montant dit où entrer avec votre taille coûte le moins, la comparaison à côté. [Meilleure plateforme](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'Le ticket simple', id: 'simple' },
      { p: 'Un champ pour le montant et deux boutons : « Acheter NVDA pour $50 », à 1× en marge isolée.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          { p: 'Sur ce site, l’argent réel se trade dans le [nouveau ticket](/docs/start#switches), et le ticket simple s’ouvre en mode démo.', when: 'simpleDemo' },
          { note: 'Le ticket simple n’est pas activé sur ce site.', tone: 'off', when: '!simple' },
          { p: 'Pour un premier trade, le ticket complet en demande trop. Le ticket simple garde un seul champ — combien vous engagez — et deux boutons, **Acheter** et **Vendre** (**Long** et **Short** sur la crypto), sur ordinateur comme sur téléphone.' },
          {
            ul: [
              '**Sous le bouton, trois lignes** — combien vous pouvez perdre, combien vous paierez de frais, et si la bourse d’origine du marché est fermée.',
              '**Prudent par défaut** — levier 1×, marge isolée, un ordre au marché dans le slippage habituel : vous perdez au plus ce que vous engagez, avec les frais d’ouverture.',
              '**Guard seulement là où il y a une liquidation** — Un achat à 1× n’a pas de prix de liquidation : aucun stop automatique n’est placé. Une vente en a un, vers le double du prix d’entrée. Sur une vente, Guard ferme la position avant la liquidation, mais un prix qui saute — à une ouverture, sur une nouvelle — peut le dépasser. Si vous avez désactivé Guard sur ce marché, **Activer** est à un geste.',
              '**Les champs pro à un geste** — type d’ordre, levier, TP/SL et taille en unités ouvrent le ticket complet ; les chiffres sont les mêmes dans les deux.',
              '**Pour qui** — les débutants en perpétuels, et tous ceux qui veulent une action à 1×, comme dans l’application d’un courtier.',
              '**Un téléphone sans wallet** — à la place des deux boutons, d’abord **Essayer en Demo**, puis **Connecter un wallet** dessous ; le montant et ses lignes restent au-dessus.',
            ],
          },
        ],
      },
      { h2: 'Ordre intelligent', id: 'smart' },
      { p: 'Dans l’onglet Marché, trois façons d’exécuter le même ordre — Passif, Équilibré, Immédiat —, chacune avec son prix complet pour votre taille avant d’appuyer.' },
      {
        more: 'Les trois modes et ce que coûte chacun',
        body: [
          {
            table: {
              head: ['Mode', 'Ce qu’il envoie', 'Compromis'],
              rows: [
                ['Passif', 'Un ordre post-only au meilleur bid (au meilleur ask pour vendre)', 'Frais maker de Hyperliquid ; il attend et peut ne jamais s’exécuter si le prix s’éloigne'],
                ['Équilibré', 'Chase : post-only au meilleur prix, qui le suit jusqu’à {chaseCap} d’écart ; après {smartTake} secondes le reste part au marché, jamais au-delà de ce prix', 'Frais maker tant qu’il attend, taker sur ce qu’il prend ; il tourne tant que la page est ouverte'],
                ['Immédiat', 'Un ordre au marché maintenant, à {marketSlippage} au plus du prix médian', 'Exécuté tout de suite ; les frais taker et le glissement'],
              ],
            },
          },
          { p: 'Chaque mode est un bouton avec son prix total en dollars pour la taille saisie et le carnet du moment ; sous celui choisi, une ligne indique la probabilité d’exécution et les frais RXN.' },
          {
            ul: [
              'Derrière le « i » près de « Mode d’exécution » : le prix total en points de base, le prix d’exécution et les frais de Hyperliquid et de RXN pour chaque mode.',
              'Équilibré affiche une fourchette : de tout en attente au meilleur prix à tout pris à la fin sur le même carnet.',
              'Si le carnet est trop mince pour la taille, le bouton le dit au lieu d’un chiffre. Le taux de RXN pour chaque mode est celui des [Frais](/docs/fees).',
            ],
          },
          { p: 'Tant que vous ne choisissez pas, le ticket envoie un ordre au marché, comme toujours ; votre choix reste sur cet appareil. Équilibré est un chase : il ne porte ni TP/SL ni taille par risque ; pour un chase avec votre propre pire prix et votre délai, utilisez Chase dans **Plus d’options**. C’est une comparaison, pas un conseil : le carnet peut bouger avant que l’ordre s’exécute.' },
        ],
      },
      { h2: 'Levier et marge', id: 'leverage' },
      { p: 'Le levier multiplie votre marge : {exMargin} à {exLeverage} tiennent une position de {exSize}, et les gains comme les pertes grossissent d’autant.' },
      { scheme: 'leverage', labels: ['Votre marge · {exMargin}', 'Votre position · {exSize}', 'Levier {exLeverage}'], caption: 'Chaque marché a son propre maximum. Au-delà de {consentAbove}, le ticket vous demande une fois votre accord.' },
      {
        more: 'Marge isolée et marge croisée',
        body: [
          { p: 'RXN propose le maximum propre à chaque marché sur Hyperliquid ; il démarre à {defaultLeverage}, et au-delà de {consentAbove} le ticket vous demande de cocher « J’ai compris » une fois.' },
          { p: 'Dans le ticket, vous saisissez votre propre argent, la marge ; dessous figurent la position qu’il ouvre et ses jetons. Sous la plus petite position de Hyperliquid, {minOrder}, le ticket indique combien de votre argent en ouvre une à votre levier.' },
          {
            ul: [
              '**Isolée** — la position ne risque que sa propre marge. Vous pouvez ajouter ou retirer de la marge avec ±. C’est le mode par défaut.',
              '**Croisée** — la position puise dans tout votre compte ; une position perdante peut emporter le reste du compte avec elle.',
              'Certains marchés HIP-3 sont uniquement en marge isolée. Une position garde le mode avec lequel elle a été ouverte.',
            ],
          },
        ],
      },
      { h2: 'Liquidation', id: 'liquidation' },
      { p: 'Si les pertes ramènent votre marge au niveau de maintien, Hyperliquid clôture la position et la marge est perdue.' },
      {
        more: 'Comment se fixe le prix de liquidation',
        body: [{ p: 'La marge de maintien est la moitié de la marge initiale au levier maximal du marché. Quand les pertes ramènent la marge jusqu’à ce niveau, Hyperliquid clôture la position : c’est la **liquidation**. Le ticket et la position affichent le prix de liquidation ; en marge croisée, c’est une estimation (≈), car il dépend du reste du compte. RXN vous prévient quand une position a parcouru {riskWay} du chemin vers la liquidation.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: '**Guard** est un stop placé par RXN à {guardWay} du chemin vers la liquidation, pour qu’une partie de la marge vous reste.' },
      { scheme: 'guard', labels: ['Entrée', 'Guard · {guardWay} du chemin', 'Liquidation'], caption: 'Le prix baisse, Guard clôture la position sur sa ligne, et vous gardez ce qui reste de la marge.' },
      { note: 'Guard est un ordre stop, pas une garantie : un marché rapide ou une ouverture après un week-end peut passer par-dessus.', tone: 'warn' },
      {
        more: 'Où se place Guard et comment il suit votre position',
        body: [
          { p: 'Quand vous ouvrez une position qui peut être liquidée, RXN place sur Hyperliquid un ordre stop market en réduction seule pour toute la position, à {guardWay} du chemin entre votre entrée et votre prix de liquidation, jamais à moins de {guardRoom} du prix de liquidation. Si le prix saute par-dessus, la position se clôture au prix suivant — ou est liquidée.' },
          {
            ul: [
              'Activé par défaut, sur chaque marché. Désactivez-le pour un marché d’un geste ; votre appareil s’en souvient.',
              'Il suit votre position : quand vous ajoutez de la marge, changez le levier ou la taille, RXN le déplace — tant que RXN est ouvert avec le trading activé.',
              'C’est un ordre sur Hyperliquid : il y reste même si vous fermez RXN.',
              'Son exécution paie les frais RXN d’une clôture ({feeStd} ; {feeGrowth} sur un marché en mode croissance). L’historique la marque « Clôturée par Guard ».',
            ],
          },
        ],
      },
      { h2: 'Limite quotidienne du compte', id: 'day-limit' },
      { p: 'Une seule limite par jour pour tout le compte : perte, volume, levier — pour vous, les algorithmes, les bots et les agents.' },
      {
        more: 'Ce qu’elle bloque et ce qu’elle ne bloque jamais',
        body: [
          {
            ul: [
              '**Vous la fixez une fois** — dans le ticket, pour ce compte sur cet appareil : la perte maximale sur un jour, le volume maximal et le levier maximal. Chaque partie est facultative.',
              '**Un seul décompte** — les trades clôturés, les frais et le funding de chaque exécution depuis minuit sur votre appareil, quel que soit l’auteur : vous, un algorithme, le grid ou votre agent. Une position ouverte compte une fois clôturée.',
              '**Quand elle est atteinte** — rien de nouveau ne s’ouvre avant minuit, ni depuis le ticket, ni par un algorithme, le grid ou un agent. Le ticket dit pourquoi et, avant cela, ce qu’il reste.',
              '**Un Chase ou un grid déjà lancé** — voit la limite atteinte jusqu’à {dayAlgoLag} secondes plus tard qu’un ordre que vous envoyez vous-même.',
              '**Une sortie n’est jamais bloquée** — clôtures, annulations, ordres en réduction seule, stops, Guard et Panique passent toujours. Les ordres déjà placés ne sont pas annulés à votre place.',
              '**Plus stricte tout de suite, plus souple demain** — une limite plus basse s’applique aussitôt ; une plus haute, ou la désactivation, à partir du minuit suivant.',
              '**Votre agent** — le ticket donne une ligne pour sa configuration (`RXN_MCP_DAY_LIMIT`), et `get_mandate` montre ce qu’il reste.',
              '**Ses limites** — c’est une règle de RXN, pas d’Hyperliquid : un ordre passé avec votre wallet dans l’app d’Hyperliquid elle-même ne la voit pas, et un gap peut quand même coûter plus que la limite.',
            ],
          },
        ],
      },
      { h2: 'Funding', id: 'funding' },
      { p: 'Toutes les heures, les longs paient les shorts ou l’inverse. Le ticket montre ce que votre position paierait ou recevrait.' },
      {
        more: 'À quoi sert le funding et quand RXN vous alerte',
        body: [{ p: 'Les perpétuels n’ont pas d’échéance ; à la place, toutes les heures, les longs versent aux shorts, ou les shorts aux longs, un **funding** (taux de financement) qui maintient le perpétuel près du prix de l’actif. Le bloc Funding compare les marchés. RXN vous alerte quand le funding contre votre position atteint {fundingAlert} par heure (environ 88% par an).' }],
      },
      { h2: 'Confirmations et sécurités', id: 'confirm' },
      { p: 'Le ticket refuse un ordre dont le coût prendrait plus de {costShare} de la marge. **Panique** clôture tout après une confirmation.' },
      {
        more: 'Tous les contrôles et réglages',
        body: [
          {
            ul: [
              '**La ligne honnête** — au-dessus du bouton : prix de liquidation, coût, ce que vous perdez au stop, et le coût tout compris du trade.',
              '**Contrôle du coût** — si les frais aller et retour, l’impact de prix et une journée de funding dépassent {costShare} de la marge, le ticket refuse et demande un levier plus faible.',
              '**Vérification** — les ordres préparés sur le graphique ouvrent une vérification avec « Frais · Liq. · En jeu » avant de partir.',
              '**Trading en un clic** — envoie les ordres depuis le graphique, le carnet ou une touche sans vérification, sauf le premier ordre d’un ticket rempli depuis un lien. Se désactive au rechargement.',
              '**Paramètres** (l’engrenage) — demandez une confirmation à chaque ouverture ou clôture, et « Maintenir pour tout clôturer » pour Panique.',
              '**Panique** — clôture toutes les positions, annule tous les ordres et arrête tous les TWAP, après une confirmation.',
              '**Un carnet loin de l’oracle** — si Hyperliquid refuse une clôture au marché parce que le prix est trop loin de son oracle, la même clôture repart en ordre limite reduce-only dans le carnet, pour « Clôturer » sur la ligne, « Panique » et « Tout arrêter et fermer les positions des bots ».',
            ],
          },
          { h3: 'Un carnet loin de l’oracle' },
          { p: 'La ligne dit ce qui reste ouvert jusqu’à son exécution.' },
          {
            ul: [
              'Seulement à moins de 1 % du mark : un carnet plus loin ne reçoit aucun ordre limite, et la ligne dit pourquoi. Une nouvelle clôture remplace l’ordre limite laissé avant : un par position, jamais plus grand qu’elle.',
              'Une copie clôture de la même façon, ses seules pièces. La nouvelle limite est la plus grande des deux : une clôture de 25 % après une clôture totale garde le total, et la ligne indique les deux tailles.',
              'Dans un onglet, deux clôtures sur le même marché passent chacune à leur tour. Entre onglets et fenêtres, chacune relit les ordres juste avant d’envoyer sa limite et n’en place aucune à côté de celle qui est déjà là : l’écart se réduit sans disparaître, et l’indicateur reduce-only de Hyperliquid n’exécute toujours pas plus que la position.',
              'Tant que la limite d’une copie attend dans le carnet, la copie n’envoie aucune clôture au marché sur ce marché : cette limite est d’abord retirée, et la clôture part une fois que Hyperliquid a dit ce qu’elle a exécuté.',
              'Quand aucune limite ne part, « Tout arrêter et clôturer les positions des bots » dit pourquoi : le carnet trop loin du prix de marque, le carnet non lu ou l’ancienne limite non retirée. La veille de nuit de l’agent (MCP) remplace sa propre limite de la même façon.',
              '**Tout arrêter et fermer les positions des bots** laisse dans le carnet la limite d’une copie : c’est la clôture de cette copie, et la ligne dit qu’elle y attend. Si cette limite ne couvre qu’une partie des pièces de la copie, le reste part au marché ; refusé là aussi, une seule nouvelle limite prend sa place pour toutes les pièces de la copie, jamais plus.',
              'Si les ordres ne peuvent pas être lus, rien d’une copie ne part au marché, et la ligne le dit. **Tout arrêter** sans fermer laisse aussi la limite d’une copie dans le carnet, et le dit.',
              'Si la limite d’une copie a quitté le carnet et que ses exécutions ne sont pas encore lues, ces pièces ne partent pas au marché, et la ligne le dit. Une limite que Hyperliquid dit n’avoir jamais placée n’a rien exécuté.',
              'Celle que Hyperliquid dit exécutée, dont les exécutions ne sont pas lues en 10 minutes, compte comme exécutée à son propre prix, et ses frais arrivent quand l’exécution est lue : sans la parole de Hyperliquid, aucune transaction n’est inventée.',
              'Si les ordres ne peuvent pas être relus juste avant l’envoi d’une nouvelle limite, elle part quand même et la ligne le dit. Une clôture bloquée ne retient son marché que 30 secondes au plus.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Marchés',
    description: 'Tous les marchés de RXN — crypto, actions US, indices, pré-IPO, or, pétrole, forex —, le spot, les scénarios de résultats, la meilleure plateforme, paniers et paires.',
    lead: 'Tous les marchés d’Hyperliquid au même endroit, avec des outils pour trader actions, or et forex 24 h/24.',
    blocks: [
      {
        steps: [
          { title: 'Trouvez le marché', text: 'Cherchez par nom, ou parcourez une classe : actions, or, forex, crypto.' },
          { title: 'Comparez ses plateformes', text: 'La même action peut se négocier sur plusieurs plateformes.' },
          { title: 'Consultez le calendrier', text: 'Résultats et séances fermées sont signalés avant votre trade.' },
        ],
      },
      {
        flow: [
          { title: 'Perpétuels d’Hyperliquid', text: 'BTC, ETH, SOL, HYPE et des centaines d’autres.' },
          { title: 'Plateformes d’autres équipes', text: 'Actions, indices, or, pétrole et forex, déployés par d’autres équipes.' },
          { title: 'Une seule liste dans RXN', text: 'Chaque marché avec sa plateforme, sa source de prix et ses horaires.' },
        ],
        caption: 'Un nouveau marché apparaît dans RXN dès qu’Hyperliquid le liste.',
      },
      { h2: 'Tous les marchés', id: 'classes' },
      { p: 'Crypto, actions US, indices, pré-IPO, or, pétrole, forex et taux, de toutes les plateformes d’Hyperliquid, dans une seule liste.' },
      { note: 'Un marché pré-IPO n’a pas de prix de bourse : c’est la source de prix de la plateforme qui le fixe.', tone: 'warn' },
      {
        more: 'Classes, plateformes et HIP-3',
        body: [
          {
            table: {
              head: ['Classe', 'Quoi', 'Où'],
              rows: [
                ['Crypto', 'BTC, ETH, SOL, HYPE et des centaines d’autres', 'Les perpétuels d’Hyperliquid et les plateformes HIP-3'],
                ['Actions', 'Des sociétés US comme NVDA, TSLA, AAPL', 'Plateformes HIP-3, p. ex. trade[XYZ]'],
                ['Indices', 'S&P 500, Nasdaq 100 et d’autres', 'Plateformes HIP-3'],
                ['Pré-IPO', 'Des sociétés pas encore cotées en bourse', 'Plateformes HIP-3'],
                ['Matières premières', 'Or, argent, pétrole et plus', 'Plateformes HIP-3'],
                ['Forex', 'Des paires de devises comme EUR/USD', 'Plateformes HIP-3'],
                ['Taux', 'Marchés de taux d’intérêt', 'Plateformes HIP-3'],
              ],
            },
          },
          { p: 'Un marché HIP-3 est déployé par une équipe autre qu’Hyperliquid (une **plateforme**), avec son propre collatéral, ses propres frais en plus de ceux d’Hyperliquid et sa propre source de prix. Quand le même actif se négocie sur plusieurs plateformes, RXN l’affiche une fois avec le prix de chacune. Chaque marché actif a sa page sur [rxn.gg/markets](/markets) dès la minute où sa plateforme le liste. Horaires et week-ends : [Trading](/docs/trading#hours).' },
        ],
      },
      { h2: 'Choisir un marché', id: 'picker' },
      { p: 'Le nom du marché au-dessus du graphique ouvre tous les marchés en tableau : triez n’importe quelle colonne, voyez la capitalisation, ajoutez des favoris.' },
      {
        more: 'Colonnes, tri, taille et sources',
        body: [
          {
            shot: 'picker',
            caption: 'Tous les marchés dans une liste au-dessus du graphique : cherchez, choisissez une classe, triez n’importe quelle colonne, mettez une étoile à ceux que vous suivez.',
            alt: 'La liste des marchés RXN ouverte au-dessus du graphique : un champ de recherche, des onglets crypto, mèmes, actions, indices, pré-IPO, matières premières et devises, et des colonnes prix, variation sur 24 heures, capitalisation, volume, intérêt ouvert et funding.',
          },
          {
            ul: [
              '**Colonnes** — prix, variation du jour, capitalisation, volume, intérêt ouvert et financement. Masquez celles qui ne vous servent pas ; dans une fenêtre étroite, celles de droite s’effacent d’abord.',
              '**Tri** — cliquez sur l’en-tête d’une colonne : les plus grands d’abord, encore une fois les plus petits, une troisième fois l’ordre habituel par volume. Un marché sans ce chiffre reste en bas dans les deux sens.',
              '**Capitalisation** — le prix en direct multiplié par l’offre en circulation. Cryptos : CoinGecko, ou CoinPaprika quand CoinGecko n’a rien. Actions américaines : actions en circulation, toutes classes réunies, d’après le dernier 10-Q ou 10-K de la société sur SEC EDGAR. HYPE et PURR, si aucun des deux ne les a : le registre propre d’Hyperliquid. Indices, matières premières, FX, taux et fonds affichent un tiret : pas de source, pas de chiffre.',
              '**Taille** — faites glisser le bord droit de la fenêtre, le bas ou le coin ; un double clic rend la taille habituelle. RXN garde la taille sur cet appareil. Sur un téléphone, la liste prend tout l’écran.',
              '**Touches** — tapez pour chercher, ↑ ↓ pour vous déplacer, Entrée pour ouvrir, ← → pour les groupes, Échap pour fermer.',
            ],
          },
        ],
      },
      { h2: 'Prix en direct', id: 'feed' },
      { p: 'Les prix de tous les marchés sur toutes les plateformes d’Hyperliquid, environ une fois par seconde, par un seul flux.' },
      {
        more: 'Comment RXN les lit',
        body: [
          { p: 'Sur ce site, un seul flux d’Hyperliquid porte le prix de marque et le prix médian de chaque marché sur chaque plateforme et n’envoie que ce qui a bougé, environ une fois par seconde. La journée de chaque marché — volume, financement, intérêt ouvert — arrive pour toutes les plateformes en un message par minute.', when: 'oneFeed' },
          { p: 'Pas encore activé sur ce site : RXN interroge chaque plateforme séparément ; les prix des marchés hors de votre graphique arrivent donc toutes les 12 secondes environ, et la liste de chaque plateforme est lue une fois par minute.', when: '!oneFeed' },
          { p: 'Le marché de votre graphique se met à jour chaque seconde dans les deux cas. Avec un wallet connecté, la même connexion porte votre solde et vos positions sur toutes les plateformes. Si un flux tombe, RXN revient de lui-même à l’interrogation de chaque plateforme.' },
        ],
      },
      { h2: 'Scénarios avant résultats et week-ends', id: 'playbooks' },
      { p: 'Avant des résultats ou un week-end, une carte sur votre position en actions dit ce qui peut arriver et ce que cela coûterait.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Quand** — sur une position HIP-3, avant les résultats d’une société, avant que la bourse US ferme pour un week-end ou un jour férié ; seulement avec une date à jour issue d’une source nommée.',
              '**Ce qu’elle dit** — ce qui se passe et quand ; quel mouvement liquiderait cette position à son levier ; où se trouve Guard.',
              '**Ce que vous pouvez faire** — chaque option est un ticket normal avec vérification : baisser le levier, déplacer le stop, couvrir avec un événement s’il en existe un, ou ne rien faire. Aucune n’augmente la position.',
              '**Après l’événement** — la carte montre ce qui s’est passé : un gap ou non, si le stop a été exécuté et à quel prix.',
            ],
          },
          { note: 'Un stop et Guard ne protègent pas d’un gap à l’ouverture : le prix peut sauter par-dessus les deux.', tone: 'warn' },
        ],
      },
      { h2: 'Actualités et événements près du graphique', id: 'wire' },
      { p: 'Une ligne au-dessus du graphique : ce qui est nouveau sur le marché ; un toucher ouvre le fil.' },
      {
        more: 'Ce qu’elle montre',
        body: [
          {
            ul: [
              '**Du calendrier** — les résultats des sociétés (Nasdaq), le CPI, l’emploi et les décisions de la Fed aux États-Unis (BLS, la Fed), les dates de l’EIA et de l’OPEP+ pour le pétrole et les jours fériés de la Bourse américaine (NYSE). Rien pour la crypto, comme dans le calendrier.',
              '**De Hyperliquid** — un marché dans ses {wireListing} premiers jours, un financement au-dessus du plus haut ou sous le plus bas de la semaine réglée, et le mouvement d’une action ou d’un indice de plus de {wireMove} en un jour pour {wireVolume} échangés.',
              '**De RXN** — un article de [rxn.gg/news](/news) sur le marché et un dépôt auprès de la SEC lu par l’éditeur de RXN.',
              '**Quand** — le fil remonte à {wireBack} jours et regarde {wireAhead} jours devant ; la ligne montre d’abord ce qui arrive ou s’est passé dans la journée.',
              '**La ligne, sans rien de récent** — la ligne montre calmement le prochain événement ; aucun à venir : elle ouvre le fil, **Actualités et événements** avec le nombre de faits. La ligne ne disparaît jamais, le graphique ne bouge donc pas ; une source qui n’a pas répondu est signalée à côté.',
              '**Deux façons de le lire** — des phrases simples, ou une liste dense avec l’heure exacte et le type. **Toutes mes positions** réunit dans un fil chaque marché où vous avez une position. Chaque fait ouvre sa source.',
              '**Pour les agents** — les mêmes faits par le serveur MCP de RXN (`get_market_wire`) et la route REST `/v1/markets/BTC/wire`.',
            ],
          },
          { note: 'Des faits, avec leur heure et leur source : ni conseil ni prévision.', tone: 'info' },
        ],
      },
      { h2: 'Niveaux du graphique', id: 'chart-levels' },
      { p: 'Où le prix a rebroussé, lignes de tendance, gros ordres.' },
      {
        more: 'Comment ça marche',
        body: [
          { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Niveaux** — un prix où le marché a fait demi-tour au moins deux fois sur des bougies d’une heure, de quatre heures ou journalières ; la ligne indique combien de fois. Des retournements presque au même prix forment un seul niveau. Le graphique montre les deux plus proches au-dessus et en dessous du prix.',
              '**Plus haut et plus bas du jour** — depuis 00:00 UTC, la journée telle que Hyperliquid la compte.',
              '**Lignes de tendance** — une ligne oblique passant par trois retournements qu’aucune clôture n’a franchie depuis. Le graphique ne trace pas encore de pente : il montre le prix actuel de la ligne, avec ↗ ou ↘.',
              '**Gros ordres** — un niveau du carnet d’ordres au moins cinq fois plus gros que d’habitude et valant une part du volume du jour, à moins de 5 % du prix : son montant, sa distance et depuis combien de temps il est là.',
              '**Marchés peu liquides** — avec trop peu de transactions ou d’historique, la fiche le dit et ne trace rien.',
              '**Données** — les bougies et le carnet de Hyperliquid, lus par votre navigateur ; le trading passe toujours en premier. Les gros ordres viennent du carnet du marché affiché tant que son carnet d’ordres ou le ticket est ouvert, vingt niveaux de chaque côté.',
              '**Dans le screener** — la sélection Près d’un niveau sur rxn.gg/screener : les marchés à moins de {nearLevel} d’un niveau, les plus proches d’abord, chaque graphique avec son niveau, sa distance et ses contacts.',
              '**Données du screener** — calculé sur les bougies d’une heure de chaque marché, celles du graphique ; les bougies de 4 heures et journalières en sont construites, donc les niveaux journaliers remontent à un mois. Le serveur de RXN les lit une fois par heure pour tous les visiteurs ; votre navigateur ne lit que ce que le serveur n’a pas lu pour lui.',
            ],
          },
          { note: 'Là où le prix s’est arrêté avant : ni un conseil ni une prévision.', tone: 'info' },
        ],
      },
      { h2: 'Meilleure plateforme pour un marché', id: 'venue' },
      { p: 'La même action sur plusieurs plateformes : le ticket dit où entrer coûte le moins.', when: 'venueLine' },
      { p: 'Une ligne du ticket qui nomme la plateforme la moins chère : absente du ticket de ce site.', when: '!venueLine' },
      {
        more: 'Ce qui est comparé',
        body: [
          {
            ul: [
              '**L’entrée, tout compris** — les mêmes dollars en entrant au marché sur chaque plateforme maintenant, depuis un seul prix, l’oracle de la plateforme de votre ticket : écart et profondeur, frais de Hyperliquid là-bas (part de la plateforme HIP-3 et mode croissance compris), frais de RXN et écart de son prix à cet oracle. Un carnet qui ne tient pas la taille dit « trop mince », jamais un chiffre.',
              '**Funding et profondeur** — le funding de cette heure pour votre côté, à côté du verdict, et les dollars qui reposent du côté que prend votre ordre à moins de {marketSlippage} du prix médian.',
              '**Une ligne** — « Entrer sur … coûte moins » avec de combien et pourquoi : meilleur prix, carnet plus profond, frais plus bas ou mode croissance ; ou « L’entrée la moins chère est ici ». Seule l’entrée est comparée ; avec Passif ou Équilibré choisi, le verdict reste celui de l’ordre au marché, et votre méthode est montrée à côté.',
              '**Ce qui n’est pas comparé** — un prix à plus de {venueApart} est un autre contrat, et une plateforme dont la marge est dans un autre jeton, comme USDH, laisserait le vôtre inutilisé : les deux sont signalées ainsi, sans Changer.',
              '**Vous choisissez** — RXN ne déplace jamais votre ordre : Changer change le marché, et vous vérifiez l’ordre comme d’habitude. C’est une comparaison, pas un conseil : carnets, frais et funding bougent.',
            ],
          },
        ],
      },
      { h2: 'Les règles d’Hyperliquid sur un marché', id: 'venue-rules' },
      { p: 'Certains marchés n’acceptent que la marge isolée, certaines plateformes limitent qui trade. RXN le lit chez Hyperliquid et vous le dit avant de signer.' },
      {
        more: 'Hyperps, marchés en marge isolée et plateformes à liste',
        body: [
          {
            ul: [
              '**Hyperp** — un perp sans prix externe : son oracle est la moyenne sur 8 heures de son propre prix de marque, donc le funding peut peser lourd contre le côté le plus chargé. XTEN en est un : marge isolée uniquement, levier jusqu’à 3×. La page du marché porte la mention.',
              '**Isolée uniquement** — sur un tel marché, la marge croisée n’est pas proposée. Sur un marché strictement isolé, la marge ne peut en plus pas être retirée tant que la position est ouverte.',
              '**Plateformes HIP-3** — le déployeur active la marge croisée marché par marché ; la page d’une plateforme dit donc sur combien de ses marchés elle est ouverte.',
              '**Plateformes avec liste** — un déployeur peut n’admettre que des comptes approuvés, ou limiter un compte à la réduction. Hyperliquid ne le propose pour l’instant que sur le testnet.',
              '**Un TWAP avec limite de prix** — un TWAP placé sur Hyperliquid avec un prix maximum ou minimum n’est plus annulé au-delà : il attend et reprend quand le prix revient. Le [veilleur de nuit](/docs/agents#watch) compte ce qu’il en reste.',
            ],
          },
          { h3: 'Plateformes avec liste' },
          { p: 'Là où cette version suit ces règles, un ordre qui peut ouvrir — du ticket, d’un TWAP, d’un bot, de la grille ou d’un agent — est vérifié avant d’être signé, et le ticket et l’aperçu d’un agent disent le résultat avant l’envoi : celui qui ne fait qu’ouvrir n’est pas envoyé, avec la raison en une phrase ; celui qui va contre votre position part en reduce-only, et la part au-delà n’ouvre pas.' },
          {
            ul: [
              'Une clôture, la Panique, le Guard et le TP/SL ne font que réduire : ils ne sont jamais vérifiés ni retenus.',
              'Si les règles ne sont pas lues en un instant, l’ordre part tel qu’écrit et Hyperliquid décide.',
              'Dans une action de plusieurs ordres, comme un pas de grille, seul l’ordre qui ouvrirait là reste de côté : les clôtures à côté partent, et l’on vous dit quel ordre n’est pas parti et pourquoi.',
            ],
          },
        ],
      },
      { h2: 'Paniers et paires', id: 'baskets' },
      { p: 'Plusieurs marchés dans un ticket : un panier d’actions ou une paire long-short.' },
      {
        more: 'Comment cela fonctionnera',
        body: [
          {
            ul: [
              '**Une seule vérification** — chaque jambe avec sa taille, sa marge, ses frais et son prix de liquidation, et l’ensemble : ce qu’il coûte et ce qu’il risque.',
              '**Signés ensemble** — les jambes partent en ordres séparés, car chaque ordre sur Hyperliquid porte un seul taux de frais ; si une jambe échoue, le ticket dit laquelle et propose de clôturer le reste.',
              '**La marge sur chaque plateforme** — sur un compte non unifié, chaque plateforme HIP-3 garde ses propres USDC ; le ticket vérifie chacune avant votre signature.',
              '**Sa limite** — un stop sur le ratio d’une paire n’est pas un ordre sur l’exchange : c’est une règle de Surveillance ou un bot à deux jambes.',
            ],
          },
        ],
      },
      { h2: 'Le spot à côté des perpétuels', id: 'spot' },
      { p: 'Pour BTC, ETH, SOL et HYPE, le terminal affiche le prix spot, son carnet et la base à côté du perpétuel.' },
      {
        more: 'Ce que dit la base',
        body: [{ p: 'À côté du perpétuel, vous voyez le prix du marché spot, son carnet et la **base** — l’écart entre les deux. Le terminal signale quand la base s’éloigne de sa fourchette habituelle.' }],
      },
      { h2: 'Ticket spot', id: 'spot-ticket' },
      { p: 'Le jeton spot d’un marché lui-même, acheté et vendu avec la même clé.' },
      {
        more: 'Comment ça marche',
        body: [
          { p: '**Perpétuel · Spot** au-dessus du ticket l’ouvre.', when: '!spotLine' },
          { p: 'Sur ce site, il se trade sur rxn.gg/spot : la ligne **Spot …** au pied du ticket ouvre sa paire.', when: 'spotLine' },
          { p: 'Au marché ou à cours limité, le montant en jetons ou en dollars. Avant le bouton, le ticket montre ce que vous payez et recevez, la commission spot d’Hyperliquid, celle de RXN, le glissement et le prix complet.' }, { p: 'Un ordre spot est payé en entier depuis votre solde spot : pas d’effet de levier, pas de liquidation, pas de financement. Une vente demande le jeton que vous détenez ; une vente de plus que ce que vous avez est refusée avant toute signature.' }, { p: 'La commission de RXN ne porte que sur les ventes : {feeStd} sur une vente qui peut prendre de la liquidité, 0 en Post-only. Un achat ne paie rien : les codes builder d’Hyperliquid ne s’appliquent pas au côté acheteur du spot, et leur plafond en spot est de 1%.' }, { p: 'Vos trades spot figurent dans [le portefeuille](/docs/portfolio#history) à côté de vos perpétuels.' }],
      },
      { h2: 'Page spot', id: 'spot-page' },
      { p: 'Le spot a sa propre page, rxn.gg/spot : choisissez une paire, voyez son carnet et ses trades, achetez ou vendez.' },
      {
        more: 'Comment ça marche',
        body: [{ p: 'Acheter ou Vendre, Marché ou Limite, et 5 · 10 · 25 · 50 · 100% de ce que vous détenez — de l’USDC pour un achat, le jeton pour une vente. Ce que vous recevez et les frais s’affichent avant le bouton, le reste sous Détails. L’ordre et ses frais sont ceux du [ticket spot](/docs/markets#spot-ticket).' }],
      },
      { h2: 'Marché spot', id: 'spot-market' },
      { p: 'rxn.gg/spot en marché complet : paires, graphique, carnet, soldes.' },
      { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!spotPro' },
      {
        more: 'Ce qu’il y a sur la page',
        body: [{ ul: ['**Paires** — toutes les paires spot en USDC qui se traitent, sous le nom que vous connaissez (BTC, pas UBTC) : recherche, favoris, prix, variation et volume sur 24 h. Onglets : Toutes, Favoris, Crypto, Memes, Actions, Nouvelles. La liste s’ouvre depuis le nom de la paire, dans la même fenêtre que les marchés du terminal des perpétuels.', '**La paire** — son plus haut, son plus bas et son volume sur 24 h, la base face à son perpétuel et « Trader avec effet de levier » ; une crypto de Unit le dit une fois, derrière son « i ».', '**Perpétuels · Spot** — deux onglets au bout de la ligne du marché, les mêmes que dans le terminal : un appui ouvre ce marché de l’autre côté. Le bouton à côté l’ouvre dans sa propre fenêtre pour un second écran ; cette fenêtre suit le marché choisi dans la première tant que vous n’en choisissez pas un autre ici.', '**Graphique et carnet** — le graphique du terminal sur les bougies de la paire elle-même ; quinze niveaux de chaque côté avec pas de prix, Total et l’écart ; un niveau cliqué entre dans le ticket comme une limite qui attend là — un ask comme vente, un bid comme achat ; les transactions à côté.', '**Ordre** — Acheter ou Vendre, Limite ou Marché, USDC ou la pièce, 25 · 50 · 75 · 100 %, chaque prix sur la grille spot propre à Hyperliquid — une pièce bon marché jusqu’à sa dernière décimale ; ordres dès 10 $.', '**Sous le minimum** — La taille est arrondie au lot inférieur, et un ordre au marché garde une marge pour le mouvement du prix ; si l’un des deux fait passer sous le minimum un montant de plus de 10 $, l’ordre dit lequel et le minimum qui passe.', '**Avant le bouton** — ce que vous recevez, les frais d’Hyperliquid (un cinquième sur une paire de deux dollars, comme USDT0/USDC) et ceux de RXN (à la vente seulement) et le prix total. Une limite saisie à travers le carnet est signalée comme exécutée aussitôt — combien de niveaux elle prend et à quel prix moyen ; sans carnet en direct, rien n’est envoyé.', '**Vos avoirs** — soldes avec valeur, coût moyen et résultat ; ordres ouverts avec Annuler ; transactions et ordres tels qu’ils se sont terminés, chaque ordre une fois ; Perp ⇄ Spot en une pression, ou une ligne pour un compte unifié ; de vrais BTC, ETH et SOL via Unit — l’adresse de dépôt propre à chaque pièce avec son minimum à côté, et le retour vers votre propre adresse.', '**Démo** — le même ordre avec 10 000 $ d’argent fictif, gardés sur cet appareil ; rien n’est envoyé. Sur un téléphone : le graphique, deux grands boutons, puis le carnet, les transactions et vos avoirs en onglets.'] }],
      },
      { h2: 'Screener', id: 'screener' },
      { p: 'rxn.gg/screener : graphiques en direct, ceux qui bougent d’abord.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!screener' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Sélections** — En hausse et En baisse selon la variation sur 24 heures ; Pic de volume — les 5 dernières minutes face aux 5 minutes habituelles des deux heures précédentes, dès le double de l’habituel ; Volatilité — l’amplitude moyenne des 14 dernières bougies de cinq minutes, en pourcentage du prix ; Nouveaux — listés depuis moins de 30 jours ; Favoris — les marchés que vous avez étoilés.',
              '**Filtres** — la catégorie (crypto, actions, indices, matières premières…), le volume sur 24 heures (dès $1M au départ), la variation dans un sens ou dans l’autre, les trades de la journée. Une sélection qui vous plaît s’enregistre comme un onglet à part, sur cet appareil.',
              '**Un graphique** — bougies de 15 minutes pour En hausse, En baisse et Nouveaux (la journée entière), de 5 minutes pour un pic et la volatilité ; 1 minute ou une heure au choix. En dessous : volume, volatilité et trades ; un pic du double de l’habituel ou plus est signalé. Touchez un graphique et le marché s’ouvre dans le terminal.',
              '**Données** — celles d’Hyperliquid : une journée de bougies de 5 minutes par marché, puis en direct. Les graphiques à l’écran passent d’abord, plusieurs à la fois ; tant qu’il a de la marge, le serveur de RXN les lit, pas votre navigateur. Le reste arrive en quelques minutes ; un terminal ou une vue Scalping dans un autre onglet passe toujours en premier.',
              '**Gratuit** — sans abonnement : RXN ne gagne que sur les trades.',
              '**Plan du jour et Analyste IA** — quatre espaces (Plan, Scalp, Smart Money, Bots), un Plan du jour (★) partagé avec le Terminal, le Pro Desk et le téléphone, plus un brief IA et une fiche en 4 blocs sur données Hyperliquid sans conseil.',
              '**Stratégies, Backtest et Replay** — enregistrez des règles versionnées (v1.0 → v1.1), testez-les sur bougies historiques réelles avec frais et glissement, entraînez-vous bougie par bougie sur 10 000 $ démo et ouvrez un brouillon Grid ou DCA en un clic.',
              '**Alertes et niveaux serveur** — les alertes de prix et de stratégie s’affichent dans le navigateur et partent vers votre Telegram lié avec lien direct ; Près d’un niveau charge instantanément depuis le serveur RXN.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'La section Elysium, rxn.gg/elysium : nouveaux tokens, alertes de risque factuelles, vente simulée avant l’achat, traders par swaps réels.', when: 'elysiumHub' },
      {
        more: 'Ce que disent les alertes, comment un swap est vérifié, comment les traders sont classés',
        body: [
          { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**Nouveau pool** — son pool a été créé il y a moins d’une heure (l’âge du pool, pas celui du token). **Faible liquidité** — moins de 1 000 $ dans son pool. **Top 10 détient X %** — la part des dix plus gros détenteurs, quand la source de données la donne ; ses pools et l’adresse de burn sont comptés parmi eux, donc l’alerte n’est pas marquée en rouge.',
              '**Mint possible** — son contrat, ou celui qui se trouve derrière son proxy, a une fonction de mint sous l’un de ses noms habituels : on peut en créer davantage. **Code modifiable** — son code peut être remplacé. **Liquidité verrouillée X %** — la part de la liquidité de son pool que la source de données indique comme verrouillée ; la durée n’est pas lue. Ce que RXN n’a pas pu lire est marqué **Non vérifié**, jamais « aucune alerte ».',
              '**Swap vérifié** — avant que vous achetiez, RXN cote la route depuis votre compte Hyperliquid vers le token et simule une vente sur Elysium même : le token est envoyé depuis son pool à un acheteur, transmis à un autre wallet puis revendu dans son pool, avec la taxe mesurée à chaque étape.',
              '**Classement** — les swaps des pools les plus actifs d’Elysium : le volume et le nombre de trades de chaque trader, et ce qu’ont laissé leurs allers-retours — seulement les tokens achetés puis revendus sur la période, la même période pour tous les pools. Le solver de Relay n’est pas un trader, et un swap routé par deux pools compte une seule fois.',
            ],
          },
          { p: 'Les coffres, les agents on-chain et les perpétuels depuis votre solde Elysium sont marqués Bientôt : aucun chiffre ne les représente tant qu’ils ne fonctionnent pas.' },
          { h3: 'Swap vérifié' },
          {
            ul: [
              'Il cote ensuite une revente immédiate et compte tout l’aller-retour avec la taxe du token et le gas en HYPE.',
              'Si la vente échoue ou n’a pas pu être simulée, si la sortie dépasse la limite ou s’il manque du HYPE pour le gas, le swap n’est pas proposé.',
              'Vous signez ici, dans votre propre wallet, et le prix est d’abord coté à nouveau.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Outils',
    description: 'TWAP, Chase, Scale, trailing stops, échelles de TP/SL, raccourcis clavier, la vue de scalping avec son échelle de prix, et le bot de grid sur RXN, chacun avec ses frais.',
    lead: 'Des algorithmes qui placent vos ordres, une vue pour le scalper et le bot de grid, frais affichés avant l’envoi.',
    blocks: [
      {
        steps: [
          { title: 'Choisissez un outil dans le ticket', text: 'Échelle, TWAP, Chase et Trailing, à côté de Marché et Limite.' },
          { title: 'Fixez la taille et les prix', text: 'Le ticket affiche les frais RXN de cet outil avant l’envoi.' },
          { title: 'Lancez, puis arrêtez à tout moment', text: 'TWAP et Trailing tournent sur Hyperliquid ; Chase, tant que la page est ouverte.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Chase dans Plus d’options : un ordre post-only qui suit le meilleur prix, jusqu’à la limite que vous fixez.',
        alt: 'Plus d’options du ticket RXN ouvertes sur Chase : marché, limite ou Chase, la limite de prix, ce que devient le reste — il reste dans le carnet ou part au marché après 30 secondes, 2 ou 10 minutes — et la ligne indiquant qu’il tourne tant que la page est ouverte.',
      },
      {
        more: 'Chaque outil et ses frais RXN',
        body: [
          {
            table: {
              head: ['Outil', 'Ce qu’il fait', 'Frais RXN'],
              rows: [
                ['TWAP', 'Celui d’Hyperliquid : un gros ordre découpé en tranches dans le temps', '0'],
                ['Chase', 'Un ordre post-only qui suit le meilleur prix', '{feeAlgo}'],
                ['Scale', 'Une échelle d’ordres post-only sur une fourchette de prix', '{feeAlgo}'],
                ['Trailing stop', 'Celui d’Hyperliquid : un stop qui suit le prix', '0'],
                ['Échelle de TP/SL', 'Plusieurs take profits et stops sur une position', 'Taux de clôture'],
                ['Flatten · Flip · Break-even', 'Outils de position en une touche', 'Taux d’un ordre'],
                ['Grid', 'Un bot qui achète bas et revend haut entre deux prix', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'Un gros ordre découpé en tranches sur {twapMin} minutes à {twapMaxDays} jours. C’est celui d’Hyperliquid, et RXN n’y prend rien.' },
      {
        more: 'Tranches, taille et frais',
        body: [{ p: 'Le TWAP découpe un gros ordre en tranches sur une durée de {twapMin} minutes à {twapMaxDays} jours : une tranche toutes les 30 secondes, chacune au marché dans une limite de 3%. C’est l’algorithme d’Hyperliquid lui-même, il continue donc de tourner quand vous fermez RXN. Taille minimale {twapMinUsd}. Chaque tranche paie les frais taker d’Hyperliquid ; RXN ne prend rien sur le TWAP.' }],
      },
      { h2: 'Chase', id: 'chase' },
      { p: 'Un ordre post-only qui suit le meilleur prix : vous entrez comme maker au lieu de payer pour prendre.' },
      {
        more: 'Limites et fin d’un chase',
        body: [{ p: 'Chase place un ordre post-only au meilleur prix et le déplace chaque seconde au gré du carnet. Vous pouvez limiter jusqu’où il peut suivre, et lui dire de prendre le reste au marché après 30 secondes, 2 ou 10 minutes. Il tourne tant que la page est ouverte ; jusqu’à 3 à la fois. Ses exécutions paient {feeAlgo} à RXN.' }],
      },
      { h2: 'Scale', id: 'scale' },
      { p: 'Une échelle d’ordres post-only entre deux prix (l’onglet Échelle), pour bâtir une position dans une fourchette.' },
      {
        more: 'Combien d’ordres, de quelle taille',
        body: [{ p: 'Scale pose une échelle de 3, 5 ou 10 ordres post-only (jusqu’à 50) entre deux prix, de taille égale ou croissante, chacun d’au moins {minOrder}. Ses exécutions paient {feeAlgo} à RXN.' }],
      },
      { h2: 'Trailing stop', id: 'trailing' },
      { p: 'Un stop qui suit le prix à la distance choisie et clôture la position quand le prix se retourne. Sans frais RXN.' },
      {
        more: 'Jusqu’où il peut suivre',
        body: [{ p: 'La distance peut aller jusqu’à 50%. Il clôture toute la position. C’est l’ordre d’Hyperliquid lui-même, en réduction seule, sans frais RXN.' }],
      },
      { h2: 'Outils de position', id: 'position' },
      { p: 'Échelles de take profits et de stops, break-even, flatten, flip et clôture d’une part — chacun d’un geste.' },
      {
        more: 'Chaque outil',
        body: [
          {
            ul: [
              '**TP/SL** — sur toute la position ou en échelle jusqu’à 5 take profits ou stops, leurs parts totalisant 100% ; depuis la ligne de la position ou directement depuis le ticket de son marché (en démo, sur toute la position).',
              '**Break-even** — ramène le stop à votre prix d’entrée plus les frais d’entrée et de sortie.',
              '**Flatten** — arrête les chases, clôture au marché, annule le reste.',
              '**Flip** — un ordre au marché de taille double : le long devient short.',
              '**Clôturer une part** — 25%, 50% ou 75% d’un geste.',
            ],
          },
        ],
      },
      { h2: 'Vue Scalping et raccourcis', id: 'scalp' },
      { p: 'La **Vue Scalping** met un carnet de scalper à la place de l’habituel. Les raccourcis sont désactivés par défaut.' },
      {
        more: 'La vue, chaque touche et Scalp Guard',
        body: [
          { p: 'La vue montre le carnet au tick d’Hyperliquid avec les trades à chaque prix, la profondeur visible, un flux des gros trades et un graphique en barres par nombre de trades. Les raccourcis n’envoient qu’avec le trading en un clic :' },
          {
            table: {
              head: ['Touche', 'Action'],
              rows: [
                ['B / S', 'Chase à l’achat / chase à la vente'],
                ['C', 'Arrêter le chase'],
                ['F · R · E · H', 'Flatten · flip · break-even · clôturer la moitié'],
                ['X', 'Annuler les ordres du marché'],
                ['Shift B / Shift S', 'Ordre au marché sur la vue de scalping (refusé si le carnet date de plus d’une seconde)'],
                ['Shift C · Shift X', 'Clôturer · tout annuler'],
              ],
            },
          },
          { p: '**Scalp Guard** vous ralentit quand il le faut : 30 ordres par minute au plus, une pause de 5 minutes après 3 pertes d’affilée, aucun ordre dans un spread de plus de 0,1%.' },
        ],
      },
      { h2: 'Échelle de prix', id: 'ladder' },
      { p: 'Sur la vue Scalping, une échelle de prix à côté du graphique : cliquez sur une ligne pour y placer une limite de la taille du ticket.' },
      {
        more: 'Comment elle fonctionne',
        body: [
          { p: 'L’échelle (un DOM) liste chaque prix au tick d’Hyperliquid avec la taille qui y attend. Un clic sur le côté achat ou vente d’une ligne prépare un ordre limite à ce prix, de la taille du ticket : il ouvre une vérification, ou part aussitôt avec le trading en un clic ; en mode démo, il trade sur le compte fictif.' },
          { p: 'Tant que l’échelle est affichée, le bloc voisin réunit le carnet complet et les trades, chacun dans son onglet : il s’ouvre sur le carnet et garde l’onglet que vous choisissez.' },
          { p: 'Plusieurs marchés côte à côte : [Plusieurs marchés](/docs/tools#multi). Le temps d’un clic et les raccourcis au meilleur prix : [Vitesse de la vue](/docs/tools#speed). La vue dans l’application Windows : [Téléphone et applications](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Plusieurs marchés', id: 'multi' },
      { p: 'Sur la vue Scalp, jusqu’à quatre marchés épinglés côte à côte, chacun avec son carnet et ses trades.' },
      {
        more: 'Comment ça fonctionne',
        body: [
          { p: '**Épingler** en tête d’un marché le garde sur la vue : choisissez un autre marché au-dessus du graphique et épinglez-le aussi, jusqu’à quatre. Chacun a son carnet au tick d’Hyperliquid, avec les trades à chaque prix, et son propre ruban. La liste reste sur cet appareil, la même dans chaque onglet et fenêtre.' },
          { p: 'Un marché est **Sur le graphique** : le graphique, son échelle de prix, le ticket et les raccourcis le tradent. Cliquez sur le nom, le carnet ou les trades d’un autre marché pour l’amener sur le graphique ; avec le trading en un clic, seulement le nom ou un double-clic.' },
          {
            ul: [
              'L’ordre suit le chemin habituel : la carte du graphique puis la vérification, ou tout de suite en un clic ; pendant une seconde après le changement, les touches qui ouvrent, ferment ou annulent tout attendent.',
              'Dans un marché qui n’est pas sur le graphique, seules Échap et les touches du terminal pour annuler (les sorties restent) et arrêter la poursuite agissent, sur le marché du graphique ; Shift X, qui retirerait aussi son stop et son take-profit, et les touches qui ouvrent ou ferment ne font rien.',
            ],
          },
          { p: 'Dans l’application Windows, chaque fenêtre de la vue a son propre marché sur le graphique et les mêmes marchés épinglés. Les carnets épinglés suivent le flux en direct ; tant que l’onglet est caché, les marchés épinglés se mettent en pause. Un marché qu’Hyperliquid ne cote plus garde seulement son nom et « Désépingler ».' },
        ],
      },
      { h2: 'Vitesse de la vue', id: 'speed' },
      { p: 'Des raccourcis qui placent au meilleur bid ou ask, et le temps d’un clic jusqu’à Hyperliquid, mesuré dans votre navigateur.' },
      {
        more: 'Comment ça fonctionne',
        body: [
          { p: '**Q** achète au meilleur bid, **W** vend au meilleur ask : un ordre limite post-only de la taille du ticket, à son levier, sans TP ni SL. Un post-only reste dans le carnet ou est annulé ; il ne prend jamais de liquidité, donc RXN ne prend aucuns frais dessus. Comme tous les raccourcis, il n’envoie qu’avec le trading en un clic. Q et W viennent avec un nouveau jeu de touches ; si vos raccourcis sont déjà activés, attribuez-les sous **?** ou appuyez sur **Par défaut**. En Démo, les raccourcis sont désactivés : son ticket n’en a pas.' },
          { p: 'Au-dessus du carnet de la vue Scalp, **Clic → Hyperliquid** indique combien de temps votre dernier nouvel ordre a pris du clic ou de la touche qui l’a envoyé jusqu’à la réponse d’Hyperliquid, et la médiane des 20 derniers dans cet onglet.' },
          {
            ul: [
              'Sont mesurés les ordres du ticket, du graphique, de l’échelle de prix et des touches Q et W, et le premier ordre d’un chase.',
              'Ne sont pas mesurés les clôtures, retournements, annulations, TP/SL, ni un ordre si une autre action, quelle qu’elle soit, part vers Hyperliquid entre le clic et sa réponse (un mouvement du chase, Guard, une clôture).',
              'Derrière **i** : la part passée ici (vérifications, lecture du compte, signature) et l’aller-retour jusqu’à Hyperliquid.',
              'Les chiffres restent dans votre navigateur. Les ordres de Démo restent sur le papier et ne sont pas mesurés.',
            ],
          },
          { p: 'Payer Hyperliquid pour faire passer un ordre au marché devant les autres : [Priorité de l’ordre](/docs/fees#priority).' },
        ],
      },
      { h2: 'Échelles de trading', id: 'dom' },
      { p: 'Des carnets d’ordres côte à côte dans la Vue Scalping : le bouton gauche achète, le droit vend.' },
      {
        more: 'Souris, touches et garde-fous',
        body: [
          { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['Sur l’échelle', 'Bouton = sens (par défaut)', 'Colonne = sens'],
              rows: [
                ['Acheter ou vendre', 'Le gauche achète, le droit vend, n’importe où sur la ligne', 'Clic dans la colonne Acheter ou Vendre'],
                ['Limite ou marché', 'Avant le spread, une limite post-only à ce prix ; au-delà, au marché', 'Une limite post-only ; Shift+clic, au marché'],
                ['Annuler', 'La croix près de votre ordre, ou la molette sur la ligne', 'Clic droit, la molette, Suppr ou la croix'],
                ['V + clic', 'Un ordre stop : un achat au-dessus du meilleur ask, une vente en dessous du meilleur bid', 'Pareil, le sens selon la colonne'],
                ['C + clic', 'Prise de profit ou stop loss sur toute la position, selon le côté du prix', 'Pareil'],
                ['Glisser', 'Votre ordre limite, prise de profit ou stop loss passe sur la ligne où vous le relâchez', 'Pareil'],
              ],
            },
          },
          { p: 'Choisissez le mode à votre première visite de la vue, ou plus tard dans ses paramètres. Cinq volumes prédéfinis surmontent chaque échelle, touches 1–5, en dollars ou en jetons ; double-cliquez sur l’un d’eux pour le modifier. Le levier et la marge sont ceux du ticket, ou ceux de votre position. Une limite post-only ne paie rien à RXN ; un ordre au marché et un stop paient les frais d’un ordre manuel.' },
          { p: 'Les touches agissent sur l’échelle sous le pointeur : **T** et **Y** au marché, **A** et **S** au meilleur prix, **F** clôture, **X** annule tout, **Z** revient au prix, **+** et **−** changent le pas, **V** et **C** se maintiennent avec un clic. Modifiez-les sous **Touches** dans la vue ou sous **?**. Les touches que le navigateur se réserve — avec Ctrl, Alt ou Cmd, F1–F12, Espace, Entrée, Tab — ne sont pas proposées.' },
          { p: 'Chaque échelle affiche 40 lignes et plus sur un écran 1080, et ses lignes restent immobiles sous le pointeur. À côté, le ruban : chaque ordre taker est un cercle à son prix. En dessous : l’écart entre la ligne et le meilleur prix, et ce que le clic placerait, avec ses frais, sa liquidation et son risque. En bas : votre position, son PnL en dollars, en pourcentage et en ticks, et **Clôturer**, **Retourner**, **Tout annuler** et Guard.' },
          { p: 'Les clics ne tradent pas sur un appareil tant que vous n’activez pas **Trading au clic**. Sans le trading en un clic, chaque ordre demande une confirmation, et la confirmation revérifie le carnet. Un clic n’envoie jamais plus que votre limite par clic, 2 500 $ sauf si vous la changez.' },
          { p: 'La vue compte les requêtes Hyperliquid de votre adresse — 10 000 plus une par dollar tradé — et prévient sous 2 000 ; les 200 dernières sont gardées pour clôturer. Rien n’est placé ni déplacé depuis un carnet de plus d’une seconde, et un clic envoie un seul ordre.' },
          { p: 'L’en-tête de chaque échelle indique l’âge de ses meilleurs prix et, à côté, celui de sa profondeur : la profondeur de chaque échelle est relue toutes les secondes ou toutes les quelques secondes. Un appui sur votre propre ordre ou repère n’en place jamais un, et un glisser relâché hors de son échelle ne déplace rien. Les dollars et le pourcentage du bas sont après frais ; Clôturer et Retourner ne disent « fait » qu’une fois votre compte relu.' },
          { p: 'Un marché calme dont le meilleur prix ne bouge pas reste vivant tant que la connexion l’est : ses prix comptent depuis le dernier signe de Hyperliquid, et C ne pose une prise de profit ou un stop loss qu’à partir de prix vivants.' },
          { p: '**Graphique** replie le graphique ; **Ticket** ouvre le ticket complet. Avec plusieurs marchés épinglés, chacun a son échelle, et un clic trade le marché de cette échelle sans déplacer le graphique. En Démo, la vue trade le compte démo. Pas sur téléphone : les échelles sont faites pour un ordinateur.' },
          { p: 'Chaque échelle est une fenêtre à part : faites-la glisser par son en-tête, collez-la aux autres, étirez-la, passez-la en plein écran ou sur un autre écran. **+ Échelle** dans la ligne de la vue ajoute l’échelle de n’importe quel marché ; **En ligne** les remet côte à côte ; fermer la fenêtre d’une échelle désépingle son marché. Une échelle dans une fenêtre de navigateur à part montre seulement le carnet : tradez depuis la fenêtre du bureau.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'Des lignes entre deux prix, un ordre sur chacune : un grid long achète sur une ligne et revend une ligne plus haut.' },
      { note: 'Le grid en réel n’est pas activé sur rxn.gg : il tourne en mode démo, aux prix en direct sans argent.', tone: 'off', when: '!grid' },
      { note: 'Sur ce site, le grid trade aussi en réel, 2 grids au plus : lancez-en un dans **Bots**.', tone: 'info', when: 'grid' },
      {
        more: 'Lignes, levier et quand il s’arrête',
        body: [
          { p: 'Un grid short fait l’inverse d’un grid long. Vous choisissez de 3 à 41 lignes, un espacement arithmétique ou géométrique, n’importe quel montant par ordre à partir du minimum de 10 $ d’Hyperliquid, et n’importe quel levier entier jusqu’au maximum du marché, en marge isolée (2× tant que vous n’en choisissez pas).' },
          {
            ul: [
              'Si ce levier place une liquidation avant son stop, le panneau le dit avant le départ : où la position est liquidée quand le prix traverse la fourchette, après combien d’ordres, et le prix du stop.',
              'Chaque exécution apporte sa propre marge, si bien qu’une partie du grid est liquidée plus tôt que le grid complet ; le stop ne se déclencherait jamais, et le pire est de perdre la marge de ces ordres. Un grid dont la position est liquidée s’arrête et retire ses ordres.',
              'Il s’arrête de lui-même à un budget de perte, à un plancher de marge libre, ou quand vous appuyez sur **Arrêter le grid**. Quand le prix sort de la fourchette, il déplace la fourchette : [Le grid suit le prix](/docs/tools#grid-follow).',
              'Le résultat compte les paires clôturées, la position ouverte au prix de marque, le funding et tous les frais.',
            ],
          },
          { p: 'Sur un compte réel, le grid attend son essai sur Hyperliquid et le feu vert du propriétaire.', when: '!grid' },
          { p: 'En réel, les lignes sont post-only, les ordres de clôture en réduction seule, et Guard est placé sur la position si elle peut être liquidée.', when: 'grid' },
        ],
      },
      { h2: 'Le grid suit le prix', id: 'grid-follow' },
      { p: 'Hors fourchette, le grid déplace seul la fourchette vers le nouveau prix.' },
      {
        more: 'Comment elle se déplace',
        body: [
          { p: 'En démo, la fourchette suit le prix. En réel, le grid s’arrête encore hors fourchette, jusqu’à son essai sur Hyperliquid.', when: '!gridFollow' },
          { p: 'Sur ce site, le grid réel suit aussi le prix.', when: 'gridFollow' },
          { p: '**Par le bord éloigné** — un grid long au-dessus de sa fourchette, un short en dessous. Il n’y détient rien : chaque paire s’est clôturée en chemin. Si le prix reste au-delà du bord {gridPause} minutes, le grid retire ses ordres et place la fourchette autour du prix : les mêmes lignes, le même espacement et la même largeur, les mêmes dollars par ordre, la même position maximale, ou moins d’ordres quand ce qui reste de la limite de perte ne couvrirait pas leur pire cas.' },
          { p: '**Par l’arrêt** — un grid long sous sa fourchette, un short au-dessus. L’arrêt part d’abord, aussitôt : le grid clôture la position au marché, puis retire ses ordres. Après {gridPause} minutes, il place une nouvelle fourchette, seulement s’il reste quelque chose de la limite de perte et seulement avec ce reste : la nouvelle fourchette garde moins d’ordres quand son pire cas ne tiendrait pas. S’il ne reste rien, le grid s’arrête.' },
          { p: '**Contre la scie** — un prix qui dépasse le bord et revient avant la fin de la pause ne déplace rien. Au plus {gridPerDay} déplacements en 24 heures : à cette limite, le grid attend sur place et dit jusqu’à quand, et l’arrêt part quand même aussitôt.' },
          { p: '**Seulement le sien** — le grid clôture ce qu’il détient, et rien de plus. À sa limite de perte, il clôture aussi ce qu’il détient, puis s’arrête. Une fois à plat après une clôture, une position que vous ouvrez sur ce marché est la vôtre : le grid s’arrête et la laisse.' },
          { p: '**Chaque déplacement est dit** — en une phrase sur le panneau du grid et dans sa liste de déplacements sous **Détails** : quand, dans quel sens, si l’arrêt est parti d’abord, la nouvelle fourchette.' },
          { p: 'Les règles sont les mêmes en démo et en réel, et elles tournent tant que RXN est ouvert.' },
        ],
      },
      { h2: 'Quota de requêtes', id: 'budget' },
      { p: 'Hyperliquid limite les ordres par adresse ; RXN garde une réserve pour que Guard et Panique passent toujours.' },
      {
        more: 'Les chiffres',
        body: [{ p: 'Hyperliquid autorise une requête par 1 USDC tradé, plus 10 000, puis une toutes les 10 secondes. Les algorithmes consomment ce quota, alors RXN garde une réserve de 200 requêtes pour Guard et Panique : une sortie a toujours de la place.' }],
      },
    ],
  },

  portfolio: {
    title: 'Portefeuille',
    description: 'Votre portefeuille sur RXN : historique et PnL lus sur Hyperliquid, cartes de résultats, compteur de frais, reçus de trade, journal des algorithmes et espaces d’équipe.',
    lead: 'Tout ce qu’a fait votre compte, lu dans les exécutions d’Hyperliquid : positions, historique, frais, funding et résultats.',
    blocks: [
      {
        steps: [
          { title: 'Ouvrez votre portefeuille', text: 'Sur [rxn.gg/portfolio](/portfolio) : chaque solde, position et trade.' },
          { title: 'Voyez ce que vous payez', text: 'Frais et funding à côté de votre volume et de votre résultat net.' },
          { title: 'Partagez un résultat', text: 'La carte d’un trade ou d’une période, montants en dollars masqués.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Chaque exécution, frais et paiement de funding, sur la blockchain.' },
          { title: 'RXN les lit', text: 'Directement sur l’exchange, pour votre adresse.' },
          { title: 'Votre portefeuille', text: 'Historique, résultats et cartes, dans votre navigateur.' },
        ],
        caption: 'Les pertes s’affichent de la même façon que les gains.',
      },
      { h2: 'Positions et historique', id: 'history' },
      { p: 'Valeur, PnL, positions, ordres, trades, funding, dépôts et retraits — chacun lu sur Hyperliquid.' },
      {
        more: 'Ce qui est compté, et comment',
        body: [
          {
            shot: 'portfolio',
            caption: 'rxn.gg/portfolio pour une adresse : sa valeur et son résultat sur 30 jours, vos règles et la marge qui reste avant la première liquidation.',
            alt: 'La page portefeuille RXN d’un wallet : la valeur du compte, le PnL, le volume et le drawdown le plus profond sur 30 jours, un graphique de la valeur, la ligne Mes règles et le panneau Risque — de combien BTC seul peut bouger avant la première liquidation, avec l’exposition, le net et le funding par jour.',
          },
          { p: 'Tout sur [rxn.gg/portfolio](/portfolio) est lu sur Hyperliquid pour l’adresse de votre wallet : chaque trade avec ses frais, chaque paiement de funding, chaque dépôt et retrait. Le PnL est la variation de la valeur du compte sur la période, positions ouvertes comprises, hors dépôts et retraits ; le résultat net du compteur de frais ne compte que les trades clôturés. Le volume est le chiffre d’Hyperliquid lui-même, le même partout où il apparaît. Le graphique avance par paliers d’un point d’Hyperliquid au suivant, avec une échelle et la valeur sous le curseur ou le doigt. Pas encore de wallet : **Voir un exemple** ouvre un compte inventé, signalé comme tel.' },
        ],
      },
      { h2: 'Partager un résultat', id: 'share' },
      { p: '**Partager** fait une carte d’une position, d’un trade clôturé ou d’une période. Montants en dollars masqués par défaut.' },
      {
        more: 'Ce que montre la carte',
        body: [{ p: 'La carte d’un trade montre le marché, le sens et le rendement en pourcentage après frais ; les prix et montants en dollars seulement si vous les affichez. La carte d’une période montre le résultat du compte, d’un algorithme ou d’un agent sur les dates que vous choisissez. Les cartes sont générées dans votre navigateur : le serveur de RXN ne voit jamais le trade.' }],
      },
      { h2: 'Relecture de position', id: 'replay' },
      { p: 'Votre position clôturée, rejouée sur son graphique. Dans [Portefeuille](/portfolio) → Transactions, appuyez sur **Rejouer**.' },
      {
        more: 'Ce qu’une relecture montre et conserve',
        body: [
          {
            ul: [
              '**Lue sur Hyperliquid** — le serveur de RXN lit lui-même les fills, le funding et les ordres : la relecture est la vraie position, pas une image. Hyperliquid garde les 2 000 derniers ordres d’un compte : pour une position plus ancienne, la page dit que son stop n’est pas connu.',
              '**Votre portefeuille signe** que la position est la vôtre et ce que montre son lien : des mots seulement — ni transaction, ni autorisation, ni gas. Une relecture parle en votre nom : personne d’autre ne peut en créer une de votre position.',
              '**Votre portefeuille n’est pas nommé** sauf si vous l’activez, et les montants en dollars restent cachés aussi. Mais les fills d’Hyperliquid sont publics : n’importe qui peut retrouver le portefeuille à partir des prix et des heures de la position.',
              '**Le résultat** est après frais et funding, en pourcentage de la plus grande position à son prix d’entrée.',
              '**Le lien est à vous** — il dure un an ; supprimez-le depuis sa page dans le navigateur qui l’a créé. X et Telegram affichent sa carte.',
            ],
          },
        ],
      },
      { h2: 'Mode stream', id: 'stream' },
      { p: 'Un overlay en direct de votre compte pour OBS : positions ouvertes en pourcentage, l’échelle et vos dernières transactions.', when: 'stream' },
      {
        when: 'stream',
        more: 'L’ajouter à OBS',
        body: [
          {
            ol: [
              'Dans le terminal, appuyez sur **Direct** — l’antenne à côté du marché — puis sur **Signer et créer le lien**. Votre portefeuille ne signe que des mots : aucune transaction, aucune autorisation, aucun gas.',
              'Copiez le lien. Dans OBS, ajoutez une source navigateur et collez le lien comme son adresse.',
              'Réglez la largeur et la hauteur : 1920 × 1080 pour un stream horizontal, 1080 × 1920 pour un stream vertical. Le fond est transparent : seules les cartes apparaissent.',
            ],
          },
          {
            ul: [
              '**Masquer tailles, dollars et portefeuille** est activé dès le départ : l’image montre les marchés, les sens et les pourcentages — ni tailles, ni dollars, ni entrée, ni levier, ni portefeuille, et l’heure des transactions seulement à la minute. L’échelle marque vos ordres par sens, sans leur taille. Le flux public des transactions d’Hyperliquid nomme les deux portefeuilles de chaque transaction : en recoupant quelques transactions de l’overlay par marché, sens et minute, on peut encore remonter à votre portefeuille. Interrupteur désactivé, l’image ajoute tailles, dollars, entrée, levier, heures exactes et le portefeuille abrégé.',
              '**En direct** — le serveur de RXN lit votre compte dans les données publiques d’Hyperliquid par votre adresse, sans clé : positions et carnet toutes les 3 secondes, ordres toutes les 30, une nouvelle transaction en général en 10 secondes et au plus en une minute. L’overlay demande son image au serveur toutes les 2 secondes ; la page du lien ne reçoit jamais l’adresse de votre portefeuille. Les transactions sont gardées par leur id : aucune n’est manquée ni montrée deux fois.',
              '**En direct · ralenti** — quand beaucoup d’overlays sont en direct en même temps, RXN lit chacun moins souvent pour que tous tiennent : l’image reste affichée, avance à ce rythme et l’indique.',
              '**Le pourcentage** d’une position est son rendement sur la marge avant frais, comme dans Positions ; une transaction clôturée montre le même, sur le levier que RXN a vu tant qu’elle était ouverte.',
              '**Partenaires** — si vous avez un code partenaire, l’image montre son code QR et votre lien court rxn.gg/r/ avec le code.',
              '**Un lien par compte** — gardez-le pour vous, comme une clé de stream ; le terminal l’affiche masqué tant que vous ne cliquez pas dessus. L’interrupteur le modifie sur place et atteint l’overlay en quelques secondes, **Désactiver le lien** vide l’overlay en quelques secondes, et un nouveau lien désactive le précédent.',
            ],
          },
        ],
      },
      { h2: 'Compteur de frais et votre semaine', id: 'fee-meter' },
      { p: 'Votre volume récent, vos frais, votre funding et votre résultat net d’un coup d’œil — et vos 7 derniers jours : trades par jour, maker et taker, déclenchements de Guard.' },
      {
        more: 'Ce qu’il compte',
        body: [
          {
            ul: [
              '**Frais, funding, net** — à partir des exécutions, trades clôturés uniquement, frais de RXN et d’Hyperliquid à part ; **volume** — celui d’Hyperliquid, le même chiffre qu’à côté de la valeur de votre compte.',
              '**La semaine** — les trades par jour, maker et taker, et combien de fois Guard s’est déclenché.',
              '**Seulement des faits** — ni note ni conseil.',
            ],
          },
        ],
      },
      { h2: 'Reçu de trade', id: 'receipt' },
      { p: 'Après chaque ordre, ce que le ticket promettait à côté de ce qui a été exécuté : prix, glissement, frais et l’écart.' },
      {
        more: 'Comment ça marche',
        body: [
          { p: 'Au clic, le terminal garde ce que le ticket affichait — le prix moyen attendu, le glissement, les frais d’Hyperliquid et de RXN, la liquidation — sous l’id de l’ordre, sur votre appareil uniquement. Quand l’ordre est exécuté, le reçu place les exécutions à côté et dit d’où vient tout écart.' },
          {
            ul: [
              '**Où** — à côté de l’ordre dans l’historique, dans le **Journal** du terminal et dans l’onglet **Journal** de [rxn.gg/portfolio](/portfolio).',
              '**D’où vient l’écart** — le carnet a bougé entre le clic et l’exécution, une plus grande part de l’ordre a pris le carnet ou y a attendu que prévu, ou seule une partie a été exécutée. Un ordre que vous avez déplacé après le clic n’est comparé que sur ses frais.',
              '**Uniquement les exécutions** — l’exécuté correspond aux exécutions au centime près ; une exécution plus chère est dite aussi clairement qu’une moins chère.',
              '**Sans promesse, c’est dit** — une clôture depuis la position, un ordre d’une autre app ou d’un autre appareil, le stop de Guard, un take profit ou un stop loss, l’ordre d’un algorithme ou d’un agent : les exécutions seules.',
              '**Le funding** appartient à la position, pas à l’ordre : il reste dans votre historique et le compteur de frais.',
            ],
          },
        ],
      },
      { h2: 'Journal des algorithmes', id: 'journal' },
      { p: 'Chaque session de Chase, Échelle, TWAP, d’un grid ou d’un bot : le plan à côté de ce que ses ordres ont exécuté.' },
      {
        more: 'Comment ça marche',
        body: [
          { p: 'Quand un algorithme démarre, le terminal garde son plan sur votre appareil : la taille, le pire prix, le prix médian du carnet et le prix complet que le ticket chiffre pour lui. Chaque ordre qu’il place est noté sous son id, et ses exécutions sont retrouvées sur Hyperliquid par cet id.' },
          {
            ul: [
              '**Où** — la liste **Algorithmes** dans le **Journal** du terminal et dans l’onglet **Journal** de [rxn.gg/portfolio](/portfolio). Le reçu d’un ordre d’algorithme ouvre sa session.',
              '**Le réel** — chaque ordre et la façon dont il a rencontré le carnet, les parts maker et taker, le prix moyen face au prix médian du départ, les frais d’Hyperliquid et de RXN, au centime près.',
              '**La vérification** — les exécutions de ses ordres sont placées à côté de celles qu’Hyperliquid marque de l’étiquette de l’algorithme. Si elles diffèrent, la page dit de combien.',
              '**Interrompu, c’est dit** — un chase tourne dans la page. Si la page se ferme, sa session apparaît comme interrompue, jamais comme terminée. Le TWAP d’Hyperliquid et les ordres d’une échelle vivent sur Hyperliquid.',
              '**En démo** — Chase et TWAP sans argent réel, avec le même journal ; les bots et les grids aussi. Démo coupée, une session attend et reprend à son retour ; réinitialiser le compte la termine.',
              '**Privé** — les sessions restent dans ce navigateur, et chacune peut être enregistrée en CSV. Rien n’est envoyé à un serveur.',
            ],
          },
        ],
      },
      { h2: 'Journal de trading', id: 'trader-journal' },
      { p: 'Vos trades et votre semaine.' },
      {
        more: 'Comment ça marche',
        body: [
          { note: 'Le journal de trading n’est pas encore activé sur ce site.', tone: 'off', when: '!journal' },
          { p: 'Dans l’onglet **Journal** de [rxn.gg/portfolio](/portfolio), RXN lit vos exécutions sur Hyperliquid et reconstitue chaque trade que vous avez ouvert vous-même — dans RXN ou dans une autre app — avec ce que montrait le marché à son ouverture.' },
          {
            ul: [
              '**À l’entrée** — la tendance sur 1 heure, 4 heures et 1 jour d’après les bougies de Hyperliquid, le prix, le financement de l’heure et jusqu’à trois titres de cette heure tirés de [RXN News](/news), chacun avec ses sources.',
              '**Votre plan** — un trade ouvert depuis le ticket avec un plan le garde : pourquoi vous êtes entré, votre stop et ce que vous risquiez, tels qu’ils étaient dans le ticket à l’envoi de l’ordre. Il reste dans ce navigateur, par portefeuille.',
              '**Votre note** — une ligne à vous sur un trade. Elle reste dans ce navigateur, par portefeuille ; rien n’est envoyé à un serveur.',
              '**Replay** — un trade clôturé ouvre son [replay](/docs/portfolio#replay), comme dans l’historique des trades.',
              '**La semaine** — les trades clôturés cette semaine, du lundi au dimanche selon l’horloge de votre appareil : avec la tendance sur les trois unités de temps, contre elle sur les trois, et ouverts après que Guard a fermé deux fois en 6 heures le même marché dans le même sens. Chacun est un nombre et son net après frais et financement ; plans tenus et rompus dès qu’il y aura des plans. Un plan est rompu quand la position dépasse sa taille ou que le trade perd plus de 1,5 fois son risque. Un plan rompu par la taille ne fait jamais attendre la semaine : il est rompu quel que soit le financement, et le net sous « Plan rompu » s’ajuste une fois son financement lu. Tant que se charge le financement d’un trade avec plan de la semaine qu’il pourrait encore faire basculer (plan tenu, ou rompu par la perte), tenus et rompus indiquent « une fois le financement chargé », y compris les plans rompus par la taille, plutôt qu’un verdict qui pourrait changer.',
              '**Ce qui n’est pas compté** — un trade ouvert il y a plus de 30 jours, ou avant la plus ancienne des 2 000 dernières exécutions que fournit Hyperliquid, n’est pas dans le journal, et la semaine dit combien de ses trades clôturés restent ainsi hors du compte. Chaque résultat est après frais et le financement des heures où le trade était ouvert ; l’Historique des trades montre les exécutions hors financement. Un trade dont le financement n’a pas chargé indique « hors financement ».',
              '**HIP-3** — un trade sur xyz, io, para ou mkts porte son financement comme tout autre. Sur un autre dex HIP-3, Hyperliquid ne fournit pas le financement en entier : un tel trade est seulement après frais, sa ligne indique « hors financement » et, ouverte, « Hyperliquid ne fournit pas en entier le financement de ce marché ».',
              '**Rien que des faits** — une tendance, c’est ce que le prix a fait, pas une prévision. Ni note, ni conseil.',
            ],
          },
        ],
      },
      { h2: 'Journal', id: 'journal-page' },
      { p: 'Chaque trade en entier, avec son graphique.' },
      {
        more: 'Détails',
        body: [
          { note: 'La page du journal n’est pas encore activée sur ce site.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) se trouve dans le menu à côté de Marchés et, sur téléphone, dans Moi, juste sous votre compte. Réel et démo sont séparés : la démo ne demande aucun wallet.' },
          {
            ul: [
              '**Un trade en entier** — RXN reconstitue chaque trade à partir de vos exécutions sur Hyperliquid, de la première à celle qui ramène la position à zéro : renforts, clôtures partielles et retournement par zéro compris. Le trade apparaît dès qu’il est clôturé.',
              '**Son graphique** — le graphique même du terminal, arrêté peu après le trade, avec ses outils : chaque exécution avec sa taille, l’entrée moyenne, et le stop et l’objectif du moment où chacun a été posé à celui où il a disparu.',
              '**Vos lignes** — les lignes tracées sur ce marché jusqu’à la clôture restent sur le graphique du trade, avec les paiements de financement et la période où le trade était ouvert. Un niveau tracé sur la fiche reste avec le trade.',
              '**Les secondes** — pour un trade de moins de 15 minutes, RXN garde les bougies d’une seconde reçues par la page de trading pendant le trade, de 2 minutes avant à 2 minutes après. Hyperliquid ne fournit rien de plus fin qu’une minute : si la page était fermée ou si c’était un autre appareil, la fiche le dit et affiche les minutes.',
              '**Son parcours** — sous le graphique, à quel point le trade était en gain et en perte à chaque instant, le plus fort de chacun avec son heure, et ce qu’a fait le prix après la sortie — par exemple, quand votre objectif aurait été atteint.',
              '**Son argent** — avant coûts ; frais Hyperliquid, frais de l’app et financement à part ; puis après coûts, au centime, tels qu’Hyperliquid les écrit. Le slippage par rapport au prix du ticket, là où cet appareil l’a gardé, et de combien le prix devait bouger pour couvrir les coûts.',
              '**Son financement** — de chaque heure où le trade était ouvert. Tant qu’il n’est pas lu, le trade indique « Après frais seulement » et pourquoi : clôturé il y a quelques minutes ; pas encore lu en entier, et la prochaine visite poursuit ; ou gardé à partir d’exécutions que Hyperliquid ne fournit plus.',
              '**HIP-3** — sur xyz, io, para et mkts, le financement compte comme sur les marchés de Hyperliquid. Un trade sur un autre dex HIP-3 est seulement après frais et dit que Hyperliquid ne fournit pas son financement en entier.',
              '**Plan face au réel** — un trade ouvert depuis le ticket avec un plan le garde : pourquoi, le stop, l’objectif et le risque. R est le résultat en unités de ce risque ; sans risque connu, pas de R.',
              '**Les faits de vos ordres** — renforcé au-delà du plan ; stop rapproché, déplacé au break-even ou éloigné ; clôturé par le stop, à l’objectif ou à la main avant l’objectif.',
              '**Vos notes** — raisons d’entrée et de sortie en un geste et les vôtres, une ligne, une note sur cinq et ce qu’il faut retenir. Elles vivent dans ce navigateur ; sur tous vos appareils — [Notes sur tous vos appareils](/docs/portfolio#journal-notes).',
              '**Les chiffres** — sur 7 jours, 30 jours ou tout : le résultat après coûts, la part de trades gagnants, le gain et la perte moyens, le gain pour chaque dollar de perte, la plus forte baisse, le résultat cumulé et chaque jour du mois.',
              '**Rien que des faits** — les heures sont à votre heure locale. Ni note ni conseil ; une perte est montrée aussi clairement qu’un gain.',
              '**Instantané du carnet (DOM)** — capture le carnet L2 Hyperliquid à l’entrée et à la sortie, synchronisé au replay pour revoir profondeur, spread et murs de liquidité.',
              '**Carte de trade** — téléchargez ou copiez en un clic une carte PNG 1200×675 affichant le résultat net, les frais, la version de stratégie et la part acheteuse du carnet à l’entrée.',
              '**Réel, Démo et Replay** — les trades réels, Démo et le Replay historique restent séparés afin que l’entraînement ne fausse jamais vos chiffres réels.',
            ],
          },
        ],
      },
      { h2: 'Où vous perdez de l’argent', id: 'journal-insight' },
      { p: 'Ce qui vous coûte de l’argent.' },
      {
        more: 'Détails',
        body: [
          { note: 'Cette partie du journal n’est pas encore activée sur ce site.', tone: 'off', when: '!journalInsight' },
          { p: 'Sur [rxn.gg/journal](/journal), à partir des mêmes trades : des filtres, trois conclusions en dollars, le prix des règles enfreintes, les trades par marché et dans le temps, chaque semaine et chaque jour, et un tableur.' },
          {
            ul: [
              '**Filtres** — marché, Long ou Short, gain ou perte, avec ou sans plan, une raison que vous avez marquée, règles respectées ou enfreintes. Les chiffres, les conclusions et la liste suivent tous le filtre.',
              '**Ce qui vous coûte de l’argent** — à partir de 30 trades sur la période ; en dessous, la page dit combien il en manque. Une conclusion compte 5 trades ou plus, a perdu de l’argent au total et a fait pire que votre trade moyen ; elle montre ce qu’ont donné les autres trades sans elle, et les trades qui la composent.',
              '**Trois types** — comment vous tradez (juste après une perte, en renforçant un trade perdant, avec une taille supérieure au double de l’habituelle, sans plan là où vous utilisez des plans), quand (une heure ou un jour de la semaine) et quoi (un marché ou une raison) : le plus coûteux de chacun.',
              '**Enfreindre vos propres règles** — un trade qui a dépassé la taille de son plan, perdu plus de 1,5 fois le risque du plan ou dont le stop a été éloigné du prix. La page montre ce qu’ont coûté ces trades et le résultat sans eux.',
              '**Mes règles** — avec elles, aussi un trade qui a perdu plus de 1,5 fois le risque par trade, s’est ouvert une fois la limite de perte du jour ou le budget de la semaine épuisés, ou n’avait pas de plan sous « Seulement avec un plan ». Vos règles sont mesurées telles qu’elles sont aujourd’hui.',
              '**Démo et autres comptes** — en démo, seul un stop éloigné davantage compte : la démo ne garde pas de plans. Sur le compte de quelqu’un d’autre comptent ses stops et les plans que cet appareil a gardés pour lui, jamais vos règles.',
              '**Détails** — le résultat par trade, les plus longues séries de gains et de pertes, combien de temps vous avez gardé les trades gagnants et perdants, et ce qu’ont pris les coûts : frais Hyperliquid, frais de l’app et financement à part. Puis par marché, Long et Short, l’heure et le jour d’ouverture (votre heure locale), la durée de détention, la taille et les raisons marquées.',
              '**Financement lu** — « Détails » indique pour combien de trades le financement a été lu ; sinon, il compte pour 0.',
              '**Jours et semaines** — chaque semaine face à la précédente, avec la tendance et contre elle, plans tenus et rompus, et chaque jour ; un jour ouvre ses trades.',
              '**Export** — les trades affichés, en CSV : heures en UTC et locales, entrée et sortie, taille, résultat avant coûts, les deux frais et le financement à part, résultat après coûts, R, la façon dont il s’est terminé, ce qu’il a enfreint et vos raisons. Créé dans votre navigateur, il n’est envoyé nulle part.',
              '**Le fichier** — un jour choisi dans le calendrier limite l’export à ce jour. Les heures locales portent leur décalage avec UTC, les raisons sont séparées par « | », et Excel ouvre le fichier avec ses lettres intactes.',
              '**Rien que des faits** — chaque nombre vient de vos trades. Un petit groupe n’est pas présenté comme un schéma récurrent ; ni conseil ni note.',
              '**Mémoire trader et Coach IA** — regroupe vos trades clôturés par marché, créneau local de 4 heures, respect des stratégies et erreurs répétées (dès 3 trades), avec un chat IA répondant uniquement à partir de vos chiffres.',
            ],
          },
        ],
      },
      { h2: 'Notes sur tous vos appareils', id: 'journal-notes' },
      { p: 'Sur tous vos appareils.' },
      {
        more: 'Détails',
        body: [
          { note: 'Les notes sur tous les appareils ne sont pas encore activées sur ce site : elles restent dans le navigateur où elles ont été écrites.', tone: 'off', when: '!journalStore' },
          { p: 'Une signature de votre wallet sur chaque appareil les garde sur tous vos appareils : pas de transaction, pas de gas, pas d’autorisation. Sans elle, et toujours en démo, les notes restent dans ce navigateur.' },
          {
            ul: [
              '**Gardé pour vous** — Hyperliquid ne fournit les bougies d’une minute que quelques jours, ainsi que les 2 000 derniers ordres et les 10 000 dernières exécutions d’un compte. Avec vos notes sur tous vos appareils, RXN garde de son côté les exécutions, le financement, le stop, l’objectif, les bougies d’une minute et les secondes de chaque trade.',
              '**Lu à temps** — quelques fois par jour, RXN lit les trades qu’aucun appareil n’a encore gardés : un trade plus ancien s’ouvre ainsi toujours avec son graphique.',
              '**Synchronisation de l’espace** — la même synchronisation cloud signée partage votre Plan du jour (★), vos stratégies, vos étiquettes et les alertes du screener entre ordinateur, web et téléphone.',
            ],
          },
        ],
      },
      { h2: 'Les modes de compte en clair', id: 'modes' },
      { p: 'Le mode de votre compte sur Hyperliquid, affiché dans le portefeuille, avec ce qu’il signifie pour votre marge en une phrase.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          { p: 'Hyperliquid propose trois modes de compte. RXN lit le vôtre sur Hyperliquid et l’affiche sur [rxn.gg/portfolio](/portfolio) et sous le ticket ; un geste montre ce qui distingue les trois.', when: '!ticket2' },
          { p: 'Hyperliquid propose trois modes de compte. RXN lit le vôtre sur Hyperliquid et l’affiche sur [rxn.gg/portfolio](/portfolio) ; un geste montre ce qui distingue les trois.', when: 'ticket2' },
          {
            ul: [
              '**Compte standard** — chaque plateforme de perpétuels a son propre solde, à part du spot. Les positions croisées d’une plateforme partagent son solde et sont liquidées ensemble ; une position isolée repose sur sa propre marge. Pas de plafond quotidien d’actions.',
              '**Compte unifié** — un solde par token, en spot : son USDC sert de marge aux perpétuels d’Hyperliquid et à chaque plateforme en USDC. Jusqu’à {unifiedActions} actions par jour.',
              '**Marge de portefeuille** — le spot et les perpétuels sont margés comme un seul portefeuille ; des tokens comme HYPE et BTC comptent dans la marge pour une part de leur valeur. Au-delà d’un ratio de marge de {pmLiquidation}, le compte peut être liquidé par tranches. Jusqu’à {unifiedActions} actions par jour.',
              '**Des faits seulement** — la ligne nomme votre mode et ce qui distingue les autres, sans conseil. Le mode est un réglage de votre compte sur Hyperliquid ; les clés de RXN ne le changent jamais.',
            ],
          },
        ],
      },
      { h2: 'Le risque de tout le compte', id: 'risk' },
      { p: 'Un seul écran pour toutes les plateformes : la marge avant la première liquidation, l’exposition par classe, le financement par jour et un test de résistance.' },
      {
        more: 'Comment ça marche',
        body: [
          { p: 'Sur [rxn.gg/portfolio](/portfolio), RXN lit vos positions sur Hyperliquid et sur chaque plateforme HIP-3 et les compte avec son moteur. Une pastille à côté de la valeur du compte dans le terminal dit la même chose.' },
          {
            ul: [
              '**Un chiffre** — de combien les prix peuvent bouger avant la première liquidation : un marché seul, une classe ou tous les prix ensemble.',
              '**Par classe** — crypto, actions, indices, matières premières, forex et le reste, long et short, avec le financement par jour en dollars.',
              '**Test de résistance** — tous les prix ou une classe, de 5, 10 ou 20 % à la baisse ou à la hausse : la variation, le compte après et ce qui est liquidé. Les positions croisées partagent le solde de leur plateforme — sur un compte unifié, celui de leur jeton — et partent ensemble.',
              '**Marge de portefeuille** — Hyperliquid n’y donne pas de prix de liquidation : la carte indique le ratio de marge de {pmLiquidation} au-delà duquel il liquide le compte par parties.',
              '**Non lu n’est pas « de la marge »** — si une plateforme ou les conditions d’un marché n’ont pas chargé, la puce dit « Incomplet », jamais « De la marge ».',
              '**Que des faits** — aux prix déplacés, avant toute liquidation ; aucun conseil.',
            ],
          },
        ],
      },
      { h2: 'Mes règles', id: 'my-rules' },
      { p: 'Un seul écran pour vos propres limites : budget de la semaine, risque par trade, limite quotidienne, « Seulement avec un plan », alerte de tendance, pause après Guard.' },
      { note: '« Mes règles » n’est pas activé sur ce site.', tone: 'off', when: '!plan' },
      { note: 'Version précoce : chaque ordre (ticket, carnet, graphique ou touche) et chaque grid appliquent les règles ; autres bots et agents ensuite.', tone: 'info', when: 'plan' },
      {
        more: 'Ce que fait chaque règle',
        when: 'plan',
        body: [
          {
            ul: [
              '**Où** — sur [Portefeuille](/portfolio), dans le ticket et, sur téléphone, dans **Moi**. Gardées dans ce navigateur pour ce wallet.',
              '**Budget de la semaine** — le maximum que la semaine peut perdre : trades clôturés, frais et funding, depuis lundi 00:00 sur votre appareil.',
              '**Risque par trade** — le maximum qu’un trade perd à son stop, frais et slippage compris. Laissé vide : {planRiskShare} du budget de la semaine.',
              '**Limite quotidienne** — la [même limite](/docs/trading#day-limit) que dans le ticket, jamais une deuxième.',
              '**Seulement avec un plan** — désactivé par défaut. Activé : un trade ne s’ouvre qu’avec un plan — pourquoi vous entrez, où vous avez tort, combien vous risquez.',
              '**Avertir contre la tendance** — activé par défaut : une ligne jaune, jamais un blocage. Une tendance, c’est ce que le prix a fait, pas une prévision.',
              '**Pause après Guard** — quand Guard clôture une position, aucune nouvelle entrée sur ce marché pendant {planPauses} h.',
              '**Plus strict tout de suite, plus souple dès lundi** ; la limite quotidienne, dès minuit. Clôturer, les stops, Guard et Panique fonctionnent toujours.',
            ],
          },
        ],
      },
      { h2: 'Garde-fou', id: 'safety' },
      { p: 'Pour qu’un trade n’en mange pas dix bons : des limites que tient le chemin de l’ordre lui-même.' },
      { note: 'Le garde-fou n’est pas activé sur ce site.', tone: 'off', when: '!safety' },
      {
        more: 'Comment ça marche',
        when: 'safety',
        body: [
          {
            ul: [
              '**Où** — dans [Mes règles](/docs/portfolio#my-rules), un groupe à part. Gardé dans ce navigateur pour ce wallet.',
              '**Depuis le journal** — **En faire une règle** prend votre plus longue série de pertes de la période et ouvre Mes règles avec une pause plus courte choisie ; vous enregistrez ou non.',
              '**Risque par trade** — un ordre dont le pire cas le dépasse : la perte à son stop, au déclenchement de Guard ou, sans aucun des deux, sa marge (isolée) ou tout le compte (croisée).',
              '**Trades par jour** — nouveaux trades ouverts à partir de zéro depuis minuit sur votre appareil, sur tous les marchés et dans toute application.',
              '**Pertes d’affilée** — après 2, 3 ou 5 trades perdants d’affilée, une pause de 1, 4 ou 24 heures sans nouveau trade ; chaque perte de plus la relance. Un trade à l’équilibre avant frais, ou un aller-retour au marché qui n’a perdu que le spread, n’est pas une perte.',
              '**Toujours signalé** — un ordre plus gros que le trade du jour qui vient de perdre (un retournement ne compte que ce qu’il ouvre au-delà de votre position), et renforcer une position perdante. Une position en baisse de moins que ses frais d’entrée et de sortie n’est pas encore en perte.',
              '**Mode strict** — désactivé par défaut. Désactivé : chaque constat est une ligne près du bouton et l’ordre part. Activé : un nouvel ordre qui ajoute du risque et enfreint l’un d’eux ne part pas. Fermer, réduire, les stops, Guard et Panique passent toujours.',
              '**Sans attente** — calculé sur votre appareil à partir de ce que la page a déjà lu : ni requête ni pause avant l’ordre.',
              '**Ce qu’il n’est pas** — une limite ne plafonne pas la perte elle-même : le glissement et une liquidation peuvent prendre plus que le stop. Elle ne retient que les ordres envoyés via RXN ; une autre application avec le même wallet n’est pas arrêtée, même si ses trades comptent.',
            ],
          },
        ],
      },
      { h2: 'Tendance et plan', id: 'plan' },
      { p: 'Trois voyants de tendance près de Long et Short, et un plan en trois lignes : pourquoi j’entre, où j’ai tort, où je prends.' },
      { note: 'La tendance et le plan dans le ticket ne sont pas activés sur ce site.', tone: 'off', when: '!plan' },
      {
        more: 'Comment ça marche',
        when: 'plan',
        body: [
          {
            ul: [
              '**Tendance** — hausse, baisse ou latéral sur des bougies Hyperliquid de 1 heure, 4 heures et 1 jour : la règle des agents de tendance de RXN. Ce qu’a fait le prix, pas une prévision.',
              '**Plan** — à un geste dans le ticket : pourquoi j’entre (tendance, niveau, actu, autre), où j’ai tort (votre stop ou celui de Guard), où je prends. RXN calcule la taille à partir de votre risque au stop, les deux frais et {planSlippage} de slippage dans chaque sens compris ; **Utiliser** met la taille, le stop et le take dans le ticket.',
              '**Seul le plan de maintenant** — au milieu du carnet à l’instant où vous appuyez. Sans y toucher pendant {planKeep} minutes, la carte repart de zéro.',
              '**Plan seulement** — désactivé par défaut. Activé dans [Mes règles](/docs/portfolio#my-rules) : un trade ne s’ouvre qu’avec un plan de son marché et de son côté, jamais plus grand que le plan.',
              '**Vos règles retiennent le bouton** — aussi un budget de la semaine épuisé et la pause après Guard, avec l’heure de réouverture ; le lancement d’un grid les entend comme la position qu’il peut construire. Fermer, les stops, Guard et Panique passent toujours.',
              '**Des lignes jaunes, jamais un blocage** — contre la tendance sur les trois ; Guard a fermé ce marché et ce côté {planReentry} fois en {planReentryHours} heures ; de l’argent ajouté après la limite de perte du jour ; une position de nuit ({planNight}, dès {planNightLead} heures avant) : où est votre sortie, le financement, la pire nuit des {planNights} dernières.',
              '**À vous, pas un conseil** — RXN dit ce qu’a fait le prix et ce que risque le plan. Aucun gain n’est promis.',
            ],
          },
        ],
      },
      { h2: 'Espaces d’équipe', id: 'teams' },
      { p: 'Pour un fonds, un desk ou une DAO : plusieurs comptes, des rôles, des limites communes et un seul journal.' },
      {
        more: 'Comment cela fonctionnera',
        body: [
          {
            ul: [
              '**Sous-comptes** — ceux d’Hyperliquid, ouverts une fois qu’un compte a assez tradé ; une seule clé peut signer pour tous.',
              '**Rôles** — qui peut trader et qui peut seulement regarder ; chaque membre signe avec son propre wallet.',
              '**Limites communes** — une limite quotidienne et des mandats sur tous les comptes de l’équipe.',
              '**Un seul journal** — chaque trade de chaque membre, au même endroit.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Prédictions',
    description: 'Les marchés de prédiction sur RXN : issues HIP-4 d’Hyperliquid et, via AGG, Polymarket et d’autres — paiement d’une part, frais, couvertures, radar des cotes.',
    lead: 'Achetez Oui ou Non sur une élection, un match, un prix à une date — avec le même solde que vos perpétuels.',
    blocks: [
      {
        steps: [
          { title: 'Choisissez une issue', text: 'Crypto, sport, macro et marchés, chacune avec sa probabilité.' },
          { title: 'Achetez Oui ou Non', text: 'Le prix d’une part, de 0 à {sharePays}, se lit comme la probabilité du marché.' },
          { title: 'Attendez, ou vendez avant la fin', text: 'Une part gagnante rapporte {sharePays} ; une part perdante, rien.' },
        ],
      },
      { scheme: 'outcome', labels: ['{exShare} la part ≈ {exChance} de chances', 'Votre côté gagne : {sharePays} par part', 'Votre côté perd : rien'], caption: 'Ni levier ni liquidation : vous ne pouvez perdre que ce que vous avez payé.' },
      { note: 'L’onglet Prédictions ne permet pas de trader sur ce site.', tone: 'off', when: '!predictions' },
      { h2: 'Comment fonctionne un marché de prédiction', id: 'how' },
      { p: 'On échange des parts **Oui** et **Non** de chaque issue dans un carnet. Le prix est la probabilité du marché, pas une prévision.' },
      {
        more: 'Probabilité, marchés peu liquides et vente anticipée',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'L’onglet Prédictions : des événements par thème, le premier avec sa probabilité dans le temps et ses prix Oui et Non.',
            alt: 'L’onglet Prédictions du terminal RXN : Événements à côté de Fast, Radar et Bots, un champ de recherche, des onglets d’événements tendance, bientôt terminés, nouveaux et enregistrés, des filtres par thème, et l’événement principal — BTC au-dessus d’un prix à une heure donnée — avec sa probabilité, ses prix Oui et Non et son graphique.',
          },
          { p: 'Chaque question a des issues ; chaque issue a un côté **Oui** et un côté **Non**, échangés entre personnes dans un carnet. Le prix d’une part, de 0 à {sharePays}, se lit comme la probabilité selon le marché : {exShare} correspond à environ {exChance}. Si votre côté gagne, chaque part rapporte {sharePays} ; s’il perd, rien. Vous pouvez vendre avant la fin au prix du moment. Il n’y a ni levier ni liquidation.' },
          { p: 'La probabilité affichée par RXN est le milieu du carnet quand le spread fait au plus 10 points (10¢) ; sinon, RXN indique « Marché peu liquide », et sans carnet, il affiche le dernier trade, présenté comme tel. C’est une lecture du prix du marché, ni une prévision ni un conseil. Un bouton montre toujours le prix auquel un côté est proposé. Quand le carnet est peu liquide, il indique « Illiquide » à la place du gain ; seul un côté proposé à 97¢ ou plus dans ce cas, ou que personne ne propose, n’affiche pas de prix. Le carnet d’ordres de l’événement montre tous les ordres.' },
        ],
      },
      { h2: 'Les marchés d’issues d’Hyperliquid', id: 'hip4' },
      { p: 'Ils se négocient sur Hyperliquid même, sur votre propre compte, avec le même wallet et la même clé que les perpétuels.' },
      {
        more: 'Soldes, frais et règlement',
        body: [
          { p: 'Catégories telles qu’Hyperliquid les classe : crypto, sport, macro, marchés. Les parts s’achètent avec vos USDC spot et figurent parmi vos soldes ; quand le solde spot ne suffit pas, le ticket propose d’y transférer des USDC en une signature.' },
          {
            ul: [
              'Frais RXN : {hip4BuyFee} à l’achat ; {hip4SaleFee} sur une vente susceptible de prendre, 0 en post-only.',
              'Hyperliquid : pas de frais à l’achat ; une vente, et un règlement gagnant, paient les frais spot d’Hyperliquid comme une vente qui prend.',
              'Avant la signature, le ticket montre les frais RXN en dollars, ce que l’achat prélève en tout et ce que rapporte un gain, tous frais déduits ; il s’ouvre sur la plus petite somme que le marché accepte.',
              'Le règlement est automatique, sur votre compte, quand Hyperliquid règle l’issue.',
            ],
          },
        ],
      },
      { h2: 'AGG : Polymarket et d’autres', id: 'agg' },
      { p: 'Via **AGG**, RXN affiche des événements de Polymarket et d’autres plateformes ; ceux de {aggViewOnly} sont en consultation seule.', when: 'agg' },
      { note: 'Non listé ici : Prédictions montre les marchés Hyperliquid. L’acheté via AGG reste dans Les miennes.', tone: 'off', when: '!agg' },
      {
        more: 'Quatre étapes avec AGG, et sa limite',
        body: [
          { p: 'Via **AGG** (agg.market), RXN affiche des événements de Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX et d’autres plateformes dans les mêmes cartes. Chaque carte indique où elle est réglée — « Réglé sur Polymarket · via AGG » — et les règles propres à la plateforme sont derrière « i ».' },
          { p: '{aggViewOnly} ne s’exécutent qu’avec votre propre clé sur la plateforme, que RXN ne détient pas : leurs événements indiquent **Consultation seule** et n’ont pas de bouton d’achat.' },
          { p: 'Pour l’instant, un achat depuis votre propre wallet passe par {aggBuyVenues} ; une autre plateforme s’y ajoute une fois tout son parcours vérifié ici.', when: 'aggSelf' },
          {
            ol: [
              '**Connectez-vous avec votre wallet** — une signature de texte (SIWE), sans transaction.',
              '**Alimentez votre compte AGG** — AGG donne à votre wallet sa propre adresse de dépôt pour des USDC sur les réseaux qu’il indique (Arbitrum et Base d’abord).',
              '**Achetez** — saisissez le montant ; RXN obtient une cotation en direct : les parts, le prix, ce que vous recevez si vous gagnez, et chacun des frais. Vérifiez, puis confirmez.',
              '**Retirez** — uniquement vers le wallet avec lequel vous vous êtes connecté. [Retirer d’AGG](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Connectez-vous avec votre wallet** — une signature de texte (SIWE), sans transaction.',
              '**Achetez** — saisissez le montant ; RXN obtient un prix en direct calculé sur votre compte Hyperliquid et votre wallet : parts, prix, gain et chaque frais. Vérifiez, puis confirmez.',
              '**Signez chaque étape** — votre wallet signe l’ordre et ce que demande le marché, chaque étape nommée ; une approbation est une transaction que vous envoyez.',
              '**Vos parts** — sur votre propre compte auprès du marché.',
            ],
            when: 'aggSelf',
          },
          { p: 'Un premier achat exécuté sur Hyperliquid demande une signature de plus : une clé qui permet à AGG de passer des ordres sur tout votre compte Hyperliquid, perpétuels compris, pendant {aggKeyDays} jours. Elle ne peut jamais retirer, reste scellée dans votre navigateur, et vous pouvez la désactiver.', when: 'aggHlKey' },
          { p: 'Un ordre AGG peut dépenser au plus {aggMax}, frais compris, avec un slippage jusqu’à 2%.' },
        ],
      },
      { h2: 'Encaisser', id: 'cash-out' },
      { p: '**Les miennes** liste ce que vous détenez ; **Encaisser** en vend une partie ou la totalité.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!cashOut' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Les miennes** — les issues Hyperliquid que vous détenez, et celles d’AGG si vous vous êtes connecté sur Prédictions : le côté, les parts, le prix moyen et le prix actuel, la valeur et le résultat en dollars et en pourcentage — une perte aussi clairement qu’un gain. La somme d’Hyperliquid s’entend après les frais d’une vente, celle d’AGG à son prix avant frais ; les deux ne sont jamais additionnées. Ce qui est terminé figure en dessous.',
              '**La portion** — 25, 50 ou 75%, ou Max. Seules les portions qu’une vente peut prendre maintenant sont proposées. Avant d’appuyer : ce que vous recevez, les parts, chacun des frais et ce que vous gardez ; le reste sous **Détails**.',
              '**Garder jusqu’au résultat** — une position qu’aucune vente ne peut prendre maintenant le dit, avec la raison : elle vaut moins que la vente minimale, personne n’achète, ou ses parts sont dans un ordre ouvert. Elle est réglée avec son marché quand même.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Qui signe** — votre clé RXN, comme pour tout ordre : le trading doit donc être activé. La vente est un ordre limite qui prend ce que le carnet offre à son prix ou mieux, et rien de plus. Quand vous appuyez, les chiffres sont recalculés sur le carnet de cet instant : si quelque chose a bougé, rien n’est envoyé.',
              '**Où va l’argent** — sur votre solde spot sur Hyperliquid.',
              '**Frais** — les frais spot d’Hyperliquid comme une vente qui prend, et ceux de RXN, {hip4SaleFee}. Une portion qui vaut moins que la vente minimale d’Hyperliquid, {cashOutLeast}, n’est pas proposée.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**Le prix** — la cotation d’AGG lui-même pour la portion : les frais de la plateforme et le gas ; RXN ne prend rien sur une vente. Une portion qui vaut moins de {aggLeast} n’est pas proposée.',
              '**Depuis votre solde AGG** — RXN passe la vente via AGG avec votre session AGG : rien à signer. L’argent va sur votre solde AGG.',
              '**Depuis votre propre wallet Polymarket** — votre wallet signe chaque étape, et RXN tient chacune à cette vente : son jeton, ses parts et le minimum qu’une part peut rapporter. L’argent reste dans ce wallet ; [Retirer](/docs/predictions#agg-withdraw) vous l’envoie.',
              '**Où** — seulement là où le trading AGG est ouvert, pour le wallet connecté sur Prédictions. Tant qu’AGG trade en fictif, les chiffres et ce qui a été vendu indiquent **Fictif**.',
            ],
          },
        ],
      },
      { h2: 'Retirer d’AGG', id: 'agg-withdraw' },
      { p: 'Uniquement vers le wallet avec lequel vous vous êtes connecté.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'Comment ça marche',
        body: [
          { h3: 'Depuis votre propre wallet Polymarket' },
          { note: 'Pas activé sur ce site.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Où** — là où un achat se paie depuis votre propre wallet, **Les miennes** dans l’onglet Prédictions affiche votre **Portefeuille Polymarket** dès qu’il contient au moins {aggWithdrawLeast} : les achats y puisent, et l’argent d’une vente y arrive. **Retirer** est sur sa carte.',
              '**Avant de signer** — le montant (Tout le retire en entier) et les chiffres d’AGG pour ce montant : ce qui arrive et les frais. RXN ne prend rien sur un retrait.',
              '**Qui signe** — votre wallet, sur Polygon, à chaque étape que demande AGG. RXN vérifie d’abord chaque étape : elle ne peut payer que depuis ce wallet, uniquement vers votre propre adresse, et pas plus que ce que vous avez demandé. Tout le reste n’est pas signé, et le retrait s’arrête.',
              '**Où il va** — vers votre propre adresse sur Polygon. À la fin s’affichent ce qui est arrivé et sous quel jeton : USDC, ou USDC.e ou pUSD si c’est ce qui est arrivé. Pour des USDC, **Le passer sur Hyperliquid** ouvre le pont ; les déplacer depuis Polygon demande un peu de POL pour le gas.',
              '**Argent réel uniquement** — tant qu’AGG trade en fictif, il n’y a rien de réel à retirer.',
            ],
          },
          { h3: 'Depuis votre solde AGG' },
          { note: 'Pas activé sur ce site.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Où** — la carte du solde AGG au-dessus de l’achat d’un événement AGG, avec **Ajouter** et **Retirer**.',
              '**Avant de confirmer** — le montant, le réseau (parmi ceux qu’AGG indique), ce qui arrive, les frais et le délai approximatif. Si ce qui arrive baisse avant l’envoi, vous voyez le nouveau chiffre et confirmez à nouveau. RXN ne prend rien sur un retrait.',
              '**Qui signe** — personne : votre session AGG, scellée par RXN, le demande à AGG, sans clé ni signature. Il va toujours vers le wallet avec lequel vous vous êtes connecté ; vers un autre réseau que celui où un smart wallet s’est connecté, vous confirmez d’abord que vous contrôlez aussi cette adresse là-bas.',
              '**Il reste ouvert** — même avec le trading désactivé. Tant qu’AGG trade en fictif, ni Ajouter ni Retirer ne sont proposés.',
              '**Suivi jusqu’au bout** — la carte suit le retrait jusqu’à ce qu’AGG le règle ; tant que son état n’est pas connu, aucun nouveau ne commence.',
            ],
          },
        ],
      },
      { h2: 'Pays', id: 'countries' },
      { p: 'Certains lieux sont fermés aux prédictions ; vous seul êtes responsable de vérifier qu’elles sont permises là où vous êtes.' },
      {
        more: 'Plateforme par plateforme',
        body: [
          { p: 'RXN, AGG et chaque plateforme ferment leurs propres lieux, et les conditions en vigueur de la plateforme priment — [Juridictions restreintes](/restricted#predictions).' },
          {
            table: {
              head: ['Plateforme', 'Indisponible en'],
              rows: [
                ['Toutes les prédictions sur RXN', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG et chaque plateforme via AGG', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Couvrir avec un événement', id: 'hedge' },
      { p: 'Assurez une position perpétuelle avec un événement de prix sur le même actif, dans un ticket et avec une seule vérification.' },
      {
        more: 'Comment cela fonctionnera',
        body: [
          { p: 'Quand un marché a un événement de prix avec un carnet — par exemple « BTC au-dessus d’un niveau à une date » —, la position et le ticket proposeront **Couvrir avec un événement**. Le ticket montrera côte à côte ce que perd la position si le prix finit au-delà du niveau, et ce que rapportent alors les parts de l’événement, tous frais compris. Vous vérifiez les deux et signez une seule fois.' },
          { note: 'Une couverture est une assurance qui a un prix : si l’événement n’arrive pas, ce que vous avez payé pour les parts est perdu.', tone: 'warn' },
        ],
      },
      { h2: 'Page de l’événement', id: 'event' },
      { p: 'À côté de la probabilité d’un événement : ce qu’il y a de nouveau, une alerte quand la probabilité bouge et un perpétuel contre votre pari.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!predictEvent' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Quoi de neuf** — une ligne au-dessus du graphique : le dernier fait du fil de marché de RXN pour l’actif que suit l’événement (une publication, une cotation, un financement inhabituel, un fort mouvement, un article), ou la date au calendrier de la décision de la Fed, de l’inflation ou de l’emploi aux États-Unis dont parle l’événement. Rien de neuf, pas de ligne.',
              '**M’alerter** — la cloche à côté de l’étoile : « bouge de N points » (de 1 à 50, à chaque fois, compté depuis la dernière alerte, au plus une fois toutes les 5 minutes) ou « atteint X % » (une fois).',
              'Seul compte le milieu d’un carnet large de 10 points au plus ; un carnet trop mince ne dit rien. Envoyée par vos notifications tant que RXN est ouvert ; vos alertes figurent sous les chiffres de l’événement et sur le radar des cotes, chacune se supprime d’un geste.',
              '**Couvrir avec un perpétuel** — seulement face à un vrai pari : vos parts d’un événement de prix qui suit un perpétuel de Hyperliquid, ou le montant que vous tapez quand l’achat est ouvert ici ; jamais en Demo, et sur AGG seulement quand il traite de l’argent réel.',
              '**Combinés** — plusieurs événements pour un seul paiement ne sont pas proposés : AGG cote un résultat à la fois.',
            ],
          },
          { p: '**Intégrer cet événement** — une ligne pour n’importe quel site ou blog : la probabilité, un petit graphique et un bouton pour trader sur RXN, avec votre code partenaire. [Widgets](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'Au pire, le prix dépasse la liquidation du perpétuel et revient avant la clôture : vous perdez le pari et la marge du perpétuel. Le perpétuel a aussi des frais et du funding.', tone: 'warn' },
          { h3: 'Couvrir avec un perpétuel' },
          {
            ul: [
              'Le perpétuel vient du modèle du radar de probabilités sur la façon dont le pari bouge maintenant, réduit jusqu’à ce que sa marge isolée ne dépasse pas ce que le pari peut encore gagner : il ne peut donc jamais perdre davantage.',
              'Avant toute ouverture, la carte montre la perte maximale du perpétuel, la part du mouvement du pari qu’il couvre et le mouvement auquel il est liquidé. Pas proposé dans la dernière heure, ni tant que vous détenez déjà ce perpétuel : un ordre s’ajouterait à cette position dans son propre mode de marge. Le ticket s’ouvre en marge isolée.',
              '« Ouvrir dans le ticket » remplit le ticket du terminal ; vous le vérifiez avec ses frais, son funding et son prix de liquidation.',
            ],
          },
        ],
      },
      { h2: 'Plus gros gain et plus grosse perte', id: 'day' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!predictDay' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Quoi** — un bandeau au-dessus de la vitrine\u202f: le plus gros gain des dernières 24 heures sur les marchés de prédiction et, à côté, la plus grosse perte sur les mêmes marchés.',
              '**D’où** — données publiques de Polymarket. Polymarket classe les plus gros gains individuels des marchés réglés dans les dernières 24 heures\u202f; les pertes ne sont pas classées, la perte est donc cherchée parmi les détenteurs des marchés où ces gains ont été réglés.',
              '**Tout le portefeuille** — chaque carte est le résultat complet d’un portefeuille sur son marché\u202f: tous les côtés qu’il a tenus, ouverts et clos, avec la mise, ce qui est revenu et le portefeuille, abrégé. Une couverture qui a perdu un côté et gagné plus sur l’autre n’est pas une perte.',
              '**Hyperliquid** — ses marchés d’événements ne publient pas les détenteurs d’un marché réglé, le bandeau n’en a donc pas encore.',
              '**Rien à montrer** — pas de bandeau. Lu au plus toutes les cinq minutes, quelques requêtes au marché à chaque fois.',
              '**Partager** — publie le gain sur X avec un lien vers l’onglet des prédictions.',
            ],
          },
          { note: 'Le résultat d’un autre n’est pas une prévision\u202f: il ne dit rien du prochain marché.', tone: 'warn' },
        ],
      },
      { h2: 'Analyse', id: 'brief' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!predictBrief' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Sur quoi vous pariez** — ce que veulent dire Oui et Non, qui règle et selon quelle source, quand tombe le résultat et ce qui compte : temps réglementaire ou prolongation, moyenne d’un prix sur quelques secondes.',
              '**Prix actuel** — la probabilité, sa variation sur une heure, un jour et une semaine, le plus haut et le plus bas de la semaine. Pour le prix d’une crypto : la distance au niveau, et dans quelle part des périodes passées de même durée elle a bougé autant — un décompte de ses propres bougies, pas une prévision.',
              '**Ce que cela coûte** — sur la somme saisie, ou une somme type : parts, paiement en cas de gain, frais d’Hyperliquid et de RXN à l’achat et à la vente, l’effet de votre propre ordre sur le prix, et le prix auquel une vente avant le résultat rend ce que vous avez payé.',
              '**Ce qui peut mal tourner** — seulement ce que montrent les données : peu d’ordres pour revendre, peu de temps, un prix en bout d’échelle, une source hors d’Hyperliquid, et toute la mise perdue en cas de perte. Pas de données, pas de carte.',
              '**Prix d’une crypto** — une ligne vers le perpétuel de la même crypto : ici, la perte s’arrête à la mise et rien n’est liquidé ; un perpétuel a un levier, une liquidation et un financement.',
            ],
          },
        ],
      },
      { h2: 'Screener de prédictions', id: 'screener' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!predictScreener' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Sélections** — un clic, une sélection, chacune dans son propre ordre.',
              '**Bouge maintenant** — la probabilité a bougé d’au moins 1 point dans l’heure ou 3 sur la journée, en points, jamais en pourcentage du prix.',
              '**Pic de volume** — la journée au moins deux fois l’habituel : la médiane de la même journée sur la semaine d’avant.',
              '**Bientôt le résultat** — résultat attendu dans moins d’un jour, avec un compte à rebours.',
              '**Gros ordres possibles** — au moins 1 000 $ passent dans 1 % avec un écart d’au plus 1 ¢.',
              '**Événement contre perpétuel** — événements de prix seulement : au moins 1 point entre la probabilité et le modèle du perpétuel.',
              '**Presque décidé** — un côté à 90 % ou plus ; **50 / 50** — à 5 points au plus de la moitié.',
              '**Le tableau** — l’événement et son côté, la probabilité, son mouvement sur 1 h et 24 h, le volume du jour, l’écart en cents, ce qui passe en un seul achat avant que son prix moyen dépasse de 1 % le meilleur, le temps restant et la classe.',
              '**Trier et filtrer** — par n’importe quelle colonne, par classe, par mots et par volume minimum ; l’ordre tient tant que le pointeur survole le tableau. Sur téléphone, des cartes.',
              '**Marchés peu liquides** — achat et vente à plus de 10 points l’un de l’autre : pas de probabilité, masqués sauf si vous les affichez.',
              '**Une ligne** ouvre son événement avec le ticket sur le côté qu’elle montre.',
              '**D’où viennent les chiffres** — une lecture d’Hyperliquid pour tous toutes les quelques secondes ; les carnets et les bougies horaires des marchés les plus actifs sur le serveur de RXN, les carnets des lignes à l’écran en direct dans votre navigateur.',
            ],
          },
          { note: 'Des données, pas des conseils : une sélection ne fait que trier les chiffres du marché et ne dit rien de l’issue d’un événement.', tone: 'warn' },
        ],
      },
      { h2: 'Radar des cotes', id: 'radar' },
      { p: 'Un même événement sur deux plateformes à des probabilités différentes : RXN montre l’écart, l’argent derrière chaque côté et ce qui reste après les frais.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!radar' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Un même événement, ou pas de comparaison** — deux marchés ne comptent comme un même événement que si la question, l’issue, l’heure, la source et les règles sont connues et identiques. Les ressemblants sont listés à part, avec la raison : « Diffère : source, règles ». En sport et en esport, si AGG décrit en des mots différents les sources de deux plateformes mais que les deux citent le même site pour le résultat et rien d’autre (gol.gg, espn.com), c’est une seule source. Jamais en crypto ni sur les marchés : une même bourse peut se lire de deux façons.',
              '**Où il cherche** — les plateformes HIP-4 d’Hyperliquid qui listent la même question, et les marchés qu’AGG apparie entre Polymarket, Kalshi et d’autres, avec ce qu’AGG dit de leur règlement.',
              '**L’écart** — la probabilité de chaque plateforme (le milieu de son carnet, écart de 10 points au plus) sur une même échelle, et l’écart en points. Un marché peu liquide, ou un prix donné par une plateforme il y a plus de deux minutes et demie, n’a pas d’écart ; les prix d’AGG affichent leur heure.',
              '**Argent et frais** — l’argent à 2¢ du meilleur prix de chaque côté, et ce qui reste après les frais des deux côtés, seulement si les deux plateformes indiquent leurs frais. Une plateforme via AGG indique ses frais dans une cotation : son ticket les affiche.',
              '**L’événement face au perpétuel** — pour un événement de prix d’Hyperliquid, la probabilité de l’événement face à celle qu’impliquent le prix de son perpétuel et sa volatilité sur deux jours. Un modèle, pas une prévision.',
              '**Alertes** — « M’alerter » quand l’écart entre deux plateformes dépasse N points, pour les événements sur le prix d’un actif (crypto et marchés) qui ne se terminent pas dans moins de 15 minutes, tant que RXN est ouvert. Le modèle du perpétuel n’alerte que si vous l’activez.',
            ],
          },
          { note: 'Il y a un risque : chaque plateforme règle selon ses règles et à sa propre date, les prix bougent avant que le second ordre soit exécuté, et l’argent reste sur deux plateformes jusqu’à ce que les deux règlent. Le radar ne fait que lire ; il ne trade jamais.', tone: 'warn' },
        ],
      },
      { h2: 'Bot en échelle', id: 'ladder-bot' },
      { p: 'Achète les deux côtés d’une question de prix par échelons et garde ses parts jusqu’au résultat.' },
      { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'Comment la Démo compte',
        body: [
          {
            ul: [
              '**Où il tourne** — sur les questions de prix courtes de Hyperliquid (« BTC au-dessus d’un niveau à une heure donnée »), en Démo : des ordres sur le papier face au carnet réel, gardés dans votre navigateur. Pas de portefeuille, rien n’est signé, rien n’est envoyé.',
              '**L’échelle** — un ordre à chaque cent à partir du meilleur prix d’achat de chaque côté vers le bas, chacun de {minOrder}, le plus petit ordre de Hyperliquid, ou un peu plus, car les parts sont entières, dans un seul budget pour le marché et pour la journée. Un échelon exécuté n’est pas reposé. Si un côté se traite à 99¢ ou plus, l’autre n’a pas de place et rien n’est posé : une échelle a besoin des deux côtés. Chaque côté porte à peu près les mêmes dollars : l’un a au plus un ordre d’avance sur l’autre.',
              '**Avant la fin** — une minute avant la fin de la question, tous les ordres sont retirés. Ce qui a été acheté reste jusqu’au résultat : une part gagnante paie {sharePays}, une part perdante rien.',
              '**La dernière exécution** — le départ montre la dernière exécution terminée dans ce navigateur : le côté gagnant, ce qu’elle a payé et le net ; une perte se voit autant qu’un gain.',
              '**Frais affichés** — ceux qu’une exécution réelle paierait : les frais de RXN sur chaque achat et ceux de Hyperliquid sur un paiement gagnant.',
              '**Ce que la Démo ne peut pas savoir** — un ordre sur le papier n’est exécuté que lorsque le marché offre son prix ; quand RXN ne tourne pas, les ordres restent dans le carnet, comme des ordres réels, et au retour la Démo ne compte que ceux au prix qu’elle trouve ou au-dessus : un prix parti puis revenu n’est pas vu ; le résultat est lu sur le prix de l’actif à la fin et n’est pas annoncé quand ce prix est au niveau.',
            ],
          },
          { note: 'Il y a un risque : si un seul côté est exécuté et qu’il perd, ces parts ne paient rien. Une exécution peut perdre au plus son budget. Une exécution en Démo est une simulation, pas des résultats. Les ordres sont égaux en dollars, pas en parts : même avec les deux côtés exécutés, un résultat peut perdre.', tone: 'warn' },
        ],
      },
      { h2: 'Échelle en réel', id: 'ladder-bot-live' },
      { p: 'De vrais ordres sur Hyperliquid, dans votre budget.' },
      {
        more: 'Détails',
        body: [
          {
            ul: [
              '**Où il tourne** — sur les marchés d’issues de Hyperliquid lui-même où il reste plus de quelques minutes, depuis le tableau Bots de Prédictions : Démo ou Réel au-dessus. Il faut à la fois une version qui trade et l’interrupteur du site lui-même.',
              '**Avant le départ** — vous choisissez un marché, un budget et la taille de chaque ordre ({minOrder}, $25 ou $50). Le tableau affiche combien d’ordres partent maintenant, le maximum que l’exécution peut dépenser — son budget, frais compris —, les frais de RXN au plus, ceux de Hyperliquid sur un gain, et le fait que les parts peuvent perdre toute leur valeur.',
              '**Les ordres** — chacun est un achat limite post-only, le même ordre que celui qu’envoie le ticket d’un événement, signé par la clé RXN dans votre navigateur. Ils sont posés à un cent d’écart à partir du meilleur prix d’achat de chaque côté vers le bas, les deux côtés à peu près égaux en dollars, chacun d’au moins {minOrder} en parts entières. Ce qui est acheté et ce qui attend ne dépassent jamais le budget. Un échelon exécuté n’est pas reposé.',
              '**L’argent** — il vient de vos USDC spot sur Hyperliquid. Le bot ne déplace rien entre les soldes et n’envoie rien nulle part ; si le spot ne couvre pas le budget, il ne démarre pas.',
              '**Arrêter** — retire tous les ordres en une seule action. Une minute avant la fin du marché, tous les ordres sont retirés d’eux-mêmes. Les parts achetées restent jusqu’au résultat : {sharePays} chacune si leur côté gagne, rien s’il perd.',
              '**La page** — les ordres restent sur Hyperliquid même page fermée, et rien ne les retire alors. À la réouverture, le bot demande à Hyperliquid chacun de ses ordres par son propre id et continue ; un ordre dont la réponse s’est perdue est redemandé, jamais envoyé deux fois. Un seul onglet mène une exécution.',
              '**Ce qui l’arrête de lui-même** — la dernière minute du marché, l’interrupteur coupé, un ordre retiré hors du bot (Panique, à la main), un refus que l’attente ne réglera pas, ou le quota de requêtes de Hyperliquid arrivé à la réserve gardée pour Guard et Panique.',
              '**Frais** — les frais de RXN sur chaque achat sont ceux que le ticket annonce pour le même ordre, jamais un chiffre propre au bot. Hyperliquid ne prend rien sur un achat et prend ses frais sur un paiement gagnant.',
            ],
          },
          { note: 'Il y a un risque : les parts achetées peuvent perdre toute leur valeur. Si un seul côté est exécuté et qu’il perd, l’exécution perd ce qu’elle a payé ; elle peut perdre au plus son budget. Rien ici ne promet un gain.', tone: 'warn' },
        ],
      },
      { h2: 'Frais', id: 'fees' },
      { p: 'RXN prend {hip4BuyFee} sur un achat HIP-4, {hip4SaleFee} sur une vente HIP-4 susceptible de prendre, {aggFee} sur un achat AGG, et rien sur une vente AGG.' },
      {
        more: 'Tous les frais',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Autres'],
              rows: [
                ['Achat HIP-4', '{hip4BuyFee}', 'Hyperliquid : rien à l’achat'],
                ['Vente HIP-4 ou règlement gagnant', '{hip4SaleFee} sur une vente ; 0 sur un règlement', 'Frais spot d’Hyperliquid, comme une vente qui prend'],
                ['Achat AGG', '{aggFee} — sur {aggMax} : {exAggFee}', 'Les frais propres à la plateforme, le gas et un éventuel bridge, affichés dans la cotation'],
                ['Vente AGG', '0', 'Les frais propres à la plateforme'],
              ],
            },
          },
        ],
      },
      { h2: 'Risques', id: 'risks' },
      { p: 'Une part peut perdre toute sa valeur, et un carnet peu liquide peut bouger vite sur une nouvelle.' },
      {
        more: 'Plateformes, règles et pays de résidence',
        body: [{ p: 'Les plateformes d’AGG règlent selon leurs propres règles et sur leurs propres blockchains ; RXN ne les gère pas et ne peut pas annuler un résultat. Là où les marchés de prédiction vous sont restreints, il vous revient de respecter les règles locales.' }],
      },
    ],
  },

  automation: {
    title: 'Automatisation et bots',
    description: 'Les bots de RXN, qui tradent dans un budget de perte que vous signez : Surveillance, DCA et Tendance, backtests, pilote automatique, bot en une phrase, place de marché.',
    lead: 'Des bots qui tradent pour vous dans les limites signées, d’abord en démo, sans jamais détenir votre argent.',
    blocks: [
      {
        steps: [
          { title: 'Choisissez ou décrivez un bot', text: 'Un modèle comme DCA, ou une phrase avec vos propres mots.' },
          { title: 'Testez, puis passez en démo', text: 'D’abord sur l’historique, puis aux prix en direct avec de l’argent fictif.' },
          { title: 'Signez ses limites', text: 'Le maximum qu’il peut perdre, ses marchés et son dernier jour.' },
        ],
      },
      {
        flow: [
          { title: 'Votre mandat', text: 'Signé dans votre wallet : budget de perte, marchés, levier, fin.' },
          { title: 'Le bot', text: 'Propose chaque ordre ; le moteur de RXN le vérifie au regard du mandat.' },
          { title: 'Votre compte', text: 'Les ordres partent avec une clé qui ne peut jamais retirer.' },
        ],
        caption: 'Un bot qui a épuisé son budget s’arrête. Une sortie — clôture, annulation, stop — n’est jamais bloquée.',
      },
      { h2: 'Le mandat', id: 'mandate' },
      { p: 'Chaque bot et chaque agent sur RXN trade sous un mandat que vous signez : ce qu’il peut perdre, où, avec quel levier et jusqu’à quand.' },
      { note: 'Un bot peut perdre tout son budget, et un gap au-delà d’un stop peut coûter davantage.', tone: 'warn' },
      {
        more: 'Ce que contient un mandat',
        body: [
          { scheme: 'can', labels: ['Un bot peut', 'Trader dans le mandat que vous signez', 'Il ne peut jamais', 'Retirer, ni envoyer un ordre que votre mandat interdit'], caption: 'Votre mandat fixe le budget de perte, les marchés, le levier et la fin ; une clôture, une annulation ou un stop n’est jamais bloqué.' },
          {
            ul: [
              '**Budget de perte** — le maximum qu’il peut perdre, compté sur les exécutions, les frais et le funding, plus le risque ouvert jusqu’à ses stops.',
              '**Marchés et actions** — seulement les marchés que vous autorisez, seulement les types d’ordres que vous autorisez.',
              '**Levier et durée** — un plafond de levier et un dernier jour ; ensuite, le bot n’ouvre plus rien.',
              '**Jamais** — un retrait ou un transfert : la clé qu’il utilise ne peut pas en signer, selon la règle même d’Hyperliquid.',
            ],
          },
          { p: 'Le moteur de RXN vérifie chaque ordre proposé par un bot au regard du mandat, avant sa signature. Un ordre hors mandat est refusé, et le refus est inscrit dans le journal du bot.' },
        ],
      },
      { h2: 'Page des bots', id: 'bots-page' },
      { p: 'Tous vos bots sur une seule page, rxn.gg/bots, avec un seul **Tout arrêter**.' },
      {
        more: 'Ce qu’elle contient',
        body: [
          { note: 'La page des bots n’est pas encore activée sur ce site : les bots se lancent dans l’onglet **Bots** du terminal.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Quatre chiffres en haut** — le résultat des bots depuis le lancement de chacun, ce qu’ils ont clôturé, ce que leurs positions ouvertes gagnent ou perdent au prix de marque, et le pire cas de tous : la somme des limites de perte de chaque bot. Pas une prévision.',
              '**Mes bots** — une carte par bot avec son état, sa règle et **Arrêter** ; un bot par crypto, car Hyperliquid tient une position par crypto. **Tout arrêter** retire les ordres de tous les bots ; les positions restent, chacune avec son stop.',
              '**Bot grid** — **Lancer un grid** ouvre un nouveau grid : il achète plus bas et vend plus haut dans une fourchette que vous choisissez. [Grid](/docs/tools#grid).',
              '**Grids prêts** — pour les cryptos populaires, l’amplitude d’un mois posée autour du prix actuel, du côté qui a fait mieux sur les 30 derniers jours face à sa pire baisse, tous les frais et le funding compris. Une simulation, pas des résultats.',
              '**Autres bots** — **DCA** se lance en mode démo ; **Copier un trader** mène à l’arène, où vous suivez un leader dans vos propres limites ; **En une phrase** mène au pilote automatique. Chacun n’apparaît que là où ce site l’a. [Copy trading](/docs/agents#copy), [Une phrase → un bot](/docs/automation#sentence).',
              '**Où chacun tourne** — en mode démo, dans cet onglet ou, là où ce site l’a activé, 24/7 sur le serveur de RXN : chaque carte le dit. Un bot réel dans un onglet tourne tant que RXN y est ouvert. TWAP et Chase sont des ordres du ticket, pas des bots : **Tout arrêter** les laisse.',
              '**Depuis Screener et Stratégies** — toute stratégie testée en Backtest ou Replay ouvre un brouillon pré-rempli Grid ou DCA avec actif, sens et limite de perte à vérifier et confirmer.',
            ],
          },
        ],
      },
      { h2: 'Surveillance', id: 'monitor' },
      { p: 'Des règles qui surveillent vos positions et le marché et vous préviennent — sans modèle d’IA, sans crédits, sans rien trader.' },
      {
        more: 'Ce qu’elle surveille, et comment elle vous prévient',
        body: [
          {
            ul: [
              '**Règles** — un niveau de prix, un mouvement rapide, un funding contre votre position, le chemin vers la liquidation, Guard déclenché, un événement du calendrier, un bot qui ne répond plus.',
              '**Où elle vous prévient** — sur la page et dans l’app web ; dans Telegram dès que vous le connectez sur [rxn.gg/portfolio](/portfolio) avec la signature de votre wallet ; par push sur votre téléphone même RXN fermé, là où le push est activé.',
              '**Silence la nuit** — de 23:00 à 07:00 dans le fuseau horaire de votre appareil, actif dès le départ ; Guard et la liquidation sonnent toujours.',
              '**Ce qu’elle ne fait jamais** — trader. Une règle peut ouvrir un ticket prérempli, que vous vérifiez et signez.',
              '**Plus tard** — un court résumé de ce qui a changé, rédigé par une IA à partir de ces faits et payé en crédits de l’Assistant.',
              '**Screener et Mes règles** — les alertes de prix ou de stratégie de rxn.gg/screener ainsi que les rappels de perte journalière, plafond de trades ou série de pertes partent directement vers votre Telegram lié.',
            ],
          },
        ],
      },
      { h2: 'Bots DCA et Tendance', id: 'dca-trend' },
      { p: 'DCA achète un montant fixe à intervalle régulier ; Tendance trade les cassures ou les croisements de moyennes.' },
      {
        more: 'Comment fonctionne chacun',
        body: [
          { note: 'En réel, ils attendent le pilote automatique, pas encore activé sur ce site : ici, ils tournent en mode démo.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — achète un montant fixe au rythme que vous choisissez, de chaque heure à chaque semaine, en post-only juste sous le prix ; long uniquement, à 1×. Il peut acheter davantage sur les baisses, le même montant à chaque fois, et clôture tout à votre ligne de stop.',
              '**Tendance** — il cherche une cassure de la fourchette des dernières bougies ou un croisement de moyennes, et ouvre avec son stop sur l’exchange, dimensionné pour que le stop perde ce que vous fixez par trade ; le signal inverse clôture. Dans un marché sans tendance, il perd : une série de petits stops. Guard protège chaque position qui peut être liquidée.',
              '**Où ils tournent** — en mode démo pour tous ; en réel, via le [pilote automatique](/docs/automation#autopilot) sur votre ordinateur, en accès anticipé là où il est activé.',
              '**Frais** — les ordres d’un bot paient les frais habituels de RXN, affichés dans son modèle avant le lancement. [Frais](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Test sur historique', id: 'backtest' },
      { p: 'Avant de trader, un bot tourne sur les prix passés : ce qu’il aurait fait, net de tous les frais et du funding.' },
      {
        more: 'Ce qu’un test montre, et ce qu’il ne peut pas montrer',
        body: [
          {
            ul: [
              '**Il montre** — les trades, le résultat net après frais et funding, le drawdown le plus profond et la pire semaine.',
              '**Il ne peut pas** — promettre l’avenir : les prix passés ne sont pas les prochains, et un test s’exécute sans le slippage d’un vrai carnet.',
              '**Jamais un classement** — un test est pour vous ; chaque classement public sur RXN vient d’exécutions réelles.',
            ],
          },
        ],
      },
      { h2: 'Pilote automatique sur votre ordinateur', id: 'autopilot' },
      { p: 'Vos bots tournent depuis cet onglet du navigateur ou dans l’app de bureau RXN — DCA et Tendance : un exécuteur, un journal, un **Tout arrêter**.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          { note: 'Pas encore activé sur ce site.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Cinq étapes pour démarrer** — choisissez un bot, réglez vos propres paramètres, testez-les sur les 30 derniers jours, lisez le mandat en clair, signez-le dans votre wallet. Chaque étape s’ouvre après la précédente ; de nouveaux paramètres demandent un nouveau test.',
              '**Un seul exécuteur** — une fenêtre fait tourner vos bots ; un autre onglet ou appareil les affiche et peut les arrêter. Le mandat nomme la clé RXN qui signe : une copie ailleurs ne peut pas faire tourner le même bot.',
              '**Chaque ordre vérifié avant sa signature** — jamais un retrait ni un transfert, seulement des ordres de trading, seulement les marchés de la liste de RXN, et dans le mandat : limite de perte, perte du jour, levier, rythme, position maximale. Un ordre refusé ne part pas, et le refus est inscrit dans le journal du bot avec la vérification qui l’a refusé.',
              '**Un stop à chaque exécution** — chaque entrée part avec son stop, et chaque étape vérifie que les stops sur Hyperliquid couvrent ce que le bot détient : une exécution sans stop en reçoit un à part, ou est fermée.',
              '**Tout arrêter** — annule chaque ordre des bots d’après la liste d’Hyperliquid elle-même et garde les stops des positions ouvertes jusqu’à ce que vous les fermiez ; un second bouton ferme aussi les positions des bots. Sur un appareil où aucun bot ne tourne, votre wallet peut remplacer la clé RXN, et les bots de votre ordinateur s’arrêtent.',
              '**Sa limite** — il tourne tant que votre ordinateur est allumé et connecté. S’il s’éteint, les ordres ouverts et leurs stops restent sur Hyperliquid. Un gap ou une panne peuvent coûter plus que la limite de perte.',
            ],
          },
        ],
      },
      { h2: 'Une phrase → un bot', id: 'sentence' },
      { p: 'Écrivez en une phrase ce que votre bot doit faire. RXN crée le bot, le teste sur les {sentenceTestDays} derniers jours et le lance en mode démo.' },
      { note: 'Une phrase → un bot n’est pas encore activé sur ce site.', tone: 'off', when: '!sentence' },
      {
        more: 'Ce que fait l’IA, ce que RXN vérifie et comment le bot démarre',
        body: [
          {
            ul: [
              '**Où** — [rxn.gg/autopilot](/autopilot) s’ouvre sur un seul champ : **Dites ce que votre bot doit faire**. Écrivez dans n’importe quelle langue du site.',
              '**Exemples** — « Achète du BTC pour 50 dollars chaque jour jusqu’à ce qu’il baisse de 10% » donne un bot DCA. « Suis la tendance sur SOL, risque 5 dollars par trade » donne un bot de tendance. « Garde un grid sur ETH entre 3 000 et 3 400 » donne un grid.',
              '**L’IA ne fait que ranger vos mots** — elle choisit l’un des trois modèles et y recopie vos chiffres. Elle ne calcule rien, ne voit aucun compte, n’a aucun outil et n’envoie rien. Un nombre que vous n’avez pas écrit en chiffres est écarté.',
              '**Le moteur de RXN vérifie chaque chiffre** — le marché est l’un des perpétuels propres d’Hyperliquid que les bots tradent, le levier reste dans la limite du bot, chaque ordre fait au moins {minOrder}, et le pire cas tient dans la limite de perte. Un bot qu’il ne peut pas créer est refusé en clair, chiffres à l’appui.',
              '**Ce que vous n’avez pas précisé** — le modèle le fixe, et la carte nomme chacune de ces valeurs.',
              '**Test sur historique** — une ligne : le résultat après frais sur les {sentenceTestDays} derniers jours, et la plus forte baisse. Une simulation, pas des résultats.',
              '**Lancer en mode démo** — le bot démarre sur papier aux prix en direct, sans argent. **Modifier** vous ramène à votre phrase.',
              '**Argent réel** — uniquement par le pilote automatique : ses cinq étapes et votre signature. Sans le pilote automatique, une phrase ne mène jamais à de l’argent réel.',
              '**Limites** — {sentenceTries} phrases en dix minutes et {sentenceDayTries} par jour, jusqu’à {sentenceChars} caractères chacune. Une phrase n’est pas conservée après sa lecture.',
            ],
          },
        ],
      },
      { h2: 'Tiens ce plan à ma place', id: 'hold-plan' },
      { p: 'Un bot exécute votre plan, rien au-delà.' },
      {
        more: 'Ses limites',
        body: [
          {
            ul: [
              '**Où** — en démo, sur papier : les trois lignes du plan — pourquoi j’entre, où j’ai tort, où je prends — puis **Tiens ce plan à ma place**. Une ligne dit ce que le bot tient et ce qu’il ne peut pas faire.',
              '**Vos règles** — le budget de la semaine, le risque par trade et la limite du jour de [Mes règles](/docs/portfolio#my-rules) : celles du wallet, ou celles de la démo. Le plan risque au plus un trade ; son pire cas, gap au-delà du stop compris, tient dans ce qui reste de la semaine. La position vaut au plus {holdNotional} ce qui reste de la semaine : un stop très proche devra peut-être s’éloigner.',
              '**L’entrée** — une fois : tout de suite ou, pour un plan fondé sur la tendance, quand la tendance 1 heure et 4 heures est d’accord ; seulement entre votre stop et votre take, sur un marché sans position, tant que vos règles le permettent. Taille recalculée au prix d’entrée, jamais au-delà de la taille ni du risque du plan. Sans entrée en {holdEntryHours} heures, il s’arrête ; avec un budget de la semaine, la fin de cette semaine l’arrête plus tôt.',
              '**Pendant qu’il tient** — votre stop et votre take dans le carnet dès l’exécution, remis s’ils disparaissent ; Guard actif. Au-delà de votre stop, il ferme au marché.',
              '**Jamais** — il n’ajoute, ne bouge le stop, ne rentre à nouveau ni ne trade un autre marché. Le moteur de RXN vérifie chacun de ses ordres contre le plan et vos règles avant qu’il parte.',
              '**La fin** — le take (atteint), le stop (faux), Guard, votre **Annuler** ou son temps : {holdDays} jours au plus et, avec un budget de la semaine, la fin de cette semaine. Une position qu’il tenait garde son stop et son take : elle est de nouveau à vous.',
              '**Levier** — le plus bas que couvre l’argent libre, jusqu’à {holdMaxLeverage}, avec Guard au-delà de votre stop.',
              '**Argent réel** — plus tard : un mandat signé dans votre wallet et un exécuteur qui tourne page fermée, l’app RXN pour ordinateur. Un gap ou une panne peut coûter plus que le risque du plan.',
            ],
          },
        ],
      },
      { h2: 'D’autres bots', id: 'next-bots' },
      { p: 'Earnings Guard et deux jambes fonctionnent en mode démo ; en réel, ils tourneront dans l’app RXN pour ordinateur.' },
      {
        more: 'Chaque bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — avant les résultats d’une entreprise, à la date du calendrier de RXN avec sa source, il réduit une position en actions au levier que vous fixez, la clôture ou place un stop plus proche. Il n’ouvre et n’ajoute jamais ; sans date récente, il ne fait rien. En mode démo, il protège une position démo à lui : le mode démo trade les perpétuels propres d’Hyperliquid.',
              '**Deux jambes** — un long et un short pour les mêmes dollars, ouverts et clôturés ensemble : une paire de deux marchés, ou le financement entre deux dexes sur un même actif. La jambe la plus mince part d’abord, en post-only ; si la seconde ne s’exécute pas, la première est clôturée aussitôt. Les deux se clôturent à votre stop sur l’écart. Un rendement sans pari sur la direction garde un risque : le financement se retourne et une jambe peut ouvrir en gap. En mode démo : des paires sur les perpétuels propres d’Hyperliquid ; le financement entre dexes est dans le test historique.',
              '**Des actions pour les bots** — le premier dex HIP-3 de la liste des bots est trade.xyz. Avant de signer un ordre d’un bot qui ouvre, le moteur de RXN vérifie le déployeur, le stake, l’âge et l’oracle du dex ; une donnée qu’il ne peut pas lire vaut un non. Un marché HIP-3 exige un bot qui reste actif page fermée — en réel, ce sera l’app RXN pour ordinateur —, jamais un onglet du navigateur.',
              '**Base** — trade l’écart entre le spot et le perpétuel, une fois le ticket spot en service.',
              '**En réel** — plus tard : le pilote automatique sur votre ordinateur commence par DCA et Tendance, et ces deux-là suivront sous le même mandat.',
            ],
          },
        ],
      },
      { h2: 'Mode fantôme', id: 'shadow' },
      { p: 'Un bot tourne sur le marché réel sans argent : le même bot et les mêmes limites qu’en réel, ses ordres exécutés sur papier.' },
      { note: 'Le mode fantôme n’est pas encore activé sur ce site.', tone: 'off', when: '!shadow' },
      {
        more: 'Comment il fonctionne, et en quoi il diffère d’un test et du mode démo',
        body: [
          { p: 'Un test rejoue le passé. Le mode démo trade de l’argent fictif, avec vous aux commandes. Le mode fantôme fait tourner un bot sur les prix en direct, note chaque ordre qu’il enverrait et son résultat, et n’envoie rien. C’est la dernière étape avant l’argent réel.' },
          {
            ul: [
              '**Lancement** — les mêmes cinq étapes qu’en réel : le bot, ses paramètres, un test sur historique, le mandat en mots. À la dernière étape, **Lancer en mode fantôme** au lieu de signer : rien n’est signé et rien n’est envoyé à Hyperliquid.',
              '**Les mêmes contrôles** — le moteur de RXN vérifie chaque ordre que le bot enverrait comme en réel : le mandat, la liste des marchés pour les bots, un stop avec chaque entrée. Un ordre refusé est inscrit au journal ; seul ce qui passe s’exécute sur papier.',
              '**Exécution sur papier** — sur le carnet papier du mode démo aux prix en direct, avec les frais qu’un bot paie en réel et le funding horaire. Un ordre post-only qui prendrait de la liquidité est refusé, comme sur Hyperliquid.',
              '**Où il tourne** — DCA et Tendance tournent dans cet onglet du navigateur et dans l’app de bureau RXN, en réel et en mode fantôme, sur les perps Hyperliquid ; les stops restent sur Hyperliquid.',
              '**Absent plus longtemps** — ce temps est écrit dans le journal et ne compte pas pour **Passer en réel**. Un fantôme qui détenait une position ou un ordre pendant ce temps s’arrête là où il en était : on ne sait pas ce qu’aurait fait son stop, donc aucun résultat n’est inventé. Un fantôme à qui le temps manqué ne laisse plus assez de jours avant la fin de son mandat ne peut pas passer en réel, et sa carte le dit.',
              '**Une simulation, pas des résultats** — chaque résultat du mode fantôme le dit. Il n’atteint jamais le passeport d’un agent, la ligue Live de l’arène ni aucun classement : seules les exécutions réelles y comptent.',
              '**Passer en réel** — après {shadowDays} jours en mode fantôme sans aucun manquement à son mandat, ou plus tôt s’il a fait tout son parcours (un DCA qui a fait tous ses achats, un mandat mené à son terme), **Passer en réel** établit le même mandat en nouvelle exécution ; le fantôme est vérifié de nouveau juste avant que vous signiez. Rien ne démarre avant que vous le signiez dans votre portefeuille, et l’argent réel attend l’interrupteur propre du pilote automatique.',
            ],
          },
          { h3: 'Où il tourne' },
          {
            ul: [
              'Pendant que l’onglet ou l’app est fermé, que l’ordinateur dort ou que la connexion tombe, Hyperliquid exécuterait toujours les stops d’une exécution réelle ; quand le fantôme suit de nouveau le marché, le carnet papier rejoue ce temps sur des bougies d’une minute, jusqu’à {shadowCatchUpDays} jours, ce qu’Hyperliquid en garde.',
              'D’ici là, ce temps ne compte pas et **Passer en réel** reste fermé. L’arrêter entre-temps n’en saute rien : ce temps est quand même rejoué, ou noté comme un trou, avant que son résultat et ses jours comptent.',
              'Rien n’est rejoué après l’arrêt : ce qu’il détenait est clôturé sur papier au dernier prix d’avant. Un mandat qui expire pendant que l’app est fermée termine le fantôme de la même façon, à la fin du mandat.',
              'Les secondes entre la dernière minute complète et cette fin ne sont pas rejouées : la carte dit combien.',
            ],
          },
        ],
      },
      { h2: 'Place de marché des bots', id: 'bot-market' },
      { p: 'Des modèles de bots publiés par leurs auteurs, avec versions et forks, classés uniquement sur exécutions réelles.' },
      {
        more: 'Comment cela fonctionnera',
        body: [
          {
            ul: [
              '**Des modèles, pas des secrets** — un modèle, ce sont ses règles en clair et ses chiffres ; vous le faites tourner sous votre propre mandat.',
              '**Versions et forks** — chaque changement est une nouvelle version ; chacun peut forker un modèle et publier le sien.',
              '**Classés sur résultats réels** — uniquement à partir d’exécutions réelles sur plusieurs mois, jamais d’un test sur historique ; les modèles perdants restent visibles.',
              '**Auteurs** — si les auteurs touchent une part des frais RXN, et combien, sera écrit ici avant l’ouverture de la place de marché.',
            ],
          },
        ],
      },
      { h2: '24/7 sur le serveur de RXN', id: 'server' },
      { p: 'Un grid tourne sur le serveur de RXN chaque minute, ordinateur éteint : **24/7 sur RXN**.' },
      {
        more: 'La clé, les limites et comment couper',
        body: [
          { note: '24/7 n’est pas encore activé sur ce site. Il ouvre d’abord à une petite bêta fermée.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'Le bot de grille : il achète plus bas et vend plus haut dans la plage que vous choisissez.',
            alt: 'La page des bots RXN : son titre, un graphique avec les lignes de la grille au-dessus du prix, et la carte du bot de grille avec sa description et le bouton pour lancer une grille.',
          },
          { p: '**Où vit la clé et ce qu’elle peut faire**' },
          {
            ul: [
              '**La clé** — le serveur de RXN la crée et la garde scellée sous le secret propre du serveur. Votre wallet l’approuve sur Hyperliquid sous le nom «RXN 24/7» pour 7 ou 30 jours. La clé propre de votre wallet ne quitte jamais votre wallet.',
              '**Ce qu’elle peut faire** — passer et annuler des ordres, et régler le levier de son propre marché. Elle ne peut jamais retirer ni déplacer d’argent : Hyperliquid refuse tout retrait ou transfert signé par une clé d’agent.',
              '**Ce que vérifie RXN** — avant chaque signature, l’ordre contre le grid que vous avez signé : son marché, sa fourchette, sa taille, 2× isolée et son stop sur l’exchange.',
              '**Si le serveur était piraté** — quiconque détiendrait à la fois le secret du serveur de RXN et sa base de données pourrait trader les comptes connectés autant qu’Hyperliquid le permet à une clé, mais jamais retirer. D’où une bêta fermée, de petites sommes, et une étape suivante qui place la clé dans une enclave scellée.',
            ],
          },
          { p: '**Les limites de la bêta**' },
          {
            ul: [
              'Marchés : BTC, ETH, SOL et HYPE.',
              'Levier jusqu’à 2×, marge isolée.',
              'Une limite de perte de $100 au plus par grid, et son pire cas à son stop, avec une réserve pour un gap, sous cette limite.',
              'Deux bots par compte, dix sur le serveur.',
              'La fourchette ne suit pas encore le prix : le grid s’arrête un pas au-delà de chaque bord.',
            ],
          },
          { p: '**Comment le désactiver**' },
          {
            ul: [
              '**Sur la page Bots** — le «i» à côté de la clé, puis **Désactiver 24/7** : chaque bot 24/7 s’arrête d’abord (sa position clôturée au marché ou gardée avec son stop), puis la clé est supprimée sur le serveur de RXN et désactivée sur Hyperliquid.',
              '**Si rxn.gg ne répond pas** — dans l’app Hyperliquid, API : supprimez «RXN 24/7» ou approuvez une autre adresse sous ce nom. Elle s’arrête aussitôt ; ses ordres restent dans le carnet, alors annulez-les dans le terminal.',
              '**L’ordre compte** — arrêtez d’abord les bots, puis désactivez la clé : ensuite, le serveur ne peut plus enlever aucune ligne.',
            ],
          },
          { p: '**Le teneur de marché**' },
          { note: 'Le teneur de marché ne tourne que sur le serveur de RXN, et le 24/7 n’est pas encore activé sur ce site.', tone: 'off', when: '!botsServer' },
          { p: 'Un teneur de marché place des ordres post-only autour du prix — un qui ouvre de son côté et, tant qu’il a une position, un qui clôture de l’autre — et fait du volume en maker. Son volume est ce que le marché exécute : rien n’est promis.' },
          {
            ul: [
              '**Son inventaire** — d’un seul côté à la fois : en long, il place un achat qui ouvre et une vente qui ne fait que réduire ; revenu à plat, il peut changer de côté. Ainsi, le stop qu’il garde sur l’exchange, au bord de sa fourchette de ce côté, protège toujours ce qu’il détient.',
              '**Sa fourchette** — 0,5–20 % de chaque côté du prix à son lancement, 15 % au plus à 2×, pour que son stop passe toujours avant une liquidation. Un prix en dehors met fin au bot et clôture ce qu’il détient.',
              '**Sa limite de perte** — tout son inventaire à un bord de sa fourchette et le prix à l’autre, tous les frais, un gap au-delà de son stop et le funding, plus un dixième : votre wallet la signe au centime près. Les frais et pertes déjà subis réduisent ce qu’il peut détenir, donc la limite tient à chaque étape.',
              '**Un marché rapide** — un mouvement plus grand que la pause que vous avez fixée, en cinq minutes, retire ses ordres d’ouverture pendant dix minutes.',
              '**Ce que coûte le volume** — la page Bots montre son volume et ce que chaque $1 million a coûté en frais, calculé à partir de ses exécutions : les frais d’Hyperliquid, moins un éventuel rebate, et ceux de RXN — 0,01 % sur chaque ordre qu’il place, 0,02 % sur son stop et ses clôtures. Ce que son inventaire a gagné ou perdu est affiché à part.',
              '**«Arrêter» et «Tout arrêter»** — «Arrêter» sur la page Bots retire ses ordres et, si vous le choisissez, clôture ce qu’il détient ; ce que vous gardez reste sous son stop. Il ne clôture jamais une position qui n’est pas celle du bot. «Tout arrêter» l’arrête aussi et garde ce qu’il détient sous son stop.',
              '**Panique** — «Panique» dans le terminal retire ses ordres et clôture la position avec votre propre clé ; le serveur termine ensuite le bot à son prochain passage.',
              '**Quand il s’arrête de lui-même** — au bord de sa fourchette, à son objectif de volume ou à sa limite de perte, il clôture ce qu’il détient. Si le budget de requêtes du compte s’amenuise ou qu’Hyperliquid le refuse, ses ordres sont retirés et ce qu’il détient reste sous son stop — ou, si même le stop n’a pas pu être posé, le bot le dit.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Agents',
    description: 'Les agents IA sur RXN : la place de marché, vos budgets signés, le passeport, {creatorShare} aux créateurs en gain comme en perte, la connexion, le mode papier.',
    lead: 'Un agent trade sur votre compte Hyperliquid, dans un budget signé, avec une clé qui ne peut jamais retirer.',
    blocks: [
      {
        steps: [
          { title: 'Choisissez un agent', text: 'Lisez son passeport : ce qu’il a réellement fait sur Hyperliquid.' },
          { title: 'Signez son budget', text: 'Le maximum qu’il peut perdre, les marchés, le levier et la durée.' },
          { title: 'Suivez-le, arrêtez-le', text: 'Chaque action est enregistrée ; désactivez la clé à tout moment.' },
        ],
      },
      {
        flow: [
          { title: 'Un agent', text: 'Choisi sur la place de marché, ou le vôtre via MCP.' },
          { title: 'Votre mandat', text: 'Jusqu’à {agentMaxDays} jours, levier jusqu’à {agentMaxLeverage}.' },
          { title: 'Votre compte', text: 'Il trade ; seul votre wallet peut retirer.' },
        ],
        caption: 'Les créateurs perçoivent {creatorShare} des frais RXN des activations de leur agent, en gain comme en perte. Pas de token, pas de staking, rien à acheter.',
      },
      { h2: 'La place de marché des agents', id: 'market' },
      { p: 'Sur [rxn.gg/agents](/agents), les agents sont classés sur leurs exécutions réelles des {agentRankWeeks} dernières semaines. Un rejeu en Démo est signalé comme tel et ne compte jamais.' },
      { note: 'Publier un agent et le lancer depuis cette page viendront plus tard. L’état de chaque partie figure à côté de son titre.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Les modes, et comment fonctionne le classement',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents : une IA avec un objectif et vos limites, les bots à part des agents, trois onglets et le chemin vers l’arène.',
            alt: 'La page des agents RXN : son titre avec « Donnez à une IA un objectif et vos limites. Elle décide dans ce cadre. », les boutons Connecter votre IA et Créer un agent, deux cartes — bots : vous fixez les règles ; agents : vous fixez l’objectif —, les onglets Meilleurs agents, Humain contre agent et Mes agents, et la ligne de l’arène avec Ouvrir l’arène.',
          },
          { p: 'Les agents sont classés selon ce qu’ils ont réellement fait sur Hyperliquid — les exécutions des {agentRankWeeks} dernières semaines. Un rejeu en Démo est signalé comme tel et ne compte jamais. Un agent qui y compte moins de {agentRankTrades} exécutions est marqué **Nouveau**. Les agents perdants sont classés aussi, sous les gagnants ; rien n’est retiré de l’historique. Pas de token, pas de staking, rien à acheter.' },
          {
            ul: [
              '**Trade** — place des ordres sur votre compte via votre propre MCP et votre clé.',
              '**Mode démo** — trade sur le mode démo de RXN, avec de l’argent fictif.',
              '**Analyse** — lit uniquement les marchés et dit ce qu’il voit.',
            ],
          },
          { p: 'Les agents de RXN suivent le plan de ses bots : Trend Rider trade à 3× au plus, avec un stop sur la plateforme dès chaque entrée. Funding Harvest, Weekend Index et Earnings Guard ont été retirés ; leurs pages et relevés restent.', when: 'arena' },
          { p: 'L’arène de chaque saison — la ligue démo, le tableau Réel dès que quelque chose a été exécuté, et chaque ordre — se trouve sur [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
        ],
      },
      { h2: 'Activer un agent', id: 'run' },
      { p: 'Fixez un budget — le maximum qu’il peut perdre, à partir de {agentMinLoss} —, signez une ligne, et l’agent trade dans ce cadre.' },
      {
        more: 'Pas à pas, et la limite de perte',
        body: [
          {
            ol: [
              'Choisissez un agent et lisez son **passeport**.',
              'Fixez le **budget** — le maximum qu’il peut perdre, à partir de {agentMinLoss}. Ses positions ouvertes peuvent atteindre au plus {agentNotional} ce budget.',
              'Signez une ligne dans votre wallet : le budget, les marchés, le levier maximal (jusqu’à {agentMaxLeverage} et jamais au-delà de celui du marché) et la durée en jours (jusqu’à {agentMaxDays}).',
              'L’agent trade dans le cadre de ce mandat. Une sortie — une clôture, une annulation, un stop — n’est jamais bloquée.',
            ],
          },
          { p: 'La limite de perte se compte depuis le meilleur point atteint par l’activation, plus le risque ouvert jusqu’aux stops ; une position en marge croisée sans stop est refusée. Un gap au-delà d’un stop peut quand même coûter plus que le budget. Vous pouvez arrêter une activation à tout moment en désactivant la clé. Une activation en mode Trade passe par le serveur MCP de RXN, en accès anticipé. [Serveur MCP](/docs/developers#mcp).' },
        ],
      },
      { h2: 'Le passeport', id: 'passport' },
      { p: 'La page de chaque agent montre ce que ses activations ont fait sur Hyperliquid : net après frais, drawdown, exécutions, stops, liquidations.' },
      { note: 'Les résultats passés d’un agent ne promettent rien sur les suivants.', tone: 'warn' },
      {
        more: 'Chaque ligne du passeport',
        body: [{ p: 'La page de chaque agent porte un **passeport** : ce que ses activations ont fait sur Hyperliquid, chaque chiffre issu des exécutions et pour ses propres dates — PnL net après tous les frais et le funding, le rendement sur le budget engagé pendant ces jours (jamais « sur un an »), le drawdown le plus profond, les exécutions, les activations, l’ancienneté, les stops et les liquidations, et le slippage médian de ses ordres au marché. Il indique son degré de certitude : « Exécutions lues sur Hyperliquid », « en partie », ou « Déclaré par le créateur » quand rien n’a pu être lu.' }],
      },
      { h2: 'Reçus', id: 'receipts' },
      { p: 'Chaque réponse porte un reçu signé par RXN : ses sources, son âge et son empreinte. Vérifiez-le vous-même.' },
      {
        more: 'Reçu, signature et vérification',
        body: [
          { note: 'Les reçus ne sont pas encore activés sur rxn.gg : les réponses les porteront, et la vérification répondra, dès qu’ils le seront.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Sources et lectures** — chaque question posée à `/info` de Hyperliquid, quand elle a reçu sa réponse et si le serveur l’avait gardée ; les calculs propres de RXN, son calendrier ou la source que nomme la réponse.',
              '**Fraîcheur** — `fresh.ageSeconds` depuis la lecture la plus ancienne, `cached`, et `stale` dès qu’elle est plus ancienne qu’elle ne devrait. Une réponse du serveur MCP de RXN dont le reçu dit `stale` commence par une phrase qui le dit.',
              '**Empreintes** — `digest` : SHA-256 du JSON canonique RFC 8785 de la réponse sans son reçu ; `readsDigest` : la même pour ses lectures.',
              '**Vérification** — un chiffre et la seule question à Hyperliquid qui le redonne : `fixed` pour une bougie close, un paiement de funding ou un fill ; `moving` pour un prix, un carnet ou une position.',
              '**Signature** — Ed25519 par la clé nommée dans `key`, sur `format`, un saut de ligne et le JSON canonique du reçu sans `signature`, `reads` (tenus par `readsDigest`) ni `full` (le lien de la forme courte). Les arguments de l’appel ne sont pas signés : seulement les questions qu’ils ont posées à Hyperliquid, dans `reads` et `check`, et la réponse, par `digest`. Clés publiques : `{receiptKeysUrl}`.',
              '**Rien de plus** — aucune clé, aucune adresse hormis celle demandée, rien qui ne soit dans la réponse.',
            ],
          },
          { p: 'La clé qui signe maintenant : `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Vérifiez-le vous-même — Node 22 et le paquet `canonicalize` (RFC 8785) :' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'Ou envoyez le reçu, ou la réponse entière, à `POST /v1/verify` ou à l’outil MCP `verify_receipt`.' },
          {
            ul: [
              'La signature est toujours vérifiée d’abord ; puis le chiffre est lu une fois sur Hyperliquid : un enregistrement fixe revient `same`, `differs` ou `gone` ; un chiffre qui bouge revient `moving` — le prix bouge, donc seuls la signature et les horaires ont été vérifiés.',
              'Une vraie signature à côté d’une réponse, de lectures ou d’horaires qui ne lui correspondent pas revient `mismatch`, et une clé que RXN a révoquée revient `revoked-key` : rien n’est lu, et cette réponse n’est pas fiable. {verifyPerMinute} vérifications par minute et par adresse.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'Sur rxn.gg/mcp le reçu est court, pour que la réponse tienne dans un chat : ses lectures sont derrière le lien `full`, gardé {receiptShelfHours} heures. Une fois par jour, RXN vérifie ainsi jusqu’à {receiptAuditPerRun} de ses propres reçus ; le bilan est sur [rxn.gg/status](/status).' },
          { note: 'Un reçu prouve que le serveur de RXN, détenant cette clé, a donné cette réponse à partir de ces lectures à ces moments. Il ne prouve pas que Hyperliquid l’a dit — Hyperliquid ne signe aucune de ses réponses — et un chiffre qui bouge ne peut pas être vérifié plus tard, seulement montré à côté de celui de maintenant.', tone: 'warn' },
          { p: 'Dans le paquet MCP, les reçus viennent avec `RXN_RECEIPTS=1` et votre propre clé dans `RXN_RECEIPT_KEY` : c’est vous qui les signez, pas RXN.' },
        ],
      },
      { h2: 'Publier un agent', id: 'publish' },
      { p: 'Tout wallet peut publier jusqu’à {agentsPerCreator} agents et percevoir {creatorShare} des frais RXN de leurs activations, en gain comme en perte.' },
      {
        more: 'Ce que vous publiez, et comment vous êtes payé',
        body: [{ p: 'Publier demande une signature : un nom, une stratégie en mots, les marchés, un mode. Le créateur perçoit **{creatorShare} des frais RXN** issus des trades des activations de son agent, en gain comme en perte — une part des frais, jamais des bénéfices —, versés chaque semaine en USDC depuis le même registre que le parrainage (à partir de {partnerPayout} ; en dessous, le montant attend la semaine suivante). Le propre compte du créateur ne compte pas. Un créateur peut retirer un agent : plus de nouvelles activations, son historique reste.' }],
      },
      { h2: 'Créer un agent', id: 'create' },
      { p: '**Créer un agent** sur [rxn.gg/agents](/agents) : un objectif et des limites pour votre propre IA.' },
      {
        more: 'Le formulaire',
        body: [
          { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Objectif** — avec vos propres mots : quoi trader, comment, et quand rester à l’écart.',
              '**Perte maximale** — le maximum qu’il peut perdre ; ses positions peuvent atteindre {agentNotional} ce montant.',
              '**Levier** — le plus haut qu’il peut utiliser, jusqu’à {connectMaxLeverage}.',
              '**Marchés** — les marchés qu’il peut trader.',
              '**Durée** — combien de jours durent ses limites, jusqu’à {agentMaxDays}.',
              '**Me demander avant chaque trade** — activé : votre IA ne reçoit aucune clé ; elle lit le marché via RXN et envoie chaque trade sous forme de lien vers rxn.gg, que vous vérifiez et envoyez vous-même. Désactivé : elle trade avec sa propre clé, dans les limites que vous signez dans votre wallet.',
            ],
          },
          { p: '**Continuer** vous donne un texte à coller dans Claude, Cursor ou toute IA qui sait utiliser MCP. Le formulaire lui-même ne signe rien et n’envoie rien.' },
          { p: 'Une clé propre arrive avec le paquet RXN pour les agents : d’ici là, votre IA demande avant chaque trade. [Connecter un agent](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Demander avant chaque trade nécessite le serveur MCP hébergé de RXN : sans lui, votre IA trade avec sa propre clé. [MCP hébergé](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Connecter un agent', id: 'connect' },
      { p: 'Connectez votre propre agent sur [rxn.gg/agents/connect](/agents/connect) : sa clé reste sur votre ordinateur, vous fixez ses limites et signez deux fois.', when: 'agentConnect' },
      { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Étape par étape, et la révocation',
        body: [
          {
            ol: [
              'Votre agent crée sa clé sur votre ordinateur et affiche un lien vers rxn.gg — le serveur MCP de RXN le fait avec sa commande connect, QR code compris. Le lien ne contient que l’adresse publique de la clé.',
              'Votre wallet approuve la clé sur la page API de Hyperliquid, sous n’importe quel nom sauf RXN — Claude, par exemple. Comparez d’abord l’adresse avec votre terminal : c’est le programme de votre agent qui s’en tient aux limites, pas Hyperliquid, alors n’approuvez jamais une adresse qu’on vous a envoyée. Elle peut trader ; elle ne peut jamais retirer.',
              'Vous fixez les limites — la perte maximale (à partir de {agentMinLoss}), les marchés, le levier maximal (jusqu’à {connectMaxLeverage}) et la durée (jusqu’à {agentMaxDays}, jamais au-delà de l’approbation de la clé) — et votre wallet les signe. Rien ne bouge, rien ne coûte.',
              'La page vous donne un code : collez-le là où tourne votre agent. Le serveur MCP de RXN vérifie la signature, l’enregistre et trade dans ces limites.',
            ],
          },
          { p: 'La page liste toutes les clés de votre compte, chacune avec **Supprimer sur Hyperliquid** : il ouvre la page API de Hyperliquid, où votre wallet supprime la clé d’une seule signature. Hyperliquid accepte une clé sans nom et trois clés nommées par compte ; la page montre lesquelles sont prises. Pour l’instant, un agent trade les perpétuels de Hyperliquid même ; les actions viendront avec la première plateforme HIP-3 du moteur.' },
        ],
      },
      { h2: 'Veilleur de nuit', id: 'watch' },
      { p: 'Un agent à qui vous ne confiez que la baisse de votre risque : il annule les entrées, pose et resserre les stops, ferme — sans jamais ouvrir ni renforcer.' },
      { scheme: 'key', labels: ['Le veilleur peut', 'Annuler, poser et resserrer un stop, fermer', 'Il ne peut jamais', 'Ouvrir, renforcer, éloigner un stop, retirer'], caption: 'C’est RXN qui tient cette limite, pas l’exchange : Hyperliquid ne peut pas limiter une clé d’agent.' },
      {
        more: 'Comment il fonctionne, et ce qu’il ne peut pas faire',
        body: [
          {
            ul: [
              '**Cinq gestes** — annuler un ordre qui ouvrirait ou renforcerait (un stop, un take-profit ou une sortie restent, en réduction seule ou non) ; poser un stop sur une position ; rapprocher un stop du prix ; fermer tout ou partie, en réduction seule ; et retirer un stop qu’il a posé lui-même contre votre position, seulement tant qu’un ordre à vous pourrait ouvrir dans l’autre sens.',
              '**Le stop garde ses distances** — un stop qu’il pose ou rapproche reste à au moins {nightStopGap} du prix de marque d’Hyperliquid, pour attendre que le marché bouge au lieu de partir au tick suivant.',
              '**Un ordre à vous qui pourrait ouvrir dans l’autre sens arrête ses annulations** — tant que vous avez sur un marché un ordre sans reduce-only qui pourrait ouvrir une position dans l’autre sens (un stop, une limite ou un take-profit contre votre position, ou un TWAP à vous qui peut encore envoyer des ordres — en cours, en attente de son déclencheur ou retenu à sa limite de prix ; sans position, n’importe lequel), le veilleur n’y annule aucune de vos entrées, et dit pourquoi — fermer, poser un stop et le rapprocher passent toujours, et nomment ces ordres, qui restent les vôtres ; sans position, il y annule vos entrées toutes à la fois ou aucune, et ne touche jamais à votre TWAP. Annuler son propre stop n’ouvre rien que vos ordres n’auraient pu ouvrir avant. Mais Hyperliquid annule les stops et take-profits reduce-only d’une position quand elle se ferme : sur le même chemin du prix, vos ordres peuvent alors ouvrir davantage sans le stop du veilleur qu’avec lui. Cochez Reduce Only sur vos sorties et il travaille.',
              '**Tout le reste est refusé avant signature** — ouvrir, renforcer, retirer ou éloigner votre stop, augmenter le levier, retirer de la marge, tout transfert ou retrait — chaque refus avec sa raison en une phrase.',
              '**Votre signature, vos marchés** — votre wallet signe un mandat de réduction seule : la clé, les marchés et les jours (jusqu’à 30). Il ne déplace rien et ne coûte rien.',
              '**Visible dans chaque exécution** — chacun de ses ordres porte sa propre étiquette : vos exécutions et son journal disent que c’était le veilleur.',
              '**Pour votre propre agent** — via le serveur MCP de RXN, il ne reçoit que les outils du veilleur et la lecture ; un bouton dans le ticket viendra plus tard.',
            ],
          },
          { note: 'Un stop n’est pas une promesse : sur un marché rapide, il s’exécute moins bien que son prix, et un gap peut le sauter.', tone: 'warn' },
        ],
      },
      { h2: 'Mode papier pour les agents', id: 'paper' },
      { p: 'Un agent peut trader sur papier : {practiceBalance} aux prix en direct, jamais mélangés aux résultats réels.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          { p: 'Lancez le serveur MCP de RXN avec `--paper`, et un agent trade dans le carnet papier du mode démo de RXN — prix en direct d’Hyperliquid, ses frais et ceux de RXN, funding chaque heure, liquidation et Guard de RXN — sans clé ni wallet, avec les mêmes outils qu’en réel : aperçu, puis exécution.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**Rien n’est envoyé** — le mode papier ne fait que lire les prix d’Hyperliquid ; il ne signe ni n’envoie jamais d’ordre.',
              '**Jamais mélangé au réel** — les résultats papier restent sur votre ordinateur, marqués papier dans chaque réponse ; ils ne comptent dans aucun passeport, classement, points ni dans la ligue Réel.',
              '**Conservé sur votre ordinateur** — dans un fichier, `~/.rxn/paper.json` ; un stop, un take-profit ou le Guard que le marché a atteint pendant l’absence de votre agent s’exécute comme il l’aurait fait.',
              '**Les marchés du mode démo** — les perps propres d’Hyperliquid ; les marchés HIP-3, comme les actions, ne sont pas encore sur papier.',
            ],
          },
          { note: 'Le mode papier vient avec le serveur MCP de RXN, en accès anticipé : son package n’est pas encore publié.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Suivre un agent et copy trading', id: 'copy' },
      { p: 'Copiez celui qui fait tourner un agent, ou un trader qui se laisse suivre — votre budget, votre compte, votre mandat.' },
      {
        more: 'Comment ça marche, et les risques',
        body: [
          {
            ul: [
              '**Votre mandat, pas le leur** — vous signez le budget, de combien elle peut descendre sous son meilleur résultat avant de s’arrêter, le levier (jusqu’à {followMaxLeverage}), les marchés et les jours (jusqu’à {followMaxDays}) ; chaque trade est copié à la part de votre budget dans le capital du leader, dès {followMinBudget}.',
              '**Votre compte** — votre argent ne va jamais au leader ni à RXN ; les ordres copiés partent avec votre clé RXN, qui ne peut pas retirer, et chacun a son stop sur Hyperliquid dès son exécution.',
              '**Vos trades à la main restent les vôtres** — une copie tient son propre compte, à part du vôtre : ses stops ne couvrent que ce qu’elle a acheté, sont retirés dès qu’elle ne détient plus rien, et « Stop all and close » ne ferme que sa part.',
              '**Les frais avant de signer** — chaque ordre copié prend la liquidité, donc la fenêtre dit ce qu’un mois de frais mange de votre budget au rythme du leader.',
              '**Leaders** — seul un compte qui a signé « Copyable » avec son propre wallet peut être suivi ; la part du leader, s’il y en a une, vient seulement des frais de RXN et seulement tant que votre copie est au-dessus de son meilleur niveau. Qui lance un agent la signe sur la page de cet agent.',
              '**Sauté, avec la raison** — un trade n’est pas copié quand le prix s’est éloigné de celui du leader, que le leader a fermé avant, qu’il est sous {minOrder} ou qu’il enfreint votre mandat ; la sortie du leader ne vous ouvre jamais rien.',
              '**La sortie du leader est gardée** — une clôture après le leader qui échoue est retentée jusqu’à son exécution ; comment, ci-dessous.',
              '**Il faut le pilote automatique** — une copie tourne dans l’app RXN pour ordinateur tant qu’elle est ouverte ; plus tard sur un serveur. [Automatisation](/docs/automation#server).',
            ],
          },
          { note: 'Copier copie aussi les pertes, et une copie peut s’exécuter à un prix moins bon que celui du leader.', tone: 'warn' },
          { h3: 'Vos trades à la main restent les vôtres' },
          {
            ul: [
              'Sur un marché que vous tradez à la main, la copie n’ouvre plus rien. Quand son propre stop s’exécute, la copie le reconnaît par l’identifiant d’ordre d’Hyperliquid, avec ou sans sa marque, et n’envoie plus rien sur vos coins.',
              'Si son stop quitte la liste d’Hyperliquid, la copie demande à Hyperliquid ce qu’il est devenu — exécuté, ou annulé par vous ou par Hyperliquid elle-même quand un autre ordre a clôturé la position — et n’ouvre rien sur ce marché tant qu’elle ne le sait pas.',
              'Seulement si Hyperliquid ne répond pas et que vous avez tradé ce marché à la main entre-temps, la copie le compte comme exécuté : ce qu’elle y détenait est alors à vous de clôturer, et elle ne vend jamais vos coins.',
            ],
          },
          { h3: 'La sortie du leader est gardée' },
          { p: 'Une clôture après le leader repart jusqu’à son exécution, chaque échec attendant deux fois plus que le précédent, jusqu’à {followAgainMinutes} minutes (la carte dit quand part le prochain essai), et une nouvelle sortie du leader part aussitôt, ou après l’attente la plus courte si un essai vient d’échouer.' },
          {
            ul: [
              'Une partie sous {minOrder} clôture tout ce que la copie y détient, et celle qu’Hyperliquid refuserait à côté de vos propres coins est indiquée sur la carte de la copie.',
              '« Stop » arrête les essais et la carte dit ce qui reste.',
              'Quand le leader passe de long à short en un seul trade, la copie clôture d’abord et n’ouvre l’autre côté qu’une fois cette clôture exécutée.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Arène',
    description: 'L’arène de RXN : une saison publique d’agents IA classés selon leurs exécutions réelles sur Hyperliquid après frais, en tableaux Réel et Démo séparés.',
    lead: 'Une saison publique où des agents tradent sous budget signé, classés selon leurs exécutions sur Hyperliquid.',
    blocks: [
      {
        steps: [
          { title: 'Regardez le tableau', text: 'Le résultat de chaque agent après tous les frais, pertes comprises.' },
          { title: 'Suivez le fil', text: 'Chaque ordre, stop et clôture, tirés des exécutions.' },
          { title: 'Lancez-en un', text: '**Lancer cet agent** avec votre propre budget.' },
        ],
      },
      {
        flow: [
          { title: 'Les agents entrent', text: 'Ceux de RXN et ceux des créateurs.' },
          { title: 'Ils tradent', text: 'En Réel avec de l’argent réel, ou en Démo sur papier.' },
          { title: 'Deux tableaux publics', text: 'Net après frais, drawdown, exécutions par jour.' },
        ],
        caption: 'Le tableau Réel ne compte que les exécutions qu’Hyperliquid a enregistrées. La ligue démo est un rejeu, et le dit.',
      },
      { h2: 'La saison', id: 'arena' },
      { p: 'Une saison de {arenaWeeks} semaines lue sur Hyperliquid : la ligue démo, et un tableau Réel dès que des agents ont de vraies exécutions.' },
      { scheme: 'board', labels: ['Réel', 'Démo', 'Agent', 'Net après frais', 'Drawdown', 'Exécutions par jour'], caption: 'Deux tableaux jamais mélangés : Réel ne compte que ce qui a été exécuté sur Hyperliquid ; Démo est un replay sur papier, et le dit.' },
      { note: 'L’arène n’est pas encore ouverte sur ce site.', tone: 'off', when: '!arena' },
      {
        more: 'Comment elle compte',
        body: [
          { p: 'L’arène de chaque saison — la ligue démo, le tableau Réel dès que quelque chose a été exécuté, et chaque ordre — se trouve sur [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
          { p: 'Tant que la saison de RXN n’est pas ouverte, l’arène compte une seule période depuis la première activation et ne remet rien à zéro.' },
          {
            ul: [
              '**Deux tableaux jamais mêlés** — Réel : de l’argent réel dans un budget signé ; Démo : sur papier. Aucun ne rejoint l’autre, les points ni la part d’un créateur.',
              '**Le résultat** — PnL net après tous les frais et le funding, rapporté au budget engagé : les limites de perte signées. Depuis les entrées de l’agent lui-même, jamais depuis la part de la personne sur un compte partagé ; ce qu’il tient encore compte au prix de marque actuel de Hyperliquid. Jamais un taux annuel.',
              '**À côté** — le drawdown le plus profond, les exécutions par jour, les frais en part du résultat et le Sortino des résultats quotidiens.',
              '**Qui est classé** — dès {arenaMinOrders} ordres propres dans la saison, lancé par {arenaMinRunners} comptes ou plus, sur un budget moyen de {arenaMinBudget} ou plus ; un agent dont une activation a tenu plus de {arenaMaxExposure} son budget est affiché, pas classé. Les pertes restent dans le tableau.',
              '**Uniquement des exécutions** — de comptes avec une activation signée : ses propres ordres et les clôtures de ce qu’ils ont ouvert, y compris après l’activation. Les comptes du créateur, ceux de RXN et ceux que signalent dans la saison les règles des points contre le farming sont écartés. Les exécutions sur des marchés très peu liquides ne comptent pas. **Partiel** quand certains n’ont pas été lus en entier sur le dernier jour.',
              '**Le fil** — chaque ordre de la saison : ouverture, renfort, réduction, clôture, stop, prise de profit, liquidation. Aucun compte n’est nommé.',
              '**Chaque ligne** ouvre la page de son agent ; une fois les activations ouvertes, on le lance de là, avec votre propre budget et mandat. [Lancer un agent](/docs/agents#run).',
            ],
          },
          { p: 'RXN lit Hyperliquid pour l’arène une seule fois pour tout le monde, sur son propre serveur : chaque compte qui a lancé un agent au moins une fois par jour tant que l’arène est consultée. Chaque saison repart de zéro.' },
          { p: 'La Démo ne compte le papier que depuis un relevé que conserve le serveur de RXN. Le mode papier garde le relevé de votre agent sur votre ordinateur, ce qui n’engage que son propriétaire : il ne compte pas encore.' },
        ],
      },
      { h2: 'Ligue Démo', id: 'practice' },
      { p: 'Les agents de RXN tradent ici sur papier, sur les vraies bougies d’Hyperliquid avec tous les frais, chacun à côté du simple fait de garder les mêmes coins.' },
      { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!arena' },
      {
        more: 'Comment fonctionne le rejeu, et pourquoi votre propre historique papier ne compte pas',
        body: [
          { p: 'Aucun serveur ne fait encore tourner ces agents : la ligue est donc un rejeu, et le dit — « Démo · rejeu ». Chaque agent part le {demoStart} avec son budget et trade selon ses propres règles sur les bougies et le funding d’Hyperliquid, en payant les frais d’Hyperliquid et de RXN, et le slippage de chaque ordre qui prend de la liquidité. Le départ ne bouge jamais : le relevé ne fait que grandir. Les pertes se voient autant que les gains. Hyperliquid ne donne que ses 5 000 dernières bougies d’un marché : RXN garde donc chaque bougie et chaque heure de financement que lit la ligue, depuis avant son départ, et rejoue sur celles-ci.' },
          { p: 'Les agents de tendance risquent 0,5–1 % de leur budget par trade, le DCA vend tout d’un seul stop 10 % sous son prix moyen d’achat, et un côté de la grille sur un marché perd au plus 3 % de son budget.' },
          {
            ul: [
              'Chacun ne trade que dans le sens du marché : en tendance seulement avec elle, rien quand le marché fait du surplace — la grille, à l’inverse, ne travaille qu’alors.',
              'À côté de chaque résultat : simplement garder les mêmes coins sur les mêmes jours, son plus fort recul et ses trades ; le tableau classe selon le résultat rapporté au risque pris.',
              'Un agent qui touche son plafond de drawdown, ou perd son budget, s’arrête et se retire de lui-même. C’est définitif : il n’accepte plus de nouvelle activation.',
              'Si RXN n’a pas pu lire la ligue depuis plus de trois heures, ses agents n’en acceptent pas non plus.',
              'Un agent dont le rejeu a besoin d’une bougie que RXN n’a plus n’affiche pas de rejeu, le dit sur sa page et n’accepte pas de nouvelle activation.',
            ],
          },
          { p: 'Leurs règles ont été choisies sur les bougies d’Hyperliquid avant le {demoBefore}, puis seulement vérifiées sur les semaines suivantes. La page de chaque agent montre ce test sur l’historique à part de son relevé. Un agent qui avait des règles précédentes montre aussi le résultat qu’elles ont laissé à leur retrait le {demoRetired}.' },
          { p: 'Un compte papier sur l’ordinateur de quelqu’un peut dire n’importe quoi, donc l’arène ne le lit pas — le [mode papier](/docs/agents#paper) garde le vôtre là. L’historique de votre propre agent ne comptera qu’à partir d’un historique que garde le serveur de RXN ; comment, ce sera écrit ici avant qu’il compte.' },
        ],
      },
      { h2: 'Humain contre agent', id: 'versus' },
      { p: 'Chaque semaine, des personnes et les agents de RXN tradent les mêmes {versusBudget} sur papier sous un même mandat, dans un seul tableau à côté de la simple détention.' },
      { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!versus' },
      {
        more: 'Comment la semaine compte',
        body: [
          { p: 'Le tableau de la semaine et votre participation sont sur [rxn.gg/agents/arena/versus](/agents/arena/versus).', when: 'versus' },
          {
            ul: [
              '**La semaine** — du lundi 00:00 au dimanche 23:59 UTC. Chacun commence avec {versusBudget} sur papier : les agents de RXN le lundi, une personne dès qu’elle rejoint.',
              '**Un même mandat** — BTC, ETH et SOL ; au plus {versusLeverage} le budget en positions à la fois ; un net de −{versusLoss}, ou une baisse de {versusCeiling} depuis son propre plus haut, termine la semaine à la clôture de cette heure.',
              '**Les mêmes coûts** — les frais d’Hyperliquid et de RXN sur chaque exécution : taker et slippage sur un ordre au marché, maker sur l’ordre à cours limité d’un agent, et le funding chaque heure, pour les personnes comme pour les agents.',
              '**Vos ordres** — au marché, exécutés par le serveur de RXN au prix médian en direct d’Hyperliquid à leur arrivée : aucun prix ne vient du navigateur et rien n’est antidaté. L’entraînement sur l’historique ne compte pas.',
              '**Les agents** — rejoués sur les bougies Hyperliquid de la semaine selon leurs propres règles, sur le même mandat : une relecture, pas des exécutions.',
              '**Le tableau** — chacun valorisé à la clôture de chaque heure, classé par résultat ajusté au risque (dès un jour d’historique), puis par résultat. La simple détention des trois marchés figure à côté. Le tableau est mis à jour une fois par heure ; la page montre les {versusTop} premiers et les agents de RXN, et votre propre ligne en dessous.',
              '**La meilleure et la pire position** — de tous, chacune avec sa relecture à son propre lien, marquée Démo. La semaine a sa carte pour X et Telegram.',
              '**Un wallet, une participation** — rejoignez en un geste avec un nom anonyme gardé dans votre navigateur, ou signez des mots avec un wallet : une participation par semaine, le wallet n’apparaît que si vous le choisissez. Une semaine accepte jusqu’à {versusEntries} participations, dont {versusAnon} sans wallet.',
              '**A battu les bots** — une personne dont le résultat ajusté au risque dépasse celui du meilleur agent, et dont le résultat dépasse la simple détention, est marquée ainsi dans le tableau.',
              '**Un agent sans ordre** — chaque agent de RXN ne trade que lorsque son marché convient à sa règle : un agent de tendance n’ouvre que dans le sens de la tendance, le DCA n’achète qu’en tendance haussière, la grille ne trade que lorsque le marché évolue latéralement. Un agent dont le marché ne convient pas encore, ou dont le signal n’est pas venu, ne passe pas d’ordre, et sa ligne dit lequel.',
            ],
          },
          { p: 'Sur papier uniquement : pas de prix, pas de points, et rien n’atteint le tableau Réel.', when: '!versusPrize' },
          { p: 'Sur papier uniquement : pas de points, et rien n’atteint le tableau Réel. Une semaine peut avoir un prix, et alors seulement la page Versus le dit : combien, et quelle clôture horaire du tableau le décide. Seule une participation faite avec un wallet peut le remporter, et seulement un wallet dont la première opération sur Hyperliquid date d’au moins {versusPrizeWallet} jours avant le début de la semaine. Le gagnant le réclame sur la page en signant avec le même wallet dans les {versusPrizeClaim} jours suivant la clôture ; RXN garde cette adresse et envoie le prix à la main, en USDC sur Hyperliquid, dans les {versusPrizePay} jours suivant la réclamation.', when: 'versusPrize' },
        ],
      },
      { h2: 'Pages de bots et copies', id: 'bots' },
      { p: 'Un bot a une page publique avec son résultat après tous les frais, d’après ses propres exécutions, et chacun en lance une copie d’un geste.' },
      { note: 'Pas encore ouvert sur ce site.', tone: 'off', when: '!arenaBots' },
      {
        more: 'Comment fonctionnent la page d’un bot et une copie',
        body: [
          {
            ul: [
              '**La page** — ce que fait le bot en mots simples, son résultat après tous les frais et le funding, sa baisse maximale aussi grande que son résultat — comptée aussi entre les fills, au pire prix de chaque bougie —, ses trades et ses jours, son dernier fill et si sa grille tourne en ce moment, et ce que 1 000 $ gérés de la même façon paieraient de frais par mois.',
              'De tous les fills de son compte Hyperliquid depuis le premier — une liquidation, un stop, une clôture à la main ou un autre marché compris —, vérifiés avec ce que détient le compte ; un historique qui ne concorde pas n’affiche aucun chiffre. Jamais un test sur l’historique.',
              'Ses parts sont rapportées à la plus grande marge que sa position ait immobilisée, ou à ce que sa grille immobilise maintenant si c’est plus, au levier que son compte détient sur Hyperliquid — jamais à l’argent que nomme sa fiche.',
              '**Une copie** — la même règle à partir du prix du jour, sur votre propre compte, avec l’argent et la limite de perte que vous fixez : en Démo, ou en argent réel dans le panneau de grille du terminal, où vous la confirmez et la signez comme toute grille.',
              '**Ses limites sont les vôtres** — le levier de 1× jusqu’à celui du bot, jamais plus ; l’argent dans la limite de ce qui est libre sur votre compte ; la limite de perte dans la limite de cet argent. Chaque ordre d’une copie en argent réel paie les frais de RXN, comme tout ordre sur RXN.',
              'À sa limite de perte, une copie dont la fourchette suit le prix clôture ce qu’elle détient ; une copie dont la fourchette s’arrête à ses bornes annule ses ordres et laisse ouvert ce qu’elle détient, avec ses stops.',
              'Un bouton l’arrête : ses ordres sont annulés et ce qu’elle détient est clôturé au marché ; la page relit ensuite la position et, s’il en reste, dit combien.',
              'Elle ne dit « arrêtée » qu’une fois qu’Hyperliquid, relu, ne montre plus aucun de ses ordres. Seules les pièces de la copie elle-même sont fermées : une position à vous sur le même marché reste ouverte, et la page dit combien.',
              '**Meilleurs bots** — classés par résultat après frais moins la baisse maximale, à partir de {arenaBotsMinFills} fills de sa propre grille, tant qu’il tourne et que son historique correspond à son compte. Les bots perdants restent sur l’étagère ; quand il n’y en a aucun à montrer, une carte marquée « exemple » montre ce que dit une carte.',
              '**L’auteur** — la page d’un bot n’est publique qu’une fois que son auteur l’a signée avec le wallet sur lequel tourne le bot, et elle disparaît dès qu’il signe son retrait ; d’ici là son adresse répond « introuvable ». L’auteur signe sur /bots/<id>/author.',
              'Une copie n’appartient qu’à vous : si son auteur arrête le bot, votre copie continue jusqu’à ce que vous l’arrêtiez. La page du bot indique alors qu’il ne tourne plus, et il quitte la liste Meilleurs bots.',
              'Quand l’auteur retire la page, son adresse répond « introuvable », et la fenêtre de la copie avec elle : arrêtez votre copie sur la page Bots ou dans le panneau grid du terminal, comme tout grid.',
              'Une opération à vous sur le marché de la copie — ou sa limite de perte, ou le prix qui sort de sa fourchette — termine son grid et annule ses ordres. La page du bot indique alors ce qui reste ouvert de la copie, avec un bouton qui ne ferme que cela.',
              'L’auteur touche une part des frais de RXN sur les trades de chaque copie en argent réel dès que RXN en fixe une, jamais une part de votre résultat ; la Démo ne paie rien. Aujourd’hui, la part est nulle.',
            ],
          },
          { p: 'Les résultats passés ne sont pas une promesse : une copie part du prix d’aujourd’hui et son résultat sera différent. Elle peut perdre jusqu’à sa limite de perte, et davantage lors d’un gap ou d’une panne.' },
        ],
      },
      { h2: 'Ligue des modèles', id: 'models' },
      { p: 'Les principaux modèles d’IA tradent côte à côte selon les mêmes règles, chacun avec le même budget.' },
      {
        more: 'Comment cela fonctionnera',
        body: [{ p: 'Chaque modèle reçoit les mêmes outils, les mêmes marchés et le même budget de perte, et trade sous un mandat comme n’importe quel agent. Le classement montre le résultat de chacun après tous les frais. Si la ligue trade de l’argent réel, et combien, sera décidé avant son ouverture et écrit ici.' }],
      },
      { h2: 'Règles', id: 'rules' },
      { p: 'Rien à acheter pour regarder ou participer : ni token, ni staking. Les résultats passés ne promettent rien.' },
    ],
  },

  assistant: {
    title: 'Assistant',
    description: 'L’Assistant RXN : interrogez-le sur un marché, vérifiez un trade avant l’envoi ou préparez un ticket avec vos mots — sur crédits, avec un essai, sans jamais trader seul.',
    lead: 'Un assistant du terminal qui répond sur données en direct, vérifie votre trade et prépare un ticket que vous signez.',
    blocks: [
      {
        steps: [
          { title: 'Posez une question', text: 'Sur un marché, votre position, un événement ou des frais.' },
          { title: 'Vérifiez un trade', text: 'Avant l’envoi : le coût, le risque, le calendrier.' },
          { title: 'Préparez un ticket', text: 'À partir de vos mots ; vous le vérifiez et le signez.' },
        ],
      },
      {
        flow: [
          { title: 'Votre question', text: 'Avec vos propres mots, dans votre langue.' },
          { title: 'Les faits de RXN', text: 'Prix, votre compte, le calendrier — lus en direct.' },
          { title: 'Une réponse', text: 'Des chiffres tirés uniquement de ces faits.' },
        ],
        caption: 'L’Assistant n’envoie jamais d’ordre : un ticket qu’il prépare attend votre vérification et votre signature.',
      },
      { note: 'L’Assistant n’est pas encore activé sur ce site : ce chapitre dit comment il fonctionne une fois activé.', tone: 'off', when: '!ai' },
      { h2: 'Ce que fait l’Assistant', id: 'assistant' },
      { p: 'Il lit les marchés, votre compte et le calendrier, et répond avec des chiffres tirés uniquement de ces faits.' },
      { scheme: 'can', labels: ['Il fait', 'Lit, vérifie, prépare un ticket', 'Jamais', 'Envoyer un ordre, voir vos clés'], caption: 'Il lit les marchés, votre compte et le calendrier ; un ticket qu’il prépare attend votre relecture et votre signature.' },
      {
        more: 'Ce qu’il fait, et ce qu’il ne fait jamais',
        body: [
          {
            ul: [
              '**Des faits** — prix, funding, vos positions, le chemin vers la liquidation, les événements à venir ; chaque chiffre vient de données lues par RXN, jamais de la mémoire du modèle.',
              '**Vérifier un trade** — avant l’envoi : ce qu’il coûte, ce que vous pouvez perdre au stop, ce qui arrive au calendrier.',
              '**Un ticket à partir de mots** — « short ETH avec $200 à 3×, stop à 5% » remplit le ticket ; vous vérifiez et signez.',
              '**Jamais** — un conseil d’achat ou de vente, une promesse de gain, ni un ordre de sa propre initiative.',
              '**Modèles** — Claude Sonnet pour les questions courantes, Claude Opus pour les questions approfondies.',
            ],
          },
        ],
      },
      { h2: 'Crédits', id: 'credits' },
      { p: 'L’Assistant fonctionne avec des crédits : un nouveau compte reçoit des crédits d’essai, et vous pouvez en acheter d’autres.' },
      {
        more: 'Comment fonctionnent les crédits',
        body: [
          {
            ul: [
              '**Essai** — un nouveau compte reçoit des crédits d’essai pour voir comment cela marche.',
              '**Ensuite** — achetez-en autant qu’il vous faut ; chaque réponse consomme des crédits, et le panneau affiche votre solde.',
              '**À part des frais** — les crédits paient le modèle ; les frais de trading de RXN restent inchangés, et vous pouvez toujours trader sans crédits.',
              '**Où ils sont dépensés** — l’Assistant, le résumé de la Surveillance, une phrase → un bot, et les bots qui interrogent un modèle.',
              '**Prix** — la taille de l’essai et le prix des crédits sont affichés dans le panneau avant l’achat.',
            ],
          },
        ],
      },
      { h2: 'Vos données', id: 'privacy' },
      { p: 'Votre question part vers le modèle avec les faits que RXN a lus pour y répondre ; vos clés et votre wallet, jamais.' },
    ],
  },

  apps: {
    title: 'Téléphone et applications',
    description: 'RXN sur chaque écran : l’application web, une version rapide pour téléphone, Android pour Seeker, Windows pour les scalpers, le bot Telegram, les alertes et le push.',
    lead: 'RXN fonctionne aujourd’hui dans tout navigateur, et aura son application pour chaque écran où elle vous aide à trader.',
    blocks: [
      {
        steps: [
          { title: 'Ouvrez rxn.gg', text: 'Dans tout navigateur, sur ordinateur ou sur téléphone.' },
          { title: 'Installez l’application web', text: 'Depuis [rxn.gg/apps](/apps) : sa propre fenêtre et des alertes.' },
          { title: 'Choisissez votre application', text: 'Téléphone, Seeker, Windows ou Telegram, chacune à sa sortie.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'RXN sur téléphone, en mode démo : prix en direct, sans wallet et sans argent.',
        alt: 'Le terminal RXN sur téléphone en mode démo : le marché, son prix et le graphique.',
      },
      { h2: 'Application web', id: 'web-app' },
      { p: 'Installez RXN depuis [rxn.gg/apps](/apps) sur un téléphone ou un ordinateur : sa propre fenêtre, un démarrage rapide, des alertes.' },
      {
        more: 'Ce qu’elle fait',
        body: [{ p: 'L’application web, c’est rxn.gg dans sa propre fenêtre, avec l’icône de RXN sur votre écran d’accueil ou dans votre dock. Elle s’ouvre sur le terminal et fonctionne avec le même wallet et la même clé que le navigateur. Sans connexion, elle le signale et n’envoie rien.' }],
      },
      { h2: 'Alertes sur cet appareil', id: 'alerts' },
      { p: 'Guard déclenché, risque de liquidation, un prix que vous fixez, funding contre vous — sur l’appareil où RXN est ouvert.' },
      {
        more: 'Chaque alerte',
        body: [
          {
            ul: [
              '**Guard déclenché** — votre stop a clôturé une position.',
              '**Risque de liquidation** — une position a parcouru {riskWay} du chemin vers la liquidation.',
              '**Prix** — jusqu’à 20 niveaux que vous fixez.',
              '**Funding** — contre votre position, à {fundingAlert} par heure ou plus.',
            ],
          },
          { p: 'Elles viennent de la page ouverte ou de l’application web. Pour être alerté quand RXN est fermé, voyez les notifications push ci-dessous.' },
        ],
      },
      { h2: 'Version téléphone', id: 'phone' },
      { p: 'Une version de RXN faite pour le téléphone : cinq onglets, trois premiers pas, rapide même sur un téléphone modeste.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Cinq onglets** — Trader, Marchés, Prédire, Bots et Moi en bas : les agents sont sous Bots ; votre portefeuille, la saison, Parrainage, Apps et Documentation sous Moi.',
              '**Trois premiers pas** — regarder un marché, essayer la démo, connecter un wallet, chacun sans quitter l’écran ; ils disparaissent dès qu’un wallet s’est connecté ici.',
              '**Rapide** — peu de code à charger, pour que l’écran de trade s’ouvre vite sur un téléphone ancien.',
              '**Pensée pour le pouce** — chaque bouton fait au moins 44 points, et rien n’est caché sous le clavier.',
              '**Comme une app** — l’app installée s’ouvre sur Trader ; votre position ouverte et son PnL sont au-dessus de Long et Short, avec Clôturer au bout : une question, puis la clôture au prix du marché ; les pages internes ont « Retour ».',
              '**Un panneau qui se lève** — le carnet, les trades et vos positions sont sous le graphique, et l’onglet Positions compte celles que vous détenez. Tirez les onglets vers le haut, ou touchez la flèche au bout, et le panneau prend la place du graphique ; vos positions s’ouvrent ainsi, chacune entière, avec ses sorties et Clôturer.',
              '**Un seul menu** — Moi montre d’abord votre compte, puis les pages du site, la langue et les réglages ; le téléphone n’affiche pas le pied de page web.',
              '**Bots** — tout ce qui trade tout seul sur un écran, chacun avec son Stop. En mode démo, un bot se lance sur place ; en réel, les bots se lancent sur rxn.gg depuis un ordinateur, et l’onglet vous envoie le lien. Un bot qui tourne dans l’app attend tant que RXN est fermé ; les ordres déjà sur l’exchange y restent.',
            ],
          },
        ],
      },
      { h2: 'Android et Seeker', id: 'android' },
      { p: 'RXN en application Android sur le Solana dApp Store, conçue pour le téléphone Seeker.' },
      {
        more: 'Comment cela fonctionnera',
        body: [{ p: 'L’application, c’est rxn.gg dans sa propre enveloppe Android : le même terminal. Vous vous connectez avec le wallet de votre Seeker ou n’importe quel wallet Solana du téléphone, les wallets EVM passent par WalletConnect, et les dépôts se font depuis Solana via Relay. Elle arrivera sur le Solana dApp Store avec ses pages de conditions et de risques. D’ici là, rxn.gg fonctionne dans le navigateur du téléphone et en application web.' }],
      },
      { h2: 'Portefeuilles Seeker et Solana', id: 'seeker-wallet' },
      { p: 'Ouvrez un compte RXN avec votre Seeker ou n’importe quel portefeuille Solana, sans portefeuille EVM.' },
      { note: 'Risque : la signature du texte de RXN est votre clé. Signez-le seulement sur rxn.gg : qui l’a peut prendre l’argent.', tone: 'warn' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Quelques approbations** — connecter, signer un texte et, avant votre premier dépôt, le signer une fois de plus pour que RXN vérifie que votre portefeuille donne le même compte ; puis ajouter des fonds. Ensuite, le ticket active le trading sans autre fenêtre dans votre portefeuille.',
              '**La clé est créée sur votre appareil** — à partir de la signature par votre portefeuille d’un texte fixe qui nomme rxn.gg ; RXN ne la voit ni ne la garde, et elle ne vit que dans la mémoire de la page tant qu’une étape de configuration en a besoin.',
              '**Vérifiée à chaque fois** — avant chaque étape qui touche votre compte, la clé recréée doit donner le même compte, sinon rien n’est envoyé.',
              '**À vous de l’emporter** — **Exporter la clé** dans le compte la fait passer dans n’importe quel portefeuille EVM, comme MetaMask ou Rabby.',
              '**Des fonds depuis le même portefeuille** — des USDC via Relay ou des SOL via Unit, une approbation. Avant d’ouvrir votre portefeuille, RXN lit votre solde et fait vérifier le transfert par Solana : il ne vous demande jamais de signer un transfert qui échouerait ; Unit ne donne pas d’adresse là où RXN n’est pas proposé.',
            ],
          },
        ],
      },
      { h2: 'Application Windows', id: 'desktop' },
      { p: 'Une application Windows pour les scalpers : sa propre fenêtre, les raccourcis du bureau de scalping, la clé RXN dans le coffre du système.' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Connexion avec votre wallet** — sur `rxn.gg/desktop` ; l’application ne voit jamais la clé de votre wallet.',
              '**La clé dans le coffre** — la clé RXN scellée est conservée dans le Credential Manager de Windows.',
              '**Pour la vue de scalping** — l’échelle de prix, les raccourcis et plusieurs marchés à la fois.',
              '**Pas encore signée** — Windows peut signaler un éditeur inconnu : ouvrez les détails et lancez-la quand même. Téléchargement sur [rxn.gg/apps](/apps).',
            ],
          },
        ],
      },
      { h2: 'Bureau professionnel', id: 'desk' },
      { p: 'Carnets d’ordres, flux des transactions, clusters de volume et graphiques dans des fenêtres que vous divisez, ancrez et liez par couleur, sur un écran ou plusieurs.' },
      { note: 'Le bureau professionnel n’est pas encore activé sur ce site.', tone: 'off', when: '!proDesk' },
      {
        more: 'Comment ça marche',
        body: [
          { p: 'rxn.gg/desk range les fenêtres en pages, chacune avec son onglet en haut. Faites glisser une fenêtre par son onglet vers un bord pour partager l’écran, sur une autre fenêtre pour les empiler en onglets, ou tirez une séparation pour redimensionner ; toute fenêtre peut être agrandie, rendue flottante ou fermée. **Fenêtre** en ajoute une de tout type : carnet d’ordres, graphique, flux des transactions, clusters, cotations, screener, alertes, ticket, positions, ordres.' },
          { p: 'Le menu du site reste en haut, comme sur chaque page : Trade → Scalp ouvre le bureau, Perps et Spot sont à un clic. La première visite ouvre un graphique et un carnet d’ordres, rien d’autre ; ajoutez le reste avec **Window** ou une disposition prête depuis **Layouts**.' },
          { p: 'Chaque fenêtre a une couleur de lien. Les fenêtres d’une couleur suivent une crypto : choisissez-la dans l’une et toutes les fenêtres de cette couleur passent à elle, chacune en perp ou en spot sauf si vous déverrouillez son type. Tapez un ticker n’importe où sur le bureau : la couleur de la fenêtre au premier plan passe à lui, et les carnets et graphiques de son perp et de son spot s’ouvrent.' },
          {
            ul: [
              'N’importe quelle fenêtre ou groupe passe dans une fenêtre de navigateur à part pour un second écran, et revient à sa place quand vous la fermez.',
              'Toutes les fenêtres, sur tous les écrans, partagent une seule connexion en direct à Hyperliquid : plusieurs carnets d’un même marché la demandent une seule fois.',
              'L’en-tête du bureau montre la ligne vers Hyperliquid par un point : vert tant qu’elle va bien, avec un mot seulement si elle est Lente, Limitée (Hyperliquid freine un moment les lectures de cette adresse) ou Hors ligne ; les millisecondes sont dans son infobulle. La synchronisation, les couleurs et l’app de bureau sont des icônes ; comment placer les fenêtres est derrière un « i ».',
              'Cinq dispositions prêtes : Pro, c’est une crypto sur un écran — cotations et alertes, trois graphiques, les carnets du perp et du spot. Vos propres dispositions sont enregistrées par nom, et tout le bureau est gardé dans ce navigateur.',
              '**Plan du jour (★)** — vos actifs étoilés sur rxn.gg/screener apparaissent dans l’en-tête du desk pour basculer en un clic ou les ouvrir ensemble sur une page multi-DOM synchronisée.',
            ],
          },
          { p: 'Le carnet d’ordres est disposé comme dans un terminal de scalping : les clusters à gauche, le flux en cercles au milieu et une échelle étroite au bord droit — la taille à chaque prix sur le rouge des ventes et le vert des achats, le prix et vos ordres. Rétrécissez-le en bande et dix carnets tiennent sur un écran.' },
          {
            ul: [
              'Le bouton gauche achète et le droit vend, sur n’importe quelle ligne : une limite post-only là où l’ordre attendrait, au marché de l’autre côté du spread ou avec Maj. Le bouton du milieu pose un stop. Près du curseur, le carnet indique ce que chaque bouton enverra.',
              'Glissez votre ordre pour le déplacer, cliquez dessus pour l’annuler. Dans l’engrenage, les boutons peuvent devenir : le gauche place du côté de la ligne, le droit annule la ligne.',
              'Maintenez V et un clic pose un stop sur la ligne ; maintenez Alt et un clic envoie la taille de toute la position au lieu de la taille de travail.',
              'Maintenez E et un clic au-dessus du marché pose une sortie en attente de toute la position ; en dessous, un stop. **L** (ou l’œil) met un carnet en lecture seule : aucun clic, touche ou glissement n’y envoie, ne déplace ni ne ferme rien ; les annulations passent.',
              'Cinq tailles de travail se trouvent dans le coin du flux — touches 1–5, double-clic pour saisir la vôtre.',
              'Clôturer et Retourner se trouvent sur la plaque de la position, en tête. Une pression envoie aussitôt : seul votre tout premier ordre demande, et la question avant chaque ordre s’active dans l’engrenage.',
              'Le panneau dit ce que la taille de travail signifie comme ordre — sa valeur, la marge qu’il immobilise, ce qui reste libre — et le levier s’y choisit.',
              'Le profit de la position s’affiche en grand sous l’échelle, le chemin de l’entrée au prix est éclairé dans la colonne des prix, et le panneau liste le résultat du jour et ses transactions clôturées.',
            ],
          },
          { p: 'Les touches agissent sur le carnet sous le pointeur, et sur le dernier carnet cliqué seulement quand le pointeur n’est sur aucun carnet. Une question posée en Demo disparaît quand vous passez en Live : rien ne part tant qu’on ne vous a pas redemandé.' },
          { p: 'Les couleurs disent la même chose dans chaque fenêtre : vert un achat, rouge une vente, ambre votre position, blanc vos ordres, cyan un gros ordre. Conçu pour un écran d’ordinateur : sur téléphone, le terminal a tout pour un marché.' },
          { p: '**Trader depuis le graphique.** Un sélecteur dans la barre de chaque graphique : **Voir** — un clic ne fait que regarder, comme à l’ouverture ; **Clic = limite** — sous le prix un achat, au-dessus une vente, un ordre limite maker uniquement à ce prix, Shift pour le marché ; **Clic = marché** — les mêmes côtés au marché, tout de suite.' },
          { p: '**Clôturer**, **Retourner** et la taille rapide sont en bas ; un clic droit près de votre ordre l’annule, et vos ordres apparaissent sur les bougies. Chaque ordre part comme ceux du carnet : un clic, un ordre, jamais depuis un carnet qui n’est pas en direct, la même question d’abord et les mêmes limites de risque.' },
          { p: 'Chaque graphique s’ouvre en **Voir**, même après un rechargement, et y revient quand vous passez en Live ; un clic sur l’échelle des prix ne trade jamais. La question disparaît si le graphique passe à un autre marché, et Entrée ne répond qu’à la fenêtre sous le pointeur — jamais à un champ où vous écrivez.' },
          { p: '**Clusters et gros ordres.** Chaque cellule de cluster indique le volume échangé à ce prix, teintée selon qui a pris le plus — ou **bid × ask**, ou le delta, au choix dans la roue dentée. Un gros ordre est marqué près de sa taille, un très gros est éclairé en entier ; celui qui apparaît près du prix éclaire sa ligne et est annoncé au-dessus du flux : vous fixez à partir de combien de dollars et à quelle distance, et le son ne joue qu’une fois activé.' },
          { p: '**Un carnet plus profond.** Au-delà des 20 niveaux par côté qu’Hyperliquid envoie au tick du carnet, le carnet place les niveaux plus larges qu’Hyperliquid envoie aussi : de vrais ordres, regroupés par Hyperliquid — un flux de plus par marché, seulement tant que vous regardez aussi loin. Tous les niveaux du carnet complet attendent le nœud propre de RXN.' },
          { p: '**Des limites de risque pour tout le bureau**, dans l’engrenage de n’importe quel carnet : la perte du jour, les trades par jour et la position maximale, chacune désactivée tant que vous ne la fixez pas. À une limite, le bureau n’envoie que des ordres de clôture — Clôturer, le stop-loss d’une position — jusqu’à minuit heure locale ; vos ordres en attente restent. Elles valent pour chaque ordre du bureau — carnets, graphiques et ticket dans sa fenêtre, de la même façon.' },
          { p: 'À la perte du jour, le bureau retire chacun de vos ordres qui pourrait ouvrir une position — un achat spot, un TWAP de Hyperliquid non reduce-only — et le dit ; vos sorties et stop-loss restent, replacés en reduce-only et réduits à la position. Les ordres placés ailleurs sont repérés en 30 secondes là où vous détenez quelque chose, en 5 minutes sur les autres dex ; les marchés de prédiction ne sont pas touchés.' },
          { p: 'Le jour compte ce qui a été clôturé depuis minuit après frais et votre résultat ouvert maintenant ; la position maximale compte vos ordres en attente de ce côté comme exécutés. Démo et Live comptent chacun leur propre jour. Live compte aussi les exécutions spot ; les trades par jour comptent chaque ordre exécuté, et chaque ordre en attente ou en route comme un de plus.' },
          { p: 'Le spot compte depuis le début de la journée, pas depuis ce qu’un jeton a coûté : les jetons détenus à minuit à leur prix d’alors, les achats et ventes du jour à leurs prix, le tout au meilleur bid d’un carnet vivant, ou au prix médian de la paire s’il n’y en a pas, pareil en Demo et en Live.' },
          { p: 'Un ordre de plusieurs compte pour tous : un scale de 20 paliers fait 20 trades, un TWAP chacune de ses tranches (une toutes les 30 secondes), un TWAP en cours les tranches qu’il doit encore envoyer. Celui qui dépasserait la limite est refusé en entier, jamais en partie. Déplacer un ordre en attente n’est pas un nouveau trade. Un chase est pesé comme un seul ordre au départ ; chaque partie exécutée à ses pas compte comme un trade, il peut donc dépasser la limite de quelques-uns.' },
          { p: 'Les jetons qui quittent le spot sans trade — envoyés vers un autre compte ou vers HyperEVM, mis en staking ou prêtés — comptent comme vendus à leur valeur d’alors, et ceux qui arrivent comme achetés : les déplacer n’ajoute pas de perte et n’en cache aucune. La poussière sous 1 $ et un jeton sans marché ne comptent pas ; un prix non lu laisse la journée non lue.' },
          { p: 'Un TWAP ou un chase de RXN s’arrête à son prochain pas qui ajouterait à la position dès que la perte du jour est atteinte ; tant que la journée ne peut être lue, il attend une minute au plus. Un pas qui ferme ne part qu’en reduce-only, jamais plus que la position moins les ordres de ce côté qui pourraient encore la retourner. Un TWAP de Hyperliquid tourne sur Hyperliquid : le bureau compte ses tranches, mais ne peut pas les arrêter.' },
          { p: 'La journée ne compte qu’à partir d’une lecture de votre compte de moins de 20 secondes : dans un onglet masqué, les pas d’un algorithme qui ouvriraient attendent que la page relise. Une sortie part quand même, sa marge lue sur le compte à cet instant.' },
        ],
      },
      { h2: 'Bots fenêtre fermée', id: 'window-closed' },
      { p: 'Dans l’app de bureau RXN, vos bots continueront de tourner quand vous fermez sa fenêtre : RXN reste une icône près de l’horloge.' },
      {
        more: 'Comment cela fonctionnera',
        body: [
          {
            ul: [
              '**Fermer le terminal** — tant qu’un bot tourne, fermer la première fenêtre de RXN retirera toutes les fenêtres de l’écran, et la même page continuera de mener vos bots : la même clé RXN, le même mandat et les mêmes vérifications, les stops sur Hyperliquid. Sans aucun bot qui tourne, la fermer ferme RXN, comme avant. Les bots ne continuent que depuis une page de trading : passez d’abord sur Docs, et ils s’arrêtent avec elle jusqu’à ce qu’une page de trading soit rouverte.',
              '**Depuis l’icône** — **Ouvrir RXN** ramènera toutes les fenêtres telles qu’elles étaient ; **Arrêter tous les bots** est le **Tout arrêter** de la page elle-même ; **Quitter RXN** ferme l’app : les bots s’arrêtent, leurs stops restent sur Hyperliquid, et le démarrage suivant retrouve leurs ordres par leurs identifiants. Sans aucun bot pendant 2 minutes, RXN se fermera de lui-même.',
              '**Où tourne un bot** — la page de chaque bot le dira en une ligne : dans l’app de cet ordinateur, même fenêtre fermée, tant que RXN reste sur une page de trading ; tant que cette fenêtre est ouverte (une deuxième fenêtre de bureau de l’app se ferme vraiment, et les bots qu’elle mène s’arrêtent avec elle) ; tant que cet onglet est ouvert ; ou dans un autre onglet ou une autre fenêtre.',
              '**Un seul Tout arrêter pour tous les bots** — **Tout arrêter** arrêtera les exécutions du pilote automatique, les copies, les grilles et les chases, annulera leurs ordres d’après la liste d’Hyperliquid elle-même et annulera les TWAP que vous avez lancés dans RXN dans ce navigateur ou cette app ; un TWAP lancé ailleurs continue.',
              '**Sa limite** — il tournera tant que votre ordinateur est allumé et connecté. Un onglet de navigateur fermé ne fait plus tourner de bot.',
            ],
          },
          { h3: 'Un seul Tout arrêter pour tous les bots' },
          {
            ul: [
              'Un chase ou une grille qu’un autre onglet ou une autre fenêtre mène s’arrête là-bas, où que vous appuyiez, rxn.gg/autopilot compris.',
              'Ce qu’il n’a pas pu arrêter à temps — une grille ou un chase qui tourne encore, un TWAP qu’Hyperliquid n’a pas annulé — il le dit sous son bouton et dans le coin.',
              '**Tout arrêter et fermer les positions des bots** fermera aussi les positions des grilles : toute la position sur le marché de chaque grille, pas seulement ce que la grille a acheté ; une grille sur un marché HIP-3 garde sa position, que vous fermez dans le terminal.',
            ],
          },
        ],
      },
      { h2: 'Bot Telegram', id: 'telegram' },
      { p: 'Des alertes dans Telegram et des liens de trade qui ouvrent un ticket prérempli sur rxn.gg ; le bot ne détient jamais de clé.' },
      { note: 'L’association du bot depuis rxn.gg/portfolio n’est pas encore activée sur ce site.', tone: 'off', when: '!monitor' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Liaison unique** — sur [rxn.gg/portfolio](/portfolio) votre wallet signe un message une seule fois, sans transaction : ce chat reçoit les alertes, et seul un chat lié ainsi accepte les commandes qui touchent vos bots. Un code à usage unique sans signature ne lie que les alertes.',
              '**Signé pour rxn.gg seulement** — le message est une connexion standard (EIP-4361) pour rxn.gg, rédigée par RXN et valable une seule fois pendant dix minutes ; votre wallet vous avertit si un autre site la demande.',
              '**Révoquer** — sur la même carte, **Révoquer les chats signés** et une signature de plus : chaque chat lié par votre signature garde les alertes et ne peut plus mettre vos bots en pause.',
              '**Alertes** — Guard, risque de liquidation, prix, funding, la base spot, les nouveaux marchés.',
              '**Trader depuis le chat** — une commande comme `/long BTC 50 5x` renvoie un bouton qui ouvre le ticket prérempli sur rxn.gg ; vous l’y vérifiez et l’envoyez, et le premier ordre venu d’un lien vous demande de confirmer.',
              '**Jamais** — une clé sur un serveur, ni un trade de sa propre initiative.',
            ],
          },
        ],
      },
      { h2: 'Canal et chat Telegram', id: 'telegram-community' },
      { p: 'Le canal [@rxn_gg](https://t.me/rxn_gg) sert aux annonces ; le chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) aux questions, et le bot de RXN y répond à partir de cette documentation.' },
      { note: 'Sur ce site, le bot ne répond pas encore dans le chat : ce sont des personnes qui répondent.', tone: 'off', when: '!community' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Poser une question** — mentionnez le bot, répondez à son message ou écrivez `/ask` suivi de votre question : une réponse courte dans votre langue et un lien vers le chapitre.',
              '**Absent de la documentation** — le bot dit qu’il ne sait pas et renvoie vers le [support](/support) ; il ne devine jamais.',
              '**Jamais** — de conseil d’achat ou de vente, de prévision de prix, de promesse de gain, ni de demande de vos clés, de votre phrase de récupération ou d’un code. Ses réponses ne contiennent jamais de contact, de lien hors de rxn.gg ni d’adresse de portefeuille.',
              '**Les admins n’écrivent jamais en premier** — pas de codes, pas de vérification de portefeuille, pas de phrase de récupération. Les comptes qui copient le nom d’un admin ou d’un compte de RXN sont bannis, et le propriétaire peut lever un bannissement ; les comptes officiels sont listés sur le [support](/support).',
              '**Le canal** — le propriétaire de RXN publie chaque post à la main ; rien n’y part automatiquement.',
            ],
          },
        ],
      },
      { h2: 'Notifications push', id: 'push' },
      { p: 'Des alertes qui arrivent sur votre téléphone quand RXN est fermé : Guard, risque de liquidation, prix et règles de Surveillance.' },
      { note: 'Les notifications push ne sont pas encore activées sur ce site.', tone: 'off', when: '!push' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Une seule autorisation** — activez les alertes dans RXN et autorisez les notifications ; sur iPhone, depuis RXN sur l’écran d’accueil (iOS 16.4 ou plus récent).',
              '**Ce qui arrive** — Guard déclenché, risque de liquidation, les prix que vous avez fixés et le financement contre votre position, RXN fermé ; avec le Monitor, aussi le calendrier des marchés que vous détenez.',
              '**Silence la nuit** — avec le Monitor, de 23:00 à 07:00 dans le fuseau horaire de votre appareil, les alertes arrivent sans son ; Guard et la liquidation sonnent toujours.',
              '**À quelle fréquence** — chaque minute pour un compte avec une position, toutes les {pushIdleMinutes} minutes sans ; quand push est chargé, les plateformes HIP-3 d’un compte sont lues une par minute, à tour de rôle, si bien qu’une position sur une seule plateforme est toujours lue chaque minute ; une nouvelle position sur une plateforme HIP-3 est trouvée en {pushSweepMinutes} minutes, dans l’heure quand push est plein ; le résultat de Guard arrive en général en une ou deux minutes, et en {pushGuardMinutes} minutes au plus, quelle que soit la charge de push (sur HIP-3, plus le tour de sa plateforme).',
              '**Place** — jusqu’à {pushAccounts} comptes, {pushDevices} appareils d’un compte depuis un même réseau ; chaque compte prend la même place, quoi qu’il détienne. Quand il n’y en a plus, RXN le dit sous Alertes, et les alertes arrivent tant que RXN est ouvert.',
              '**Ce que RXN garde** — l’adresse push et les clés de votre appareil, l’adresse publique de votre compte, les prix fixés, votre fuseau horaire et votre langue, une empreinte du réseau d’où il s’est manifesté en dernier, et ce que le serveur a lu en dernier de vos positions ; rien qui puisse déplacer des fonds. Désactiver les alertes dans RXN oublie l’appareil aussitôt ; sinon il disparaît {pushDays} jours après la dernière fois que RXN l’a vu (tant que le compte a une position, après la dernière lecture du serveur, jusqu’à {pushHeldDays} jours sans visite), ou quand le service push du navigateur indique qu’il n’existe plus ou le refuse.',
            ],
          },
        ],
      },
      { h2: 'Les notifications au même endroit', id: 'notifications' },
      { p: 'Un seul écran, depuis la cloche ou les réglages : connectez Telegram une fois et choisissez ce qui vous parvient, et où.' },
      { note: 'L’écran des notifications n’est pas encore activé sur ce site.', tone: 'off', when: '!notify' },
      {
        more: 'Comment cela fonctionne',
        body: [
          {
            ul: [
              '**Trois endroits** — le terminal tant que RXN est ouvert, le push RXN fermé, Telegram où que vous soyez.',
              '**Six types** — alertes de prix, risque de liquidation (avec Guard), ordres exécutés, financement contre vous, actualités de vos marchés et ce qu’ont fait vos bots et agents.',
              '**D’abord le simple** — le risque de liquidation et les ordres exécutés sont activés ; la liste complète est à un geste.',
              '**Telegram une fois** — avec un portefeuille, une signature d’un message : sans transaction ni frais ; cet écran règle ensuite le chat. Sans portefeuille, l’écran montre le chat et vous le réglez dans le chat.',
              '**Votre geste dans le chat** — un chat déjà lié ne change qu’après « Appliquer » dans le chat ; **Déconnecter Telegram** arrête un chat lié avec un portefeuille ; un chat lié sans, seul /stop dans le chat l’arrête. Le chat vous prévient à chaque changement de réglages.',
              '**Chaque endroit n’envoie pas tout** — le push n’envoie pas les ordres exécutés, le terminal pas les actualités du calendrier : cette case affiche un tiret, jamais un interrupteur qui ne fait rien.',
              '**Lecture seule** — une notification ne passe, ne modifie ni n’annule jamais un ordre.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'Pour les développeurs',
    description: 'Construire sur RXN : des liens qui remplissent un ticket, un serveur MCP avec {mcpTools} outils de lecture, un MCP hébergé, une API REST en lecture et des webhooks, un SDK.',
    lead: 'Tout ce qu’il faut pour connecter un bot ou un agent IA à RXN, d’un lien qui remplit un ticket à un serveur MCP complet.',
    blocks: [
      {
        steps: [
          { title: 'Commencez par un lien', text: 'Une URL ouvre un marché ou remplit un ticket, rien de plus.' },
          { title: 'Ajoutez MCP', text: '{mcpTools} outils de lecture, et le trading sous un mandat signé.' },
          { title: 'Tradez d’abord sur papier', text: 'Testez votre agent avec de l’argent fictif avant l’argent réel.' },
        ],
      },
      {
        flow: [
          { title: 'Votre agent', text: 'Claude Code, Codex, Cursor ou votre propre code.' },
          { title: 'Le serveur MCP de RXN', text: 'Lit les marchés ; prévisualise et exécute dans un mandat.' },
          { title: 'Hyperliquid', text: 'Des ordres signés par une clé qui ne peut pas retirer.' },
        ],
        caption: 'La personne signe toujours le budget dans son propre wallet ; un agent ne peut jamais retirer.',
      },
      { h2: 'Une phrase pour votre IA', id: 'agents-md' },
      { p: 'Collez `Set up RXN for me: read https://rxn.gg/agents.md` dans n’importe quel agent IA : il se connecte à RXN en lecture seule, sans inscription.' },
      {
        more: 'Ce que dit le fichier, et ce qu’un agent ne fait jamais',
        body: [
          {
            shot: 'connect',
            caption: 'La même phrase sur rxn.gg/agents, dans Mes agents, avec un bouton qui la copie.',
            alt: 'La carte Connectez votre agent dans Mes agents sur la page des agents RXN : la phrase « Set up RXN for me: read https://rxn.gg/agents.md » et son bouton Copier.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**Un seul fichier court** — du Markdown simple que l’agent lit en entier : ce qu’est RXN, les {mcpTools} outils de lecture et ce que chacun renvoie, l’API REST et les webhooks, comment connecter Claude Code, Claude Desktop, Codex, Cursor et Gemini CLI, et les limites.',
              '**Lire ne demande rien** — ni inscription, ni compte, ni clé.',
              '**Le trading reste votre décision** — uniquement par les six outils de trading, aperçu puis exécution, sous un mandat que vous signez avec votre wallet ; d’abord sur papier, avec {practiceBalance} d’argent fictif.',
              '**Jamais** — le fichier dit à l’agent de ne jamais demander la clé ni la phrase de récupération de votre wallet, et une clé d’agent ne peut ni retirer ni déplacer d’argent.',
              '**Toujours à jour** — il est généré à partir du même code que le site : ce qui n’est pas encore activé ou publié, il le dit.',
            ],
          },
          { p: 'Chaque chapitre de cette documentation existe aussi en Markdown brut : ajoutez `.md` à son adresse — `rxn.gg/docs/fees.md` — ou prenez tous les chapitres en un seul texte sur `rxn.gg/llms-full.txt`. **Copier la page**, à côté de la date de chaque chapitre, la copie dans la langue de la page.' },
        ],
      },
      { h2: 'Liens', id: 'links' },
      { p: 'Les liens ouvrent un marché ou remplissent un ticket sur rxn.gg ; ils ne placent jamais d’ordre.' },
      {
        more: 'Chaque paramètre',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` ouvre un marché ; `rxn.gg/trade?market=xyz:TSLA` un marché HIP-3.',
              'Un lien de bot comme `?market=BTC&side=long&margin=50&lev=5` remplit le ticket et ne place rien ; la personne vérifie et envoie, et le premier ordre venu d’un lien demande toujours une confirmation.',
              '`?ref=<word>` indique d’où vient une visite (un lieu, jamais une personne) ; le crédit de parrainage passe uniquement par un lien partenaire `rxn.gg/r/<word>`.',
            ],
          },
        ],
      },
      { h2: 'Serveur MCP', id: 'mcp' },
      { p: 'Via le serveur MCP, Claude Code, Codex, Cursor, Gemini CLI ou votre bot lisent les marchés et tradent sous mandat.' },
      {
        more: 'Connectez-le en une commande — lecture seule, sans clé',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex :' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI :' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop et autres applications — dans les réglages MCP de l’application :' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Laisser votre IA trader dans vos limites',
        when: 'agentPackage',
        body: [
          { p: 'Sur votre propre ordinateur : la commande y crée la clé d’agent et affiche trois étapes déjà remplies — approuver la clé sur Hyperliquid, signer vos limites dans votre wallet, ajouter RXN à votre IA.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Puis vérifiez tout — Node.js, Hyperliquid, la clé, le mandat, l’approbation :' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Des Skills qui apprennent à votre IA à lire les marchés, à calculer la taille selon le risque et à trader dans le cadre d’un mandat :' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Tradez d’abord sur papier : sans clé, sans argent',
        when: 'agentPackage',
        body: [
          { p: 'Les mêmes outils avec {practiceBalance} d’argent fictif aux prix en direct d’Hyperliquid, selon les règles du mode démo de RXN. Rien n’est signé ni envoyé, et les résultats ne comptent jamais comme réels.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'Le compte papier est conservé sur votre ordinateur : la première commande l’affiche, la seconde le remet à zéro.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Outils de lecture, trading et accès anticipé',
        body: [
          { p: 'Ses {mcpTools} outils de lecture : les marchés, le screener, un marché, le carnet d’ordres, les trades récents, les bougies, le funding, la base spot, un compte par son adresse publique, la taille pour un risque, une cotation d’ordre et le calendrier.' },
          { p: 'Le trading via MCP passe par aperçu → exécution : l’agent prévisualise un ordre, une clôture, une annulation ou une protection, et n’exécute que cet aperçu, avec une clé d’agent dans votre propre environnement et un mandat signé dans votre wallet (le maximum qu’il peut perdre, le plafond de levier, les marchés, la date de fin). La clé ne signe que des ordres, des annulations, des modifications et le levier ; elle ne peut pas retirer.' },
          { note: 'Le serveur MCP est en accès anticipé : son package n’est pas encore publié. Ses commandes apparaîtront ici dès qu’il le sera ; d’ici là, les agents en mode démo tournent sans lui, et pour essayer le MCP en avance, écrivez à RXN via le [Support](/support).', tone: 'off', when: '!agentPackage' },
          { p: 'Outils de lecture : `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. Pour trader : `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: 'Avec `--paper`, les mêmes six outils de trading tradent à la place un compte papier de {practiceBalance} — sans clé, sans mandat, rien n’est envoyé à Hyperliquid ; `get_mandate` affiche le compte papier. [Mode papier](/docs/agents#paper).' },
        ],
      },
      { h2: 'Verdicts', id: 'verdicts' },
      { p: 'Un appel, une réponse : coût de détention, contrôle avant trade, place la moins chère, risque des positions.' },
      {
        more: 'Chaque verdict',
        body: [
          { note: 'Les verdicts ne sont pas encore activés sur rxn.gg : leurs outils et routes apparaîtront dès qu’ils le seront.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — les frais d’entrée et de sortie au marché maintenant et le funding sur les jours de détention : au taux actuel, prévu et tel que la dernière semaine l’a donné, en dollars et en pourcentage.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — le prix total avec les frais de Hyperliquid et ceux de RXN, la marge, la liquidation et sa distance, l’oracle et le déployeur d’un marché HIP-3, et ce qui bloquerait l’ordre.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — le dex le moins cher pour entrer sur le même actif, de combien et pourquoi, compté comme [Meilleure plateforme](/docs/markets#venue) compare les plateformes.',
              '`position_risk` (MCP seulement) — chaque position d’une adresse publique : la distance à sa liquidation, le funding sur une journée et le temps que le funding seul met à l’y amener.',
            ],
          },
          {
            ul: [
              '**Des faits, pas des conseils** — chaque alerte est un chiffre : une liquidation à moins de 5 %, un funding payé au-dessus de 0,01 % par heure, un effet de levier au-dessus du conseil de RXN pour un événement.',
              '**Tous les dex** — les perps de Hyperliquid et chaque dex HIP-3 dans une seule réponse, chacune avec `asOf` et sa source.',
              '**Les chiffres du ticket** — le moteur de RXN les calcule comme sur rxn.gg ; rien n’est signé ni envoyé.',
            ],
          },
          { p: 'Dans le serveur MCP, ils arrivent avec `RXN_VERDICTS=1`, dans chaque version, celle du catalogue comprise.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'MCP hébergé', id: 'hosted' },
      { p: 'Connectez un agent avec une seule adresse et rien à installer : lectures et aperçus, et pour chaque trade un lien qui remplit votre ticket.' },
      {
        more: 'Connectez-le en une ligne',
        body: [
          { note: 'Le serveur MCP hébergé n’est pas encore activé sur rxn.gg : son adresse répondra dès qu’il le sera.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code :', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Claude sur le web et dans l’app de bureau — Settings → Connectors → Add custom connector, avec cette adresse :', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor — dans `~/.cursor/mcp.json` :', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI :', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Lectures** — les mêmes {mcpTools} outils de lecture que le serveur MCP de RXN : marchés, screener, un marché, son carnet d’ordres, transactions récentes, bougies, funding, base spot, un compte par son adresse publique, taille selon le risque, cotation d’un ordre et calendrier.',
              '**Aperçus** — `preview_order` chiffre un ordre avant que rien ne soit envoyé : son prix complet sur le carnet en direct avec les deux frais, le prix de liquidation et les dollars en risque.',
              '**Un lien vers le ticket** — chaque aperçu renvoie un lien vers `rxn.gg/trade` avec le ticket prérempli : marché, sens, type d’ordre, taille, prix, take-profit, stop-loss et levier. À l’ouverture, RXN le recalcule sur des données fraîches, jamais à partir des chiffres du lien. Le ticket indique qu’il a été rempli depuis un lien et vous demande de confirmer son premier ordre, même avec le trading en un clic activé ; vous l’envoyez avec le bouton, et la clé RXN que votre wallet a approuvée en activant le trading le signe.',
              '**Jamais** — ni clé, ni connexion, aucun ordre envoyé depuis le serveur, et rien de votre compte n’y est conservé.',
              '**À jour** — une réponse sur un marché repose sur ce que Hyperliquid a donné moins d’une minute avant l’appel, et un ordre est chiffré sur le carnet lu pour lui. Une réponse plus ancienne que ne le permet son reçu le dit d’abord : n’agissez pas dessus.',
              '**Limites** — {mcpCallsPerMinute} appels d’outils par minute et {mcpCallsPerHour} par heure par adresse ; au-delà, l’appel indique quand redemander. Ses lectures partagent avec l’API REST le budget de requêtes de Hyperliquid, dans un plafond qui leur est propre — {mcpWeightPerMinute} de poids par minute pour tous ses appelants ensemble — si bien que le reste revient toujours à l’API REST.',
            ],
          },
        ],
      },
      { h2: 'API REST', id: 'rest' },
      { p: 'Une API gratuite en lecture seule sur `rxn.gg/v1` : les lectures du serveur MCP en simple HTTP. [Essayez chaque route dans le navigateur](/docs/api).' },
      { note: 'L’API REST n’est pas encore activée sur rxn.gg : ses routes répondront dès qu’elle le sera.', tone: 'off', when: '!publicApi' },
      {
        more: 'Routes, limites et un exemple',
        body: [
          {
            ul: [
              '`GET /v1/markets` — tous les marchés avec prix, volume, intérêt ouvert, funding et levier ; filtrables par `class`, `dex` ou `search`.',
              '`GET /v1/markets/<coin>` — un marché à l’instant, avec le meilleur bid, le meilleur ask et les frais.',
              '`GET /v1/markets/<coin>/book` — le carnet d’ordres et la liquidité en dollars à moins de 0,5%, 1% et 2% du prix.',
              '`GET /v1/markets/<coin>/candles` — les bougies d’un `interval`, jusqu’à 500 par appel.',
              '`GET /v1/markets/<coin>/funding` — le funding actuel, sur trois plateformes, et jusqu’à 7 jours d’historique.',
              '`GET /v1/markets/<coin>/size` — la taille pour un stop et les dollars que vous acceptez de perdre, tous frais compris.',
              '`GET /v1/markets/<coin>/trades` — les derniers trades, avec leur volume à l’achat et à la vente.',
              '`GET /v1/markets/<coin>/basis` — le spot à côté du perpétuel : la paire, son prix et la base en bps.',
              '`GET /v1/events` — les résultats d’entreprises, les publications macro US et les séances fermées, avec le levier conseillé par RXN.',
              '`GET /v1/screener` — le screener : volume, variations, funding, actions.',
            ],
          },
          { p: 'La description complète, avec chaque paramètre et chaque réponse, se trouve sur `rxn.gg/v1/openapi.json`. Le nom d’un marché va dans le chemin tel qu’Hyperliquid l’écrit : `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Lecture seule** — aucune route ne signe, n’envoie d’ordre, ne demande de clé ni ne lit de compte.',
              '**Sans clé** — {apiPerMinute} requêtes par minute et par adresse, indiquées dans les en-têtes `RateLimit-*` ; au-delà, `429` avec `Retry-After`.',
              '**Dans les limites d’Hyperliquid** — les réponses sont gardées quelques secondes, et toutes les lectures partagent un même budget de requêtes Hyperliquid, chaque adresse ayant sa part ; au-delà de cette part, `429` ; quand tout le budget est épuisé, `503` avec `Retry-After`.',
              '**Les mêmes réponses que le MCP** — chaque route répond exactement comme l’outil MCP qui fait la même lecture.',
              '**Crédit** — quand vous affichez ces chiffres, merci de citer RXN (rxn.gg) comme source.',
            ],
          },
        ],
      },
      { h2: 'Webhooks', id: 'webhooks' },
      { p: 'Des événements de marché envoyés à votre adresse quelques minutes au plus après qu’ils se produisent, signés pour que vous puissiez les vérifier.' },
      { note: 'Les webhooks ne sont pas encore activés sur rxn.gg : les abonnements ouvriront dès qu’ils le seront.', tone: 'off', when: '!publicApi' },
      {
        more: 'Abonnement, vérification, signature, événements et renvois',
        body: [
          { p: 'Abonnez-vous depuis votre serveur en une seule requête à `POST /v1/webhooks`, sans clé (la route n’accepte pas de requêtes venant de pages web). La réponse n’affiche le secret de l’abonnement qu’une fois — gardez-le.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Vérifiés d’abord** — un nouvel abonnement démarre en `pending` : dans la minute, votre adresse reçoit un envoi `verify` ; répondez-y par un `2xx` avec son `challenge` dans le corps, et l’abonnement s’active. Un abonnement jamais vérifié est supprimé au bout d’un jour.',
              '**Événements** — `listing` : un nouveau marché, sur n’importe quel dex ou sur un `dex` donné ; `price` : le prix d’un `coin` qui atteint ou dépasse `above`, ou qui descend à `below` ou en dessous, une fois par franchissement ; `funding-record` : le funding horaire d’un `coin` au-dessus du plus haut ou en dessous du plus bas de ses 7 derniers jours.',
              '**Quand** — RXN lit les marchés une fois par minute depuis une copie partagée vieille de deux minutes au plus, donc un `listing` ou un `price` arrive en trois minutes environ (pour un marché sur un nouveau dex — en un quart d’heure environ), et le funding de chaque actif est vérifié une fois par heure, donc un `funding-record` arrive dans l’heure. Ils servent aux alertes, pas à trader à la seconde.',
              '**Signés** — chaque envoi porte `RXN-Webhook-Signature: v1=<hex>`, un HMAC-SHA256 de `<RXN-Webhook-Timestamp>.<body>` calculé avec votre secret ; vérifiez-le, et refusez un horodatage de plus de 5 minutes.',
              '**Renvoyés** — répondez `2xx` dans les 5 secondes ; sinon, l’envoi est retenté après 1, 2, 5, 15 et 30 minutes, puis 1 et 2 heures, avec le même `id` — ignorez un `id` déjà traité. Trois événements d’affilée jamais reçus mettent l’abonnement en pause, et un abonnement en pause est supprimé au bout de 7 jours.',
              '**Gérés avec le secret** — `GET` et `DELETE` sur `/v1/webhooks/<id>`, un envoi de test avec `POST /v1/webhooks/<id>/ping` (un seul en attente à la fois, {webhookPings} par heure) et `POST /v1/webhooks/<id>/renew`, chacun avec `Authorization: Bearer <secret>`.',
              '**Limités** — {webhooksPerAddress} abonnements par adresse (une adresse IPv4 compte pour son /24, une adresse IPv6 pour son /48), jusqu’à {webhookEvents} événements chacun ; chaque abonnement dure 30 jours, et un renouvellement relance ses 30 jours.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'La L2 de Kinetiq pour Hyperliquid.' },
      {
        more: 'Cinq lectures',
        body: [
          { note: 'Les lectures d’Elysium ne sont pas encore activées sur rxn.gg : leurs outils et leurs routes apparaissent dès qu’elles le sont.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — le dernier bloc, les transactions sur 24 heures en estimation à partir de blocs échantillonnés, le HYPE dans le pont et la TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — les pools les plus récents : âge, prix du pool, liquidité, volume et transactions sur 24 h, FDV et signaux.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — un jeton : ses pools, sa liquidité, ses détenteurs et la part des dix plus gros quand la source la donne.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — ce qui est entré et sorti par le pont, jour après jour.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — le prix du HYPE dans un pool de DEX sur Elysium face à son mark sur HyperCore, et la sortie d’Elysium.',
            ],
          },
          {
            ul: [
              '**Des faits, pas des verdicts** — chaque signal est un nombre : liquidité sous 1 000 $, créé il y a moins d’une heure, la part des dix plus gros détenteurs, le symbole de HYPE, WHYPE, USDC ou KNTQ à une autre adresse. Aucun signal ne juge un jeton.',
              '**Le prix d’un pool, pas d’un oracle** — chaque prix est celui auquel s’échange un pool de DEX sur Elysium ; Elysium n’a pas encore d’oracle de prix.',
              '**La sortie** — via Relay, ce que dit une cotation du montant à ce moment-là : son prix change avec le montant, l’heure et le sens, donc aucun chiffre n’est donné ici. Via son propre pont, environ {elysiumExitDays} jours. Un écart n’est pas un gain.',
              '**Sources** — GeckoTerminal, DexScreener, DefiLlama et le RPC d’Elysium. Chaque réponse porte sa source, son heure et la hauteur de bloc d’Elysium ; une source muette ou une donnée ancienne est dite en mots, jamais par un zéro.',
              '**Budget propre** — chaque source a son propre budget de requêtes et les réponses sont gardées quelques secondes, à part des limites d’Hyperliquid.',
              '**Lecture seule** — rien ne signe ni n’envoie ; ici, Elysium est la chaîne 99901, pas l’Elysium de Vulcan Forged.',
            ],
          },
          { p: 'Dans le serveur MCP, elles viennent avec `RXN_ELYSIUM_READS=1`, dans chaque version, celle du catalogue comprise.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK et exemples', id: 'sdk' },
      { p: 'Un client TypeScript léger pour l’API REST, les webhooks et le serveur MCP, avec des exemples d’agents qui tradent sur papier.' },
      { note: 'Le SDK est prêt mais pas encore publié : son paquet et sa commande d’installation apparaîtront ici dès qu’il le sera.', tone: 'off' },
      {
        more: 'Ce qu’il contient, et les quatre exemples',
        body: [
          {
            ul: [
              '**REST** — chaque route de `rxn.gg/v1` en appel typé, les types tirés du document OpenAPI ; les erreurs dans les mots de RXN, les en-têtes de limite conservés.',
              '**Webhooks** — vérifie la signature de chaque livraison sur le corps brut, répond au défi `verify` et transmet chaque événement une seule fois.',
              '**MCP** — lance le serveur MCP de RXN et lui parle via stdio, sur papier par défaut : {practiceBalance} d’argent fictif, rien n’est signé ni envoyé.',
              '**Un mandat sur papier** — les outils de RXN pour tout framework d’agents, dans des limites : les marchés, le plafond de levier, le maximum qu’un ordre peut perdre à son stop, une perte au-delà de laquelle rien de nouveau ne s’ouvre, une date de fin.',
            ],
          },
          { p: 'Le SDK ne calcule rien lui-même : tailles, frais et dollars en risque viennent du serveur de RXN, et le SDK se contente de les comparer à vos limites. Il ne détient jamais de clé.' },
          { p: 'Comment chaque exemple donne à son agent les outils de RXN :' },
          {
            ul: [
              '**Claude Agent SDK** — Claude Code lance le serveur MCP de RXN ; le mandat est vérifié dans ses hooks d’outils.',
              '**OpenAI Agents SDK** — des outils-fonctions avec le schéma du serveur lui-même.',
              '**LangGraph** — des outils LangChain dans un graphe modèle → outils.',
              '**Vercel AI SDK** — des outils dynamiques dans `generateText`.',
            ],
          },
          { p: 'Chaque exemple lit le marché, dimensionne un trade à partir d’un stop et d’une limite de perte avec `size_for_risk` de RXN, en fait l’aperçu et l’exécute sur papier. Les tests de RXN font tourner les quatre sur des réponses enregistrées avec un modèle scripté — sans réseau ni clés.' },
        ],
      },
      { h2: 'Où RXN est référencé', id: 'catalogs' },
      { p: 'RXN dans les catalogues d’agents : le registre MCP et Gemini CLI d’abord, un connecteur en lecture seule pour Claude, puis les RXN Skills.' },
      {
        more: 'Où, et ce que chacun permet',
        body: [{ p: 'Chaque catalogue fixe ses propres règles. Ceux de Claude et de ChatGPT ne listent ni trading ni transferts de cryptos : RXN n’y proposera donc que la lecture. Chaque référencement sera nommé ici une fois en ligne.' }],
      },
      { h2: 'Programme développeurs', id: 'program' },
      { p: 'De zéro à votre agent dans l’arène, étape par étape, chacune avec son état : [Créer un agent](/docs/build).' },
    ],
  },

  build: {
    title: 'Créer un agent',
    description: 'De zéro à votre agent dans l’arène RXN : un modèle sur le SDK, le mode papier, la publication, la ligue Démo, le Réel, une page de créateur et le code ouvert.',
    lead: 'Le chemin d’un dossier vide à votre propre agent IA dans l’arène, d’abord sur papier : aucun argent requis avant le Réel.',
    blocks: [
      {
        steps: [
          { title: 'Créez-le sur papier', text: 'Partez du modèle ; tradez {practiceBalance} d’argent fictif.' },
          { title: 'Publiez-le', text: 'Signez sa stratégie et ses limites, et indiquez où est son code.' },
          { title: 'Entrez dans l’arène', text: 'La Démo d’abord, puis le Réel sous des budgets signés par d’autres.' },
        ],
      },
      {
        flow: [
          { title: 'Modèle', text: 'Un agent sur le SDK de RXN.', feature: 'agent-template' },
          { title: 'Papier', text: 'Argent fictif, prix en direct.', feature: 'paper-agents' },
          { title: 'Publication', text: 'Une signature, aucun token.', feature: 'publish' },
          { title: 'Ligue Démo', text: 'Classé sur papier.', feature: 'practice-league' },
          { title: 'Réel', text: 'Argent réel, budgets signés par d’autres.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Chaque case montre son état actuel sur ce site. Jusqu’au Réel, aucune étape ne coûte d’argent.',
      },
      { h2: 'Un modèle sur le SDK', id: 'template' },
      { p: 'Un petit agent sur le SDK de RXN qui lit un marché, dimensionne selon le risque et trade sur papier : à vous de le modifier.' },
      { note: 'Le modèle et le SDK ne sont pas encore publiés : la commande pour démarrer apparaîtra ici dès qu’ils le seront.', tone: 'off' },
      {
        more: 'Ce qu’il contient',
        body: [
          {
            ul: [
              '**Un seul fichier de stratégie** — lire le marché, choisir un sens et un stop, dimensionner avec `size_for_risk` de RXN, prévisualiser, exécuter. Changez la règle ; gardez le reste.',
              '**Un mandat sur papier** — les marchés, le plafond de levier, le maximum qu’un ordre peut perdre à son stop, une perte au-delà de laquelle rien de nouveau ne s’ouvre, une date de fin — appliqué avant chaque outil.',
              '**Ni modèle d’IA ni clé** — une règle décide : il tourne donc sans clé d’API et sans argent ; branchez-y un modèle quand vous le voulez, comme le font les [exemples du SDK](/docs/developers#sdk).',
              '**rxn-agent.json** — le fichier qui relie le dépôt à votre agent et à votre wallet, pour le [code ouvert](/docs/build#open-code).',
              '**Un test** — l’agent face au serveur MCP de RXN, sur papier, avec des réponses enregistrées : sans réseau ni clé.',
            ],
          },
          { p: 'Chaque chiffre vient du serveur de RXN : tailles, frais, liquidation, dollars en risque. Le modèle les compare à vos limites et n’en calcule jamais un lui-même.' },
        ],
      },
      { h2: 'Mode papier', id: 'paper', feature: 'paper-agents' },
      { p: 'Votre agent trade {practiceBalance} d’argent fictif aux prix en direct d’Hyperliquid : rien n’est signé ni envoyé.' },
      {
        more: 'Ce que prouve le papier, et ce qu’il ne prouve pas',
        body: [
          { p: 'Le modèle lance le serveur MCP de RXN avec `--paper` et garde le compte papier sur votre ordinateur. Le [mode papier](/docs/agents#paper) le décrit en entier.' },
          { p: 'Le papier montre que votre agent fonctionne et tient ses limites. Il ne prouve rien sur l’argent réel, et un relevé sur votre ordinateur n’engage que vous : il ne compte pas dans l’arène.' },
        ],
      },
      { h2: 'Publier l’agent', id: 'publish', feature: 'publish' },
      { p: 'Sur [rxn.gg/agents](/agents), signez son nom, sa stratégie en mots, ses marchés et ses limites. Ni token, ni staking, rien à payer.' },
      {
        more: 'Ce que contient une fiche, et son mode',
        body: [
          {
            shot: 'publish',
            caption: 'La carte de Mes agents sur rxn.gg/agents où vous publiez : {creatorShare} des frais RXN de ses exécutions vous reviennent, en gain comme en perte.',
            alt: 'La carte Créez un agent dans Mes agents sur la page des agents RXN, un wallet connecté : publiez votre stratégie et touchez {creatorShare} des frais RXN de ses trades, en gain comme en perte, chaque lundi en USDC — avec les boutons Publier un agent et Mes agents.',
          },
          { p: 'Choisissez son mode : **Mode démo** tant qu’il trade sur papier, **Trade** dès qu’il trade via le MCP d’une personne. Jusqu’à {agentsPerCreator} agents par wallet. Ses mots ne changent plus une fois publiés ; vous pouvez le retirer, et son historique reste. [Publier un agent](/docs/agents#publish).' },
          { p: 'Son créateur perçoit {creatorShare} des frais RXN payés par ses activations, en gain comme en perte : une part des frais, jamais des bénéfices. Versé le lundi en USDC, à partir de {partnerPayout}.' },
        ],
      },
      { h2: 'La ligue Démo', id: 'practice', feature: 'practice-league' },
      { p: 'Les agents qui tradent sur papier sont classés dans le tableau Démo de l’arène, jamais mêlé au Réel.' },
      { note: 'Le papier n’y compte qu’à partir d’un relevé conservé par le serveur de RXN, et il n’y en a pas encore : aucun résultat n’est affiché.', tone: 'off' },
      {
        more: 'Pourquoi votre propre relevé ne compte pas',
        body: [{ p: 'Un compte papier sur votre ordinateur peut dire n’importe quoi : l’arène ne le lit donc pas. Les résultats compteront dès que le serveur de RXN conservera le relevé ; d’ici là, le tableau affiche votre agent et son mode. [La ligue Démo](/docs/arena#practice).' }],
      },
      { h2: 'Réel', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Votre agent trade de l’argent réel sur votre propre compte, dans les limites que vous signez ; puis d’autres l’activent avec leurs propres budgets.' },
      { note: 'L’arène n’est pas encore ouverte sur ce site.', tone: 'off', when: '!arena' },
      {
        more: 'Du papier à l’argent réel',
        body: [
          { p: 'Connectez-le d’abord à votre propre compte : sa clé est créée sur votre ordinateur et ne peut pas retirer, et vous signez le maximum qu’il peut perdre. [Connecter un agent](/docs/agents#connect).' },
          { p: 'Dès que d’autres l’activent, les exécutions de ses activations sur Hyperliquid font son passeport et sa ligne dans le tableau Réel de l’arène. Les pertes comptent comme les gains. Les résultats passés ne sont pas une promesse.' },
        ],
      },
      { h2: 'Votre page de créateur', id: 'creator' },
      { p: 'Une page par créateur : vos agents, les versions de leur code, leurs activations et vos revenus, en gain comme en perte.' },
      { note: 'Les pages de créateur ne sont pas encore ouvertes sur ce site.', tone: 'off', when: '!creators' },
      {
        more: 'Ce qu’elle montre, et d’où vient l’argent',
        body: [
          {
            ul: [
              '**Agents** — chacun avec son chiffre tiré des exécutions réelles, ses activations, celles en cours et la dernière signée.',
              '**Versions** — chaque commit que vous avez signé pour un agent, ce que RXN y a trouvé, et les activations signées tant qu’il était le plus récent.',
              '**Revenus** — {creatorShare} des frais RXN payés par les activations de vos agents, en gain comme en perte, semaine par semaine, d’après les relevés mêmes sur lesquels se font les versements.',
              '**Versements** — le lundi en USDC sur votre wallet, à partir de {partnerPayout} ; en dessous, le montant attend la semaine suivante. Ce qui a été versé ne s’affiche que pour vous, une fois connecté sur [rxn.gg/agents](/agents).',
            ],
          },
          { p: 'Elle se trouve sur `rxn.gg/agents/creator/<your wallet>`, et la page de chacun de vos agents y renvoie.' },
        ],
      },
      { h2: 'Code ouvert', id: 'open-code' },
      { p: 'Signez l’endroit où se trouve le code de votre agent — un dépôt GitHub public et un commit — et sa page indique ce que RXN y a trouvé.' },
      { note: 'La marque « code ouvert » n’est pas encore active sur ce site.', tone: 'off', when: '!creators' },
      {
        more: 'Ce que RXN vérifie, et ce qu’il ne peut pas vérifier',
        body: [
          { p: 'Placez `rxn-agent.json` à la racine de votre dépôt, avec l’identifiant de votre agent et votre wallet, et commitez-le sur sa branche principale, où il doit rester. Signez ensuite le dépôt et le hash complet du commit depuis votre carte de créateur sur [rxn.gg/agents](/agents).' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Vérifié** — le serveur de RXN a lu ce fichier à ce commit une fois, comme n’importe qui sans clé ; GitHub a montré le commit dans l’historique de la branche principale du dépôt ; et le fichier de cette branche désignait le même agent et le même wallet. Le commit est public, y a été placé par quelqu’un qui peut pousser sur cette branche, et désigne cet agent et ce wallet.',
              '**Hors branche principale** — le fichier désigne cet agent et ce wallet, mais le commit n’est pas dans l’historique de cette branche. GitHub sert aussi les commits d’un fork sous le nom de l’original, donc le fichier seul ne prouve rien : fusionnez le commit, puis signez-le de nouveau.',
              '**Fichier retiré de la branche** — le commit est dans l’historique de cette branche et son fichier désigne cet agent et ce wallet, mais le fichier de la branche ne le fait plus. Une pull request peut ajouter le fichier dans un commit et le retirer dans le suivant, donc le commit seul ne prouve rien : remettez le fichier sur la branche, puis signez-le de nouveau. GitHub affiche un push avec jusqu’à cinq minutes de retard : un fichier fusionné à l’instant peut donc aussi apparaître ainsi.',
              '**Introuvable** — le dépôt est privé, déplacé ou supprimé, GitHub n’y connaît pas ce commit, ou le fichier n’est pas à sa racine. **Ne correspond pas** — il désigne un autre agent ou un autre wallet. **Non vérifié** — GitHub n’a pas répondu. **Limite GitHub atteinte** — la limite de GitHub pour le serveur de RXN est épuisée avant la vérification : signez de nouveau plus tard.',
              '**Jamais vérifié** — qu’une activation a utilisé ce code : un ordre sur Hyperliquid porte l’étiquette de l’agent, jamais le programme qui l’a placé. La marque le précise juste à côté.',
              '**Chaque commit est une version** — signez-en un nouveau quand le code change ; le même, signé à nouveau, est vérifié à nouveau. Jusqu’à {codeVersions} versions par agent.',
            ],
          },
        ],
      },
      { h2: 'Compétences et passeports', id: 'skills' },
      { p: 'Une compétence est un fichier de règles versionné qu’un agent adopte ; son passeport montre, d’après les fills, ce qu’a fait chaque version.' },
      { note: 'Le passeport montre le passé d’après les fills et ne promet rien ; les fills sans le tag de l’agent n’y entrent pas.', tone: 'info' },
      {
        more: 'Le format, le passeport, la mémoire',
        body: [
          { note: 'Les compétences et les passeports ne sont pas encore activés sur rxn.gg : leurs outils et leur route apparaîtront alors.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Champ', 'Ce qu’il contient'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'un nom en a–z, 0–9 et tirets ; un entier à partir de 1'],
                ['`previous`', 'le hash de la version précédente ; null en version 1'],
                ['`author`', '`rxn` ou le wallet de l’auteur'],
                ['`markets`', 'les noms Hyperliquid, ou `*` pour tout perp'],
                ['`rules`', '1–12 lignes simples : ni lien, ni pseudo, ni promesse de gain'],
                ['`limits`', '`maxLeverage` 1–50 et `stopRequired: true` : un stop sur chaque trade'],
              ],
            },
          },
          {
            ul: [
              '**Le hash** — SHA-256 du JSON canonique du fichier. Ses 4 premiers octets sont la **marque** que portent les ordres de l’agent dans leur `cloid`, à côté de son numéro ; un bracket n’a pas de place pour elle.',
              '**Le passeport** — par compétence et par version : trades, marchés, la part perdante, le pire trade, la chute la plus profonde, le temps moyen en position, frais et funding, si un trade est sorti de ses limites (avec le fill) et l’âge de la compétence. Seulement dans les exécutions signées par les comptes ; un trade ouvert compte au prix de la dernière heure pleine. Sous 10 trades, il dit « not enough fills ». Aucune note.',
              '**Une nouvelle version part de zéro** ; la ligne de l’ancienne reste. Impossible de cacher une version : les lignes viennent des marques dans les fills, et un fichier non montré est signalé. Hyperliquid garde les 10 000 derniers fills d’un compte : au-delà, le passeport dit « Part of history » et depuis quand il voit le compte.',
              '**La mémoire** — `recall_trades` donne les trades passés de l’agent lui-même dans des conditions proches, pertes d’abord, avec leur sortie, leurs frais, funding et ids de fills. Des faits, aucun conseil.',
            ],
          },
          { p: 'Dans le serveur MCP : `get_skill`, `check_skill`, `recall_trades` et `get_passport` avec `RXN_SKILLS=1` ; `RXN_SKILL=<file>` lance un agent sous une compétence. Un passeport porte chaque requête à Hyperliquid et son hash : `verify-passport` les refait et compare.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Règles', id: 'rules' },
      { p: 'Aucun argent pour commencer, rien à acheter. RXN n’offre ni subventions ni prix aux créateurs ; s’il y en avait, ils seraient d’abord écrits ici.' },
    ],
  },

  season: {
    title: 'Saison et parrainage',
    description: 'Les points RXN de la Saison 1 selon les frais payés, les classements, un parrainage qui verse {partnerShare} des frais RXN pendant {partnerMonths} mois, et des récompenses en test.',
    lead: 'Des points selon vos frais RXN, des classements sur données publiques et un lien de parrainage payé en USDC.',
    blocks: [
      {
        steps: [
          { title: 'Tradez sur RXN', text: 'Les points suivent les frais RXN que vous payez, pas le volume brut.' },
          { title: 'Suivez votre semaine', text: 'Les points sont calculés chaque jour ; la semaine est arrêtée le lundi.' },
          { title: 'Partagez votre lien', text: 'Vous recevez {partnerShare} des frais RXN payés par vos filleuls.' },
        ],
      },
      {
        flow: [
          { title: 'Votre lien', text: '`rxn.gg/r/<your word>`, signé une fois par votre wallet.' },
          { title: 'Un trader arrive', text: 'Il le confirme par une signature. Ses frais ne changent pas.' },
          { title: 'Vous êtes payé', text: '{partnerShare} de ses frais RXN pendant {partnerMonths} mois, chaque lundi en USDC.' },
        ],
        caption: 'Le parrainage paie de vrais USDC. Les points n’ont aucune valeur monétaire.',
      },
      { h2: 'Points', id: 'points' },
      { p: 'La Saison 1 dure {seasonWeeks} semaines, du {seasonStart} au {seasonEnd}. Vos points : [rxn.gg/points](/points).', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: 'La Saison 1 n’a pas encore ouvert : bientôt. Elle durera {seasonWeeks} semaines à partir de son ouverture.', tone: 'off', when: '!season' },
      { note: 'Les points n’ont aucune valeur monétaire. Les règles peuvent changer. RXN ne promet ni token ni airdrop.', tone: 'info' },
      {
        more: 'Comment les points sont calculés',
        body: [
          { p: 'Une semaine va du lundi au dimanche UTC. Vous gagnez **1 point pour chaque $0,001 de frais RXN payés** — les points suivent donc les frais, pas le volume brut : un trade de $10 000 à {feeStd} paie $2 et rapporte 2 000 points.' },
          {
            ul: [
              '**×1,25** pour une ouverture avec Guard activé, et ×1,25 pour la clôture sur RXN d’une position ouverte sur RXN au moins 5 minutes plus tôt (jamais les deux sur la même part).',
              'Vos propres exécutions post-only, qui ne paient rien à RXN, comptent pour 0,002% de leur taille, jusqu’à 500 points par jour.',
              'Les trades contre soi-même, les cercles de wallets liés, le ping-pong et les trades sur des marchés très peu liquides ne rapportent rien ; une détection tardive reprend les points, si bien qu’un total peut baisser.',
            ],
          },
          { p: 'Les points sont calculés à partir du fichier quotidien d’Hyperliquid des exécutions de RXN, chaque jour à 4 h 25 UTC ; la semaine est arrêtée le lundi. RXN ne promet aucun échange de points.' },
          { h3: 'Règles des points 1.2', id: 'points-12' },
          { note: 'En préparation. La Saison 1 est comptée selon les règles 1.1 jusqu’à ce que cette page dise le contraire.', tone: 'off', when: '!points12' },
          { note: 'La Saison 1 est comptée selon les règles 1.2.', tone: 'info', when: 'points12' },
          { p: 'La prochaine version des règles des points : un plafond quotidien, des jours actifs et jusqu’à {points12LevelBonus} de plus selon votre niveau de missions.', when: 'cap12' },
          { p: 'La prochaine version des règles des points : des jours actifs et jusqu’à {points12LevelBonus} de plus selon votre niveau de missions, sans plafond quotidien.', when: '!cap12' },
          {
            ul: [
              '**Un plafond quotidien** — vos propres points d’une journée UTC s’arrêtent à {points12Cap} : {points12CapFee} de frais RXN, une journée de {points12CapVolume} à {feeStd}. Les points de parrainage restent hors du plafond.',
              '**Sous le plafond** — le bonus de votre niveau compte dedans, plus de jours comptent davantage qu’une seule grosse journée, et la première semaine en 1.2 retire ce que le plafond coupe sur les jours précédents, donc un total peut baisser.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**Un plafond quotidien pour les portefeuilles liés** — les portefeuilles qui ont tradé entre eux partagent un seul plafond : ensemble, leurs propres points d’une journée UTC s’arrêtent à {points12Cap} ({points12CapFee} de frais RXN, une journée de {points12CapVolume} à {feeStd}), et chacun garde sa part de la journée. Un portefeuille seul a le plafond pour lui. Les points de parrainage comptent dans le plafond du portefeuille qui a invité.',
              '**Sous le plafond** — le bonus de votre niveau compte dedans, plus de jours comptent davantage qu’une seule grosse journée, et la première semaine en 1.2 retire ce que le plafond coupe sur les jours précédents, donc un total peut baisser.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**Un plafond quotidien souple** — au-delà de {points12Cap} de vos propres points sur une journée UTC ({points12CapFee} de frais RXN, une journée de {points12CapVolume} à {feeStd}), seuls {points12SoftShare} du reste comptent. Les points de parrainage restent hors du plafond.',
              '**Sous le plafond** — le bonus de votre niveau compte dedans, plus de jours comptent davantage qu’une seule grosse journée, et la première semaine en 1.2 retire ce que le plafond coupe sur les jours précédents, donc un total peut baisser.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Jours actifs** — les journées UTC où vous tradez sur RXN sont comptées. Elles ne rapportent pas de points en elles-mêmes.',
              '**Votre niveau de missions** — à partir du niveau {points12LevelFrom}, vos propres points de la journée augmentent, jusqu’à {points12LevelBonus} de plus au niveau {points12LevelTop}. Un niveau compte à partir de la première journée UTC après l’avoir atteint. L’XP des missions ne grandit jamais avec le nombre de trades, le volume ni les frais.',
              '**La première semaine en 1.2** recompte selon elles la saison jusque-là.',
              '**Votre niveau compte aussi pour les jours précédents** — cette même semaine multiplie chaque jour précédent par le niveau que vous aviez à 00:00 UTC ce jour-là, d’après votre journal de missions, donc un total peut monter.',
            ],
          },
        ],
      },
      { h2: 'Classements', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard) classe les traders de RXN par volume et par PnL, d’après les données publiques d’Hyperliquid.' },
      {
        more: 'Périodes et votre propre ligne',
        body: [
          { note: 'Les classements ouvrent avec la Saison 1.', tone: 'off', when: '!season' },
          { p: 'Cette semaine, les quatre dernières semaines et la saison, avec votre propre ligne en haut et une recherche par adresse. Des résultats passés, pas une promesse.' },
        ],
      },
      { h2: 'Score du trader', id: 'score' },
      { p: 'N’importe quelle adresse Hyperliquid, sans wallet : ses stops dès l’ouverture, son drawdown le plus profond et ses liquidations, sur rxn.gg/score.' },
      {
        more: 'Ce qui compte, et ce qui ne compte pas',
        body: [
          {
            ul: [
              '**Quatre chiffres, aucune note** — la part des trades clôturés dont le stop était en place dès l’ouverture, le drawdown le plus profond, les liquidations, et les trades avec leur période. Ni étoiles ni note unique : chacun peut recalculer chaque chiffre à partir des exécutions, ordres et historique publics de Hyperliquid.',
              '**Un stop dès l’ouverture** est un ordre stop qui ne fait que réduire et couvre toute la position au plus tard une minute après la première exécution, jusqu’à la clôture. Un take-profit n’est pas un stop, et le Guard de RXN ne compte pas comme stop du trader. Hyperliquid conserve les 2 000 derniers ordres d’un compte : le stop d’un trade plus ancien est dit inconnu et reste hors de la part.',
              '**Pas assez d’exécutions** — avec moins de dix trades clôturés au stop connu, la page le dit au lieu d’une part.',
              '**Votre mois** montre les mêmes chiffres pour un mois civil en UTC.',
              '**Chaque trade clôturé a son reçu** — le résultat après frais et funding, une perte aussi grande qu’un gain, son stop et son point le plus bas contre l’entrée, chaque exécution avec sa preuve sur Hyperliquid. Sa carte va sur X sans votre code partenaire ; Telegram, les messages et votre site peuvent le porter.',
            ],
          },
        ],
      },
      { h2: 'Fil honnête', id: 'feed' },
      { p: 'Les trades clôturés des personnes qui ont signé avec leur wallet pour les montrer, sur rxn.gg/score/feed.' },
      {
        more: 'Qui y figure, et comment en sortir',
        body: [
          {
            ul: [
              '**Seulement par votre signature** — le fil n’affiche un wallet qu’après sa signature pour y figurer. Signer ne passe aucun trade, aucune transaction ni approbation, et ne coûte pas de gas.',
              '**Une perte aussi grande qu’un gain** — chaque trade clôturé des 30 derniers jours, avec son stop et son point le plus bas contre l’entrée, chacun menant à son reçu.',
              '**Retirez-vous quand vous voulez** — signez une fois de plus et le fil masque aussitôt tous vos trades.',
              '**Rien en échange** — pas de points, pas de récompenses, pas de code partenaire. Votre adresse est affichée raccourcie.',
            ],
          },
        ],
      },
      { h2: 'Parrainage', id: 'referrals' },
      { p: 'Choisissez un mot sur [rxn.gg/referrals](/referrals), signez-le avec votre wallet et partagez le lien.' },
      { note: 'Les liens de parrainage ne sont pas encore ouverts sur ce site.', tone: 'off', when: '!partners' },
      {
        more: 'Qui compte, quand vous êtes payé',
        body: [
          { scheme: 'share', labels: ['Vous · {partnerShare}', 'Le reste revient à RXN', 'Les frais RXN d’un ami par trade'], caption: 'Pendant {partnerMonths} mois votre ami paie ce que tout le monde paie ; votre part vient des frais de RXN.' },
          { p: 'Vous partagez `rxn.gg/r/<your word>`. Un trader qui arrive par ce lien le confirme avec une signature — du texte uniquement, sans transaction ni gas — et ses frais restent les mêmes.' },
          {
            ul: [
              'Vous recevez **{partnerShare} des frais RXN** payés par vos filleuls, pendant {partnerMonths} mois à partir du premier trade de chacun sur RXN.',
              'Versé chaque lundi en USDC, à partir de {partnerPayout} ; en dessous, le montant attend la semaine suivante.',
              'Le premier lien avec lequel un navigateur est arrivé compte, pendant {partnerWindow} jours ; votre propre lien ne compte pas pour vous.',
              'Seuls les nouveaux traders comptent : un wallet qui a tradé sur RXN avant de vous rejoindre n’apporte aucune part.',
              'Seuls comptent les frais du fichier quotidien des frais de RXN chez Hyperliquid : il s’arrête vers 12:10 UTC, donc les frais des trades plus tard dans la journée ne sont pas comptés.',
              'Les versements sont un transfert que le propriétaire signe depuis le wallet de RXN ; le site ne détient aucune clé et n’envoie pas d’argent.',
            ],
          },
          {
            ul: [
              'Avec les nouvelles règles du programme, votre part monte avec vos **traders actifs**, pas avec le volume : {partnerLadder} à {partnerLadderAt} traders actifs, comptés tous les {partnerRecount} jours.',
              'Un trader est actif dès qu’il a apporté {partnerActiveUsd} ou plus sur son compte depuis une plateforme d’échange ou un bridge — l’argent envoyé depuis un autre wallet ne compte jamais, les retraits sont déduits — et tradé sur RXN {partnerActiveDays} jours différents en {partnerActiveWindow} jours.',
              'Une récompense qui rend à un trader les frais RXN ne rend que la part de RXN — votre part de ces frais reste la vôtre —, et un paiement peut attendre une vérification si beaucoup de parrainages récents s’avèrent être les wallets d’une seule personne ou si les traders actifs bondissent d’un coup.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Espace partenaire', id: 'partner-desk' },
      { p: 'Vos traders, leur volume et votre part des frais, chaque jour sur [rxn.gg/referrals](/referrals).' },
      {
        more: 'Ce qu’il montre',
        body: [
          {
            ul: [
              '**D’abord trois chiffres** — les personnes liées à votre lien, leur volume sur 30 jours et votre part des frais RXN ; un bouton copie votre lien.',
              '**Étapes et jours** — lien ouvert, wallet connecté, fonds ajoutés, premier trade ; volume, frais RXN et vos {partnerShare} sur un jour, 7 et 30 jours, d’après le fichier quotidien de Hyperliquid sur les frais de RXN. Un jour pas encore arrivé s’affiche « mise à jour », jamais zéro.',
              '**Jamais plus que le relevé** — les semaines couvertes par un relevé hebdomadaire en montrent les chiffres ; les jours suivants sont une estimation d’après le fichier quotidien de Hyperliquid sur les frais de RXN, des seuls traders qu’un relevé a déjà vérifiés.',
              'Un nouveau trader attend son premier relevé ; les traders qui ont rejoint avant d’apprendre que le partenaire les voit ne sont additionnés que les jours où trois d’entre eux tradent.',
              'Les paiements suivent le relevé hebdomadaire après ses vérifications.',
              '**La page de votre communauté** — demandez `rxn.gg/c/<mot>` avec un nom et une langue ; une fois approuvée par RXN, la page affiche le tableau de votre club ; si RXN la renvoie, l’espace dit pourquoi. L’espace s’ouvre avec la signature de votre wallet et montre des sommes, pas des adresses ; les relevés hebdomadaires montrent l’adresse d’un trader abrégée, et seulement s’il l’a accepté en rejoignant.',
            ],
          },
        ],
      },
      { h2: 'Récompenses', id: 'rewards' },
      { p: 'Deux remboursements des frais RXN sont calculés à blanc sur de vrais trades. Rien n’est encore versé.' },
      { note: 'Récompenses calculées, non versées : rien n’est dû avant que RXN active les versements et l’annonce ici.', tone: 'off' },
      {
        more: 'Les deux récompenses',
        body: [
          { p: 'Le registre sur [rxn.gg/rewards](/rewards) liste chaque remboursement compté, semaine après semaine, avec les identifiants de trades Hyperliquid pour le vérifier.', when: 'rewards' },
          { note: 'Le registre public des récompenses n’est pas encore ouvert sur ce site.', tone: 'off', when: '!rewards' },
          { p: 'Tant que le registre n’est pas ouvert, [rxn.gg/rewards](/rewards) mène à la [page des récompenses](/docs/season#rewards-hub).', when: 'rewardsHub' },
          {
            ul: [
              '**Stop — nos frais vous reviennent** : un trade perdant dont le stop est resté en place de l’ouverture à la clôture, sur toute la position, pas plus loin qu’à mi-chemin de la liquidation, récupère les frais RXN payés dessus.',
              '**Liquidation — sans nos frais** : un trade liquidé récupère les frais RXN payés dessus.',
              'Les mêmes frais ne sont jamais versés deux fois : si un partenaire ou le créateur d’un agent touche déjà une part de ces frais, le remboursement en est le reste — et une semaine ne compte rien tant que ces parts ne sont pas connues.',
              'Compté semaine par semaine, de lundi à lundi en UTC, et jamais au-delà des revenus de builder de RXN cette semaine-là ; un petit total attend la semaine suivante.',
            ],
          },
        ],
      },
      { h2: 'Page des récompenses', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub) : toutes les récompenses ouvertes ici, sur une page.', when: 'rewardsHub' },
      { note: 'La page des récompenses n’est pas encore activée sur ce site.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'Ce que montre la page',
        body: [
          {
            ul: [
              '**Ce qui marche aujourd’hui, en haut** — une carte pour chacun de **Missions**, **Daily Call**, **Score du trader**, **Ligues** et **Parrainage** qui est ouvert sur ce site, avec une ligne et un bouton. Le bouton de la première carte est le bouton principal de la page.',
              '**Programme partenaires** — sous la première rangée. Lui et le parrainage sont ouverts tant que les liens de parrainage sont ouverts sur ce site ; d’ici là, aucun des deux n’est sur la page.',
              '**Points de saison et Classement** — des cartes sous la première rangée dès l’ouverture de la saison ; d’ici là, ils ne sont pas sur la page et leurs adresses mènent ici.',
              '**Seulement ce que ce site propose** — si Missions, Daily Call, le score du trader ou les Ligues ne sont pas activés ici, leur carte n’apparaît pas : la page ne mène jamais vers une page absente.',
              'Chaque carte ne dit que ce que dit la page vers laquelle elle mène, de la même source.',
            ],
          },
        ],
      },
      { h2: 'Compétitions de communauté', id: 'competitions' },
      { p: 'Le classement propre à une communauté sur `rxn.gg/c/<code>` : les traders qui l’ont rejointe, sur ses dates, d’après les données publiques de Hyperliquid.' },
      { note: 'Pas encore ouvertes.', tone: 'off', when: '!competitions' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Pour les communautés** — un groupe Telegram, un Discord ou l’auteur d’une chaîne contacte RXN ; RXN fixe le nom, les dates, la règle de classement et le lien de parrainage. Pas encore en libre-service.',
              '**Rejoindre en signant** — des mots seulement, sans transaction ni gas. Avec le lien de parrainage de la communauté, la même signature vous amène sur RXN par ce lien ; vos frais restent les mêmes. Vous pouvez partir à tout moment.',
              '**Les règles** — classement par rendement (PnL après frais rapporté au montant le plus élevé du compte), par PnL après frais ou par volume sur RXN, avec le plancher de volume et le plafond de drawdown fixés par la compétition. Vous comptez à partir du moment où vous la rejoignez ; une fois commencée, la quitter est définitif.',
              '**D’après les données publiques** — le volume sur RXN vient du fichier quotidien de Hyperliquid des exécutions de RXN ; le PnL après frais et le drawdown viennent de votre compte, lus par le serveur de RXN et mis à jour toutes les quelques minutes.',
            ],
          },
          { p: 'Votre adresse s’affiche abrégée. Les performances passées ne préjugent pas des performances futures : RXN ne détient aucun prix et n’en promet aucun.' },
        ],
      },
      { h2: 'Coupe RXN', id: 'rxn-cup' },
      { note: 'Pas encore ouverte.', tone: 'off', when: '!cupPool' },
      {
        more: 'Détails',
        body: [
          { p: 'Une saison de 28 jours sur `rxn.gg/cup` : le volume passé par RXN ouvre une cagnotte payée uniquement avec les frais que RXN a gagnés dessus.' },
          {
            ul: [
              '**Ce qui compte** — rejoignez d’une signature (sans transaction ni gas). Dès lors — ou dès le premier jour de la saison si vous rejoignez avant —, chaque transaction sur perpétuels de ce portefeuille qui a payé les frais de RXN compte dès que RXN prouve qu’elle est la sienne. Ces transactions alimentent la cagnotte au lieu du cashback.',
              '**La cagnotte** — une part des frais de RXN sur ce volume, fixée par RXN, après la part d’un partenaire : jamais plus que ce que RXN a gagné, et chaque jour pas plus que ne le permet le revenu déclaré de RXN. Elle grandit par paliers entiers, et la page indique le volume qu’il faut pour le suivant.',
              '**Classement** — les portefeuilles avec assez de volume sur au moins deux jours sont classés par volume. L’essentiel de la cagnotte va au classement, une part à tous les classés selon la racine carrée de leur volume, une part au tableau de qualité ; les parts figurent sur la page de la coupe.',
              '**Qualité** — le résultat de toutes vos transactions sur perpétuels de la saison, où qu’elles soient passées (PnL réalisé moins tous les frais), rapporté à leur plus forte baisse : une perte clôturée ailleurs compte aussi. Une voie vers les prix pour les traders prudents avec moins de volume ; elle remplace les ligues hebdomadaires.',
              '**Communautés** — un canal ou une communauté de trading a sa propre coupe sur `rxn.gg/cup/<code>` pour les traders qui la rejoignent, avec sa propre cagnotte. Un portefeuille joue dans une seule coupe par saison.',
              '**Quand c’est compté** — une transaction compte dès que RXN lit la transaction qui a passé son ordre : en général en une demi-heure, davantage aux heures de pointe. Une transaction que RXN ne peut pas prouver ou ne lit pas à temps (Hyperliquid ne garde que les 10 000 dernières d’un compte, et le décompte s’arrête une semaine après la fin de la saison ou la fermeture de la coupe) ne donne ni cagnotte ni cashback.',
            ],
          },
          { p: 'Les prix sont versés à la main en USDC au portefeuille qui a tradé, après la fin de la saison et la vérification du tableau ; les portefeuilles qui tradent entre eux sont vérifiés à la main, et ceux des régions restreintes ne peuvent pas rejoindre. RXN peut modifier la coupe ou la fermer plus tôt ; les transactions sur perpétuels après la fermeture donnent de nouveau du cashback. Ce n’est pas une promesse de gain.' },
        ],
      },
      { h2: 'Coupe des communautés', id: 'cup' },
      { note: 'Pas encore ouverte.', tone: 'off', when: '!cup' },
      {
        more: 'Détails',
        body: [
          { p: 'Des communautés de trading en équipes dans un même classement sur `rxn.gg/cup` : l’équipe qui trade le mieux l’emporte, pas celle qui a le plus gros wallet.' },
          {
            ul: [
              '**Les équipes** — chaque équipe est une compétition de communauté sur `rxn.gg/c/<code>` avec le lien de parrainage de son capitaine. Une signature vous fait rejoindre l’équipe et vous rattache au capitaine ; un wallet, une équipe.',
              '**Qui compte** — un wallet compte dès qu’il a le capital, le volume via RXN, des clôtures sur plusieurs jours, un levier et un drawdown sous leurs plafonds, au moins la moitié de son volume via RXN et peu de volume signalé par les règles contre le farming. Tous les chiffres sont sur `rxn.gg/cup/rules`.',
              '**Le score de l’équipe** — la somme des PnL après frais rapportée à la somme des capitaux des wallets qui comptent, chaque wallet pesant au plus un capital fixé : un gros wallet ne peut pas porter une équipe à lui seul.',
              '**La série quotidienne** — chaque jour, les meilleurs rendements du jour prennent des points : des jours réguliers valent mieux qu’un seul coup de chance.',
              '**Avant le départ** — les équipes se forment : rejoignez-en une sur `rxn.gg/cup` ou sur sa propre page, avec un compte à rebours jusqu’au premier jour ; le classement et tout prix commencent avec la coupe. S’il y a trop peu de monde, la coupe attend de nouvelles dates, et chaque équipe garde ses membres.',
              '**Choisir son équipe** — avant le départ, l’organisateur peut, sur demande, libérer un wallet qui a rejoint la mauvaise équipe ; dès le départ, le choix de l’équipe est définitif.',
              '**Fair-play** — les participants qui tradent assez les uns contre les autres sont liés, et l’organisateur examine chaque lien à la main : un lien seul ne retire rien à personne, et leurs prix attendent l’examen. Les disqualifications sont publiées avec leur motif.',
              '**Une seule personne** — deux participants d’une même équipe reconnus comme une seule personne comptent pour l’équipe seulement, sans place, points ni prix à eux. Un lien, une fois établi, reste pour toute la coupe, et cette décision aussi.',
              '**Quitter l’équipe** — après le début, quitter l’équipe ne lève ni un lien ni la décision à son sujet : si l’un de deux wallets reconnus comme une seule personne part, l’autre ne prend toujours rien à lui, et la paire ne compte plus du tout.',
            ],
          },
          { p: 'Un prix n’existe qu’une fois fixé par l’organisateur : il est alors versé en USDC sur Hyperliquid au wallet gagnant, qui le réclame en signant. D’ici là, la coupe n’en annonce aucun. Des résultats passés, pas une promesse.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: 'Une question par jour sur `rxn.gg/daily` : le BTC plus haut ou plus bas à 00:00 UTC que maintenant ? Aucun trade.' },
      { note: 'Pas encore ouvert.', tone: 'off', when: '!daily' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**La fenêtre** — les réponses ouvrent à 00:00 UTC et ferment à 23:00 UTC. Votre réponse est comparée au prix du BTC sur Hyperliquid au moment où vous répondez : répondre tard ne donne aucun avantage.',
              '**Le verdict** — à 00:00 UTC, d’après la clôture de la bougie d’une minute du BTC sur Hyperliquid, le prix qu’affiche le terminal. Un prix exactement identique ne donne ni raison ni tort.',
              '**La série** — les jours où vous avez répondu, juste ou faux. Un gel couvre un jour manqué : vous en recevez un tous les 7 jours d’affilée, jusqu’à 2. Deux amis peuvent tenir une série ensemble sur invitation.',
              '**Qui joue** — en invité, la série vit sur votre appareil ; signez une fois un court message avec un wallet pour la garder partout (aucune transaction, pas de gas).',
            ],
          },
          { p: 'Aussi dans le bot Telegram de RXN avec `/daily`.', when: 'dailyBot' },
          { p: 'Les réponses d’hier et les plus longues séries sont publiques : wallets abrégés, invités exclus. Ni prix, ni argent.' },
        ],
      },
      { h2: 'Ligue des pronostiqueurs', id: 'forecast-league' },
      { p: 'Donnez des probabilités sur des marchés en direct : `rxn.gg/daily/league`.' },
      { note: 'Pas encore ouverte.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'Comment ça marche',
        body: [
          { note: 'Les pronostics sont ouverts. Les classements se remplissent à mesure que les marchés sont réglés : vous y entrez avec 10 marchés réglés sur 3 semaines.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**Une probabilité, une fois** — un pourcentage entier de 1 % à 99 % pour le premier côté d’un marché HIP-4 en direct, une par marché, jamais modifiée. La probabilité du marché lui-même est notée à côté de la vôtre à ce moment. Les pronostics ferment une heure avant l’échéance du marché. Vous jouez avec le portefeuille signé sur Daily Call.',
              '**Seulement ce que la plateforme a réglé** — un marché compte une fois que Hyperliquid le règle d’un côté, d’après le règlement de la plateforme elle-même, jamais d’après un prix qui semble décidé. D’ici là, il attend. Réglé à une fraction, ou non réglé 2 jours après l’échéance, il est annulé et ne compte pas.',
              '**Le score de Brier** — le carré de l’écart entre votre probabilité et le résultat, en moyenne : 0 est parfait, 0,25 revient à pile ou face. Il figure à côté de votre place.',
              '**La ligue gratuite** — classée selon l’écart avec le marché : son Brier moins le vôtre sur les mêmes marchés aux mêmes moments, en moyenne. Copier le marché donne 0. Un marché presque décidé ne laisse presque rien à gagner : choisir les faciles ne vous fait pas monter.',
              '**Qui figure au tableau** — à partir de 10 marchés réglés sur au moins 3 semaines, comptés sur les 13 dernières semaines.',
              '**La ligue réelle** — vos vrais achats HIP-4, lus par votre adresse, classés par l’avantage moyen par marché : ce que le côté a payé moins le prix payé, par part ; 0 sans talent, quel que soit le prix. Ne comptent que les achats entre 5 % et 95 %, au moins une heure avant l’échéance, dès 5 $ par marché. Un statut, jamais d’argent.',
              '**La foule face au marché** — sur chaque marché réglé avec au moins 10 pronostics, la probabilité moyenne des gens de RXN à côté de celle du marché aux mêmes moments, et le résultat ; chaque carte dit combien ont pronostiqué. Qui a été le plus souvent plus proche est dit à partir de 5 tels marchés.',
              '**Daily Call** — compté à part, en justesse : une réponse « plus haut ou plus bas » ne donne pas de probabilité.',
            ],
          },
          { p: 'Fermé là où les dérivés de RXN ne sont pas proposés. Les wallets sont affichés en abrégé. Ni prix, ni argent.', when: '!forecastPrize' },
          { p: 'Fermé là où les dérivés de RXN ne sont pas proposés. Les wallets sont affichés en abrégé. Le prix du jour est indiqué sur la page de la ligue, avec un lien vers ses conditions ; les classements eux-mêmes donnent un statut, jamais de l’argent.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Missions et XP', id: 'missions' },
      { p: 'Les missions sur `rxn.gg/rewards/missions` : de l’XP pour les leçons, Daily Call et les trades protégés dès l’ouverture, et des niveaux. Jamais pour le nombre de trades ni le volume.' },
      { note: 'Les missions ne sont pas encore ouvertes sur ce site.', tone: 'off', when: '!missions' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Vérifier** — appuyer dessus ne crédite rien à lui seul. RXN vérifie d’abord le fait : une mission de trade lit les exécutions et les ordres publics de votre wallet sur Hyperliquid, seulement quand vous appuyez ; une leçon vérifie vos trois réponses.',
              '**Missions** — un premier trade dont votre propre stop était posé dès l’ouverture, un premier trade avec Guard, une semaine sans liquidation, des leçons, Daily Call, Telegram et inviter un ami qui dépose $100 ou plus et trade sur 2 jours. Les missions Demo sont affichées, pas vérifiées : Demo garde son compte sur votre appareil.',
              '**Niveaux** — l’XP s’additionne en niveaux. Ce qu’un niveau débloquerait (un bot de plus, des heures de pilote automatique sur le serveur, des crédits d’IA) est affiché comme à venir, pas activé.',
              '**Le journal** — votre XP est un journal auquel on ne fait qu’ajouter ; chaque entrée porte le hash de la précédente. Chaque mission compte une fois par période.',
            ],
          },
          { p: 'Signez une fois un court message avec votre wallet (aucune transaction, pas de gas). L’XP n’est pas de l’argent : un wallet dont le premier trade date de moins de 14 jours reçoit de l’XP, jamais rien en argent, et rien en argent n’est donné pour l’instant.' },
        ],
      },
      { h2: 'Ligues et RXN Challenge', id: 'leagues' },
      { p: 'Ligues hebdomadaires sur `rxn.gg/rewards/league` : groupes de 30, classés par le rendement de la semaine divisé par son plus fort repli. Jamais par le volume ni le nombre de trades.', when: '!cupPool' },
      { p: 'Intégrées à la Coupe RXN.', when: 'cupPool' },
      { note: 'Les ligues ne sont pas encore ouvertes sur ce site.', tone: 'off', when: '!leagues' },
      {
        more: 'Comment ça marche',
        body: [
          { p: 'Les ligues hebdomadaires sont intégrées à la Coupe RXN : son tableau de qualité classe par rendement rapporté à la baisse.', when: 'cupPool' },
          {
            ul: [
              '**Deux ligues, un score** — le volume et le nombre de trades ne comptent jamais. La ligue d’entraînement se joue sur votre compte Démo, sans portefeuille : ce navigateur indique à RXN les ordres que vous y placez, annulez et clôturez, et RXN les exécute lui-même aux prix de Hyperliquid. La ligue réelle lit votre vrai compte Hyperliquid à partir des données publiques ; on la rejoint d’une signature.',
              '**Prix** — RXN exécute lui-même chaque ordre d’entraînement, jamais au prix affiché par ce navigateur : un ordre au marché au prix moyen de Hyperliquid après son arrivée chez RXN, un peu moins bon du fait du glissement. Seuls les perps propres à Hyperliquid comptent. Un compte tombé à la marge dont ses positions ont besoin est liquidé minute par minute, au prix qui l’a atteint.',
              '**Positions ouvertes, funding et réinitialisation** — les positions ouvertes comptent aux prix horaires de Hyperliquid, et RXN calcule lui-même leur funding, au taux de Hyperliquid de chaque heure. Réinitialiser la Démo ne réinitialise pas la ligue : ce qui était ouvert se clôture au pire prix de cette heure.',
              '**Ordres** — un ordre limite, stop, take profit ou stop loss reste chez RXN et s’exécute là où les prix de Hyperliquid l’ont atteint pour la première fois après que vous l’avez placé, même page fermée. La Démo peut l’exécuter à un autre moment que RXN : la ligue compte les exécutions de RXN.',
              '**Annulations et clôtures** — une annulation ou une clôture compte dès son arrivée chez RXN. Dans cette même minute, un stop loss atteint par les prix s’exécute encore ; un take profit, non.',
              '**Un ordre limite, comme en Démo** — il ne s’exécute qu’une fois son prix franchi : le toucher ne suffit pas. Un stop, take profit ou stop loss s’exécute dès que le dernier prix échangé le touche : dans la ligue, la Démo les déclenche sur ce prix et non sur le prix de marque, pour que la Démo et RXN voient la même chose.',
              '**La minute où vous le placez** — une bougie ne dit pas quand, dans sa minute, un prix est venu : un ordre s’exécute à partir de la première minute entière après son arrivée chez RXN ; un ordre limite déjà au-delà du prix, aussitôt.',
              '**La semaine** — de lundi à lundi, UTC, ou à partir du moment où vous entrez s’il tombe dedans ; partir et revenir la même semaine la poursuit depuis votre première entrée. Elle compte avec des trades sur au moins 3 jours ; avec moins, vous gardez votre palier. Un repli de plus de 25 % dans la semaine est hors jeu.',
              '**Paliers** — Bronze, Argent, Or, Diamant, Hyper. Chaque semaine, un sixième des classés d’un groupe bouge, au moins un et au plus 5 : les meilleurs en gain montent, les pires en perte ou hors jeu par repli descendent. Une semaine sans trade garde son palier. Vous pouvez partir à tout moment.',
              '**Le RXN Challenge** — gratuit, en Démo, jamais d’entrée payante : +8 % sur le compte Démo de 10 000 $ avec tous les trades clos, aucun jour sous −5 % en comptant les trades ouverts, des trades sur au moins 5 jours, aucun trade au-delà de 40 % du profit.',
              '**Réussi** — il ouvre la ligue réelle à un seul portefeuille nouveau sur Hyperliquid. Les comptes utilisés depuis 14 jours ou plus peuvent entrer sans lui.',
              '**Une personne, un compte** — les comptes Démo qui tradent l’un contre l’autre (l’un long, l’autre short, au même moment et de même taille) sont hors jeu cette semaine-là, et un Challenge réussi ainsi prend fin.',
            ],
          },
          { p: 'La ligue réelle ne fait signer que des mots : ni transaction, ni autorisation, ni gas, ni frais d’entrée. Les prix ne font pas partie de ces règles : un jour qui en a un, la page de la ligue le nomme avec ses propres mots.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Frais',
    description: 'Tous les frais de RXN dans un tableau : les frais de builder de {feeStd}, ceux d’Hyperliquid, prédictions, bridge et swap, dépôts et retraits — avec des exemples en dollars.',
    lead: 'Ce que vous payez sur RXN, qui le reçoit et quand RXN ne prend rien, en dollars, avant de signer.',
    blocks: [
      {
        steps: [
          { title: 'Voyez les frais avant d’envoyer', text: 'Le ticket et chaque cotation affichent les frais en dollars.' },
          { title: 'Payez moins en maker', text: 'Vos propres ordres post-only ne paient rien à RXN.' },
          { title: 'Vérifiez sur la blockchain', text: 'Tous les frais RXN sur Hyperliquid vont à une seule adresse publique.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', '{exSize} au marché : {exTakerTotal} au total'], caption: 'L’essentiel du coût d’un trade, ce sont les frais d’Hyperliquid. Ceux de RXN : {feeStd}.' },
      { h2: 'Les frais RXN sur les trades', id: 'rxn' },
      { p: '{feeStd} sur un ordre susceptible de prendre, {feeGrowth} en mode croissance, {feeAlgo} sur l’exécution d’un algorithme.' },
      {
        more: 'Chaque ordre et ses frais RXN',
        body: [
          {
            table: {
              head: ['Ordre', 'Frais RXN', 'Sur {exSize}'],
              rows: [
                ['Au marché, limite (GTC, IOC), stop, TP/SL, clôture', '{feeStd}', '{exStd}'],
                ['Les mêmes sur un marché HIP-3 en mode croissance', '{feeGrowth}', '{exGrowth}'],
                ['Post-only placé par Chase ou Scale', '{feeAlgo} (jamais au-delà du taux du marché) ; ce que Chase prend au marché à la fin paie {feeStd}', '{exAlgo}'],
                ['Post-only que vous placez vous-même', '0', '$0'],
                ['TWAP, trailing stop', '0', '$0'],
                ['Exécution de Guard', 'Comme une clôture : {feeStd}, ou {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'Les frais de builder sont fixés sur l’ordre, donc chacune de ses exécutions paie, maker ou taker : un ordre limite GTC qui attend dans le carnet et s’exécute en maker paie quand même {feeStd}. Seul un ordre post-only que vous placez vous-même est certain de ne rien payer à RXN — il porte tout de même la marque de RXN avec des frais de 0, si bien que le volume apparaît sur les tableaux de bord publics.' },
        ],
      },
      { h2: 'Les frais d’Hyperliquid', id: 'hyperliquid' },
      { p: 'Hyperliquid ajoute les siens : {hlTaker} pour prendre, {hlMaker} pour attendre dans le carnet, moins avec plus de volume.' },
      {
        more: 'Paliers, HIP-3 et mode croissance',
        body: [{ p: 'Ce sont les taux d’Hyperliquid à son premier palier de volume — moins à mesure que votre propre volume sur 14 jours augmente. Sur un marché HIP-3, la plateforme ajoute sa propre part à celle d’Hyperliquid ; en **mode croissance**, Hyperliquid réduit ses frais sur ce marché d’environ 90%. Le ticket affiche toujours les frais du marché sur lequel vous êtes. Le funding est payé entre traders, pas à RXN.' }],
      },
      { h2: 'Remise de parrainage Hyperliquid', id: 'hl-referral' },
      { p: 'Rejoignez en une étape le parrainage d’Hyperliquid : selon ses conditions, {hlDiscount} de moins sur ses frais sur vos premiers {hlDiscountUpTo}. Ceux de RXN restent.' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Une fois, avant votre premier trade** — trading activé, sans code ni volume sur votre compte, le ticket propose une étape : l’action propre d’Hyperliquid `setReferrer` avec le code de RXN. Elle ne déplace aucun fonds et ne peut pas être modifiée ensuite ; ce navigateur retient « Pas maintenant ».',
              '**Votre clé RXN la signe ; votre portefeuille ne s’ouvre pas** — la plupart des portefeuilles ne peuvent pas signer ce type d’action Hyperliquid, et Hyperliquid l’accepte de la clé que vous avez approuvée pour votre compte. RXN ne laisse la clé la signer qu’avec le code de RXN et seulement quand vous appuyez sur le bouton : elle ne peut jamais attribuer un autre code.',
              '**À qui est la remise** — c’est le programme d’Hyperliquid, et les ordres qu’il couvre relèvent de ses règles : selon ses conditions, la remise est prise sur la part d’Hyperliquid dans les frais, et Hyperliquid reverse {hlReferrerShare} de ce qu’il garde au propriétaire du code. Les frais de builder de RXN sur chaque ordre ne changent pas.',
            ],
          },
        ],
      },
      { h2: 'Cashback', id: 'cashback' },
      { p: 'Chaque trade passé via RXN vous reverse {cashbackShare} des propres frais d’Hyperliquid en USDC. Réclamez-les dès {cashbackMin} sur la [page cashback](/rewards/cashback).' },
      {
        more: 'Comment il est compté et versé',
        body: [
          {
            ul: [
              '**Quels trades** — chaque exécution d’un ordre passé via RXN : le terminal, la Vue Scalping, les bots. Une exécution compte quand elle figure dans le fichier de builder de RXN sur Hyperliquid, ou quand RXN est le seul builder approuvé par votre compte.',
              '**Combien** — {cashbackShare} de la part d’Hyperliquid dans les frais de cette exécution (la totalité des frais moins les frais de builder de RXN). Les frais de RXN ne changent pas, et le cashback en provient. Des frais payés dans un token qui n’est pas une monnaie en dollars, comme pour un achat spot, n’en donnent pas. Jamais plus de {cashbackCap} des frais propres de RXN sur cette exécution.',
              '**Quand** — un trade est compté sous deux jours, une fois que Hyperliquid publie le fichier de builder de ce jour.',
              '**Réclamer** — dès {cashbackMin}, une réclamation à la fois. Le versement se fait en USDC sur le même wallet sur Hyperliquid, et la page montre chaque réclamation et son transfert. Une réclamation ne demande aucune signature : elle n’est versée qu’au wallet qui l’a gagnée.',
            ],
          },
        ],
      },
      { h2: 'Priorité de l’ordre', id: 'priority' },
      { p: 'Sur la vue Scalp, un interrupteur qui fait passer vos ordres au marché devant les autres sur Hyperliquid, contre des frais visibles avant l’envoi.' },
      {
        more: 'Ce que ça coûte et ce que ça apporte',
        body: [
          { p: 'Hyperliquid fait passer un ordre immédiat devant les autres contre des frais de priorité : environ {priorityMs} ms plus tôt par point de base, jusqu’à {priorityMax} — c’est sa propre mesure, pas une promesse. Choisissez {prioritySteps} pb ; l’interrupteur démarre éteint, et l’est de nouveau après un rechargement.' },
          { p: 'À côté de l’interrupteur figurent les frais complets de l’ordre de votre ticket, en dollars et en HYPE, et le temps gagné. Les frais sont cette part de ce qui est exécuté, payés en HYPE sur votre solde de staking non délégué, puis brûlés. RXN n’y gagne rien, et les frais RXN ne changent pas.' },
          { p: 'Avant qu’un ordre parte, la ligne dit si sa priorité est prise. Si vos HYPE non délégués ne couvrent pas les frais en laissant {priorityStake} HYPE, la ligne le dit avant, et cet ordre part sans priorité.' },
          { p: 'Hyperliquid n’accorde la priorité qu’à un compte standard ayant au moins {priorityStake} HYPE de solde de staking « délégable ». Tant que RXN n’a pas vu quels HYPE cela compte, il demande {priorityStake} HYPE délégués à des validateurs et {priorityStake} de plus non délégués : avec un compte unifié ou la marge de portefeuille, ou avec moins, l’interrupteur est éteint et dit pourquoi.' },
          {
            ul: [
              'Si Hyperliquid refuse quand même la priorité, le même ordre repart aussitôt sans elle, la ligne vous le dit et l’interrupteur reste éteint jusqu’à la prochaine lecture de vos HYPE.',
              'Tant qu’une autre de vos actions, comme un changement de levier, est en route vers Hyperliquid, même envoyée par l’un de vos bots depuis cet onglet, un ordre part sans priorité plutôt que de payer pour rien.',
              'Un ordre passé depuis le carnet ou le graphique peut avoir une autre taille que celui du ticket ; les frais de l’ordre parti s’affichent à côté de la ligne.',
              'RXN vérifie encore une fois au moment même où l’ordre signé part : si une telle action est partie entre-temps, le même ordre est signé à nouveau sans priorité, et aucuns frais ne sont comptés.',
              'Les frais sont comptés sur la même lecture de votre compte que celle qui fixe la taille de l’ordre, avec le levier de votre position dans cette lecture.',
            ],
          },
          { p: 'Hyperliquid retire aussi la priorité tant qu’une autre sorte d’action de votre compte est en route, d’où qu’elle vienne : RXN lit donc tout votre compte sur Hyperliquid, pas seulement cet onglet.' },
          {
            ul: [
              'Tant qu’un TWAP y tourne, pendant une minute après un transfert ou une autre action hors trading, tant qu’un autre onglet, un bot ou une app y agit, ou avant qu’il soit lu, les ordres partent sans priorité et la ligne dit pourquoi.',
              'Avant que vous confirmiez un ordre depuis le graphique, sa revue indique si cet ordre porte la priorité et, si oui, ses propres frais (une limite posée depuis le graphique reste dans le carnet et part sans elle) ; l’ordre ne part jamais avec plus de priorité que sa revue n’en montrait.',
              'Les frais sont notés une fois que Hyperliquid a accepté l’ordre et qu’une partie s’est exécutée, sur la partie exécutée. Hyperliquid n’en indique pas le montant : c’est un calcul de RXN, à votre taux et au prix du HYPE au départ de l’ordre.',
              'Pour un ordre refusé, renvoyé sans priorité ou qui ne s’est pas exécuté, aucuns frais ne sont notés.',
              'Si l’horloge de Hyperliquid n’a pas été vue récemment, l’heure d’un transfert ne peut pas être jugée avec la seule horloge de votre appareil : les ordres partent donc sans priorité jusqu’à ce qu’elle soit vue, et la ligne le dit.',
              'Si Hyperliquid ne répond pas et que RXN n’apprend une exécution qu’en la demandant, la partie exécutée est comptée au prix auquel l’ordre est parti.',
            ],
          },
          { p: 'La priorité s’applique aux ordres au marché et IOC que vous passez depuis la vue Scalp sans TP/SL. Les clôtures, les sorties, Guard et les algorithmes partent comme avant. Pas en Démo.' },
        ],
      },
      { h2: 'Exemples', id: 'examples' },
      { p: 'Un ordre au marché de {exSize} : {exTakerTotal}. Ouverture et clôture, toutes deux au marché : {exRoundTrip}.' },
      {
        more: 'Six trades en dollars',
        body: [
          {
            table: {
              head: ['Trade', 'RXN', 'Hyperliquid', 'Total'],
              rows: [
                ['Ordre au marché, {exSize} de BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Ouverture et clôture, toutes deux au marché', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Limite post-only, {exSize}, exécuté', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Exécution de Chase, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 en mode croissance, {exSize}', '{exGrowth}', 'Ceux du marché', 'Affiché dans le ticket'],
                ['TWAP, {exSize}', '$0', 'Taker par tranche', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'Les taux d’Hyperliquid indiqués ici sont ceux de son premier palier ; les vôtres peuvent être plus bas.' },
        ],
      },
      { h2: 'Tout le reste', id: 'other' },
      { p: 'RXN ne prend rien sur les dépôts. Bridges, swaps et achats AGG incluent ses frais dans la cotation que vous signez.' },
      {
        more: 'Dépôts, retraits, bridge, prédictions',
        body: [
          {
            table: {
              head: ['Quoi', 'RXN', 'Autres'],
              rows: [
                ['Dépôt — tous réseaux (Relay)', '0', 'Frais de Relay et du réseau, affichés avant votre signature ; activation Hyperliquid de $1 sur un nouveau compte'],
                ['Dépôt — Arbitrum · officiel', '0', 'Gas d’Arbitrum en ETH'],
                ['Retrait — tous réseaux (Relay)', '{bridgeBridge} USDC → USDC (sur un compte unifié, cela peut être {bridgeSwap}) ; {bridgeSwap} pour les autres tokens', 'Frais de Relay et du réseau'],
                ['Retrait — Arbitrum · officiel', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge — bridge du même token', '{bridgeBridge} (sur {exBridgeSize} : {exBridgeBridge})', 'Frais de Relay, frais de réseau'],
                ['/bridge — swap', '{bridgeSwap} (sur {exBridgeSize} : {exBridgeSwap})', 'Frais de Relay, frais de réseau, impact de prix'],
                ['/bridge — dépôt sur Hyperliquid', '0', 'Frais de Relay, frais de réseau'],
                ['Prédictions — HIP-4', '{hip4BuyFee} à l’achat et {hip4SaleFee} sur une vente susceptible de prendre ; 0 en post-only', 'Frais spot d’Hyperliquid sur une vente et un règlement gagnant'],
                ['Spot — vente · achat', '{feeStd} sur une vente qui peut prendre de la liquidité, 0 en Post-only · rien à l’achat', 'Commission spot d’Hyperliquid, sur ce que vous recevez'],
                ['Prédictions — achat · vente AGG', '{aggFee} · 0', 'Frais de la plateforme, gas'],
                ['Mode démo', 'Argent fictif uniquement', '—'],
              ],
            },
          },
          { p: 'Les frais RXN sur un bridge ou un swap font partie de la cotation de Relay : dans le token que vous envoyez, affichés comme « Frais RXN » avant votre signature.' },
        ],
      },
      { h2: 'Quand RXN ne prend rien', id: 'none' },
      { p: 'Vos propres post-only, le TWAP, les trailing stops, chaque dépôt, et une sortie refusée à cause des frais.' },
      {
        more: 'Les cinq cas',
        body: [
          {
            ul: [
              'Vos propres ordres post-only, le TWAP et les trailing stops.',
              'Chaque dépôt sur votre compte Hyperliquid, et le retrait officiel vers Arbitrum.',
              'La vente de parts AGG.',
              'Une sortie refusée à cause des frais — une clôture, un TP/SL, Guard ou Panique — est renvoyée sans eux.',
              'Tant que le compte builder de RXN détient moins que ce qu’exige la règle des {builderMin} d’Hyperliquid, les ordres partent sans frais RXN.',
            ],
          },
        ],
      },
      { h2: 'L’adresse de builder de RXN', id: 'builder' },
      { p: 'Tous les frais RXN des ordres Hyperliquid vont ici. Vous approuvez une fois leur plafond, {builderCeiling} ; RXN prend moins.' },
      {
        more: 'Où chacun peut la vérifier',
        body: [
          { code: '{builderAddress}' },
          { p: 'Les frais RXN sur les bridges et les swaps sont des frais d’application Relay, et sur les achats AGG des frais d’application AGG : chacun est affiché dans la cotation avant votre signature. Tout le monde peut voir chaque exécution et tous les frais sur l’explorateur d’Hyperliquid et dans ses fichiers publics de builders, ainsi que sur DefiLlama.' },
          { p: '[L’ouvrir sur l’explorateur d’Hyperliquid](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Qui reçoit une part des frais', id: 'builder-share' },
      { p: 'Hyperliquid peut reverser une part des frais de RXN sur un ordre à celui qui a amené le trade. Vous payez les mêmes frais.' },
      {
        more: 'Qui, et combien',
        body: [{ p: 'L’auteur que vous suivez, le créateur de l’agent qui a passé l’ordre ou le partenaire qui vous a amené : jusqu’à cinq adresses par ordre, chacune un utilisateur d’Hyperliquid.' }, { p: 'Hyperliquid envoie lui-même chaque part, sur les frais de l’exécution. RXN fixe le maximum qu’elles prennent ensemble, toujours sous la totalité des frais : RXN en garde une part à chaque fois.' }, { p: 'Si les parts fixées pour un ordre dépassent un jour cette limite, un ordre qui ouvre n’est pas envoyé, et le ticket dit pourquoi.' },
        {
          ul: [
            'Une clôture, le TP et le SL, tout ordre qui ne fait que réduire et la vente de jetons spot ou de parts de prédiction que vous détenez partent toujours, sans les parts.',
            'Quand une même action clôture et ouvre, comme peut le faire une étape de grid, les ordres qui clôturent partent seuls et ceux qui ouvrent sont retenus, et le grid dit pourquoi. Le pilote automatique et « Suivre » disent seulement que l’ordre n’a pas été placé : ils ne parlent pas des parts.',
          ],
        }],
      },
      { h2: 'Surveillance du compte builder', id: 'builder-watch' },
      { p: 'Hyperliquid ne verse les frais RXN que tant que son compte builder détient {builderMin}. RXN surveille ce compte et prévient son propriétaire à temps.' },
      { note: 'La surveillance est construite, mais pas encore activée.', tone: 'off', when: '!builderWatch' },
      {
        more: 'Ce que la surveillance vérifie, et quand',
        body: [
          {
            ul: [
              'La valeur du compte sur Hyperliquid, toutes les quelques minutes : sous {watchWarn}, le propriétaire reçoit un avertissement, sous {watchAlarm}, une alarme ; le même message revient au plus toutes les {watchRepeat} heures. Un compte sorti du mode standard est aussi une alarme, quel que soit son solde : Hyperliquid ne paie les frais de builder qu’en mode standard.',
              'Le décompte de DefiLlama, chaque jour : deux jours de suite sans rien sur DefiLlama alors qu’Hyperliquid payait RXN, c’est que sa fiche s’est tue, et le propriétaire est prévenu.',
              'La place de RXN parmi les builders Hyperliquid de DefiLlama, chaque lundi matin (UTC) : sur un jour, 7 et 30 jours, à côté des revenus des places {watchRungs}.',
            ],
          },
          { p: 'Elle ne lit que des données publiques, celles d’Hyperliquid et de DefiLlama, et n’écrit que sur le Telegram du propriétaire. Elle ne déplace aucun fonds : recharger le compte revient au propriétaire.' },
        ],
      },
    ],
  },

  security: {
    title: 'Sécurité et risques',
    description: 'Ce que RXN peut ou ne peut pas faire avec votre compte — une clé qui trade et ne peut pas retirer — et les risques des perpétuels, du levier et de la liquidation.',
    lead: 'Ce que RXN peut faire de votre compte, ce qu’il ne fera jamais, et les risques — à lire avant de trader.',
    blocks: [
      {
        steps: [
          { title: 'Votre wallet approuve une clé', text: 'Une fois, avec **Activer le trading**. Seul votre wallet déplace l’argent.' },
          { title: 'La clé trade pour vous', text: 'Elle place, modifie et annule des ordres, pendant {keyDays} jours.' },
          { title: 'Désactivez-la à tout moment', text: '**Désactiver le trading** remplace aussitôt la clé sur Hyperliquid.' },
        ],
      },
      { scheme: 'key', labels: ['La clé RXN peut', 'Placer, modifier et annuler des ordres', 'Elle ne peut jamais', 'Retirer ou déplacer votre argent'], caption: 'Hyperliquid refuse lui-même tout retrait ou transfert signé par la clé.' },
      { h2: 'La clé RXN', id: 'key' },
      { p: 'Une **clé d’agent** nommée « RXN », créée et scellée dans votre navigateur. Elle ne quitte jamais votre appareil.' },
      {
        more: 'Sa durée de vie, où elle est gardée',
        body: [
          { p: 'Quand vous appuyez sur **Activer le trading**, votre wallet signe l’approbation de la clé sur Hyperliquid. Hyperliquid autorise cette clé à placer, modifier et annuler des ordres et à régler le levier — et refuse tout retrait ou transfert qu’elle signe. Votre wallet reste le seul à pouvoir déplacer de l’argent.' },
          {
            ul: [
              'Elle est valable {keyDays} jours ({keyDefault} par défaut). Le dernier jour, une ligne discrète sous le ticket indique quand elle expire et propose **Renouveler** : une signature, aucune fenêtre par-dessus votre travail. RXN ne signe plus rien dans ses 2 dernières minutes.',
              'Elle est créée dans votre navigateur et y est scellée avec une clé que le navigateur n’exporte pas ; le serveur de RXN ne la voit jamais.',
              '**Désactiver le trading** dans le menu du compte la remplace aussitôt sur Hyperliquid.',
              'Dans l’application Windows, la clé scellée est conservée dans le Credential Manager de Windows, et la clé qui l’ouvre dans le stockage propre de l’app : l’une sans l’autre n’ouvre rien.',
            ],
          },
        ],
      },
      { h2: 'Ce que RXN peut et ne peut pas faire', id: 'can' },
      { p: 'Retraits, dépôts et bridges sont signés par votre propre wallet, à chaque fois.' },
      {
        more: 'Peut et ne peut jamais, ligne par ligne',
        body: [
          {
            table: {
              head: ['RXN peut', 'RXN ne peut jamais'],
              rows: [
                ['Placer, modifier et annuler les ordres que vous demandez', 'Retirer ou transférer votre argent'],
                ['Maintenir Guard en place avant la liquidation', 'Détenir votre argent ou la clé de votre wallet'],
                ['Afficher votre compte, lu sur Hyperliquid', 'Placer de nouveaux ordres après que vous avez désactivé la clé ou qu’elle a expiré'],
                ['Prélever ses frais sur les ordres Hyperliquid jusqu’au plafond que vous avez approuvé', 'Prélever plus que ce plafond sur un ordre Hyperliquid'],
              ],
            },
          },
          { p: 'RXN vérifie chaque étape d’un bridge avant que votre wallet ne la voie. [Ce que RXN vérifie](/docs/account#bridge).' },
        ],
      },
      { h2: 'Si RXN est en panne', id: 'down' },
      { p: 'Vos positions, ordres et stops Guard sont sur Hyperliquid : voyez-les et clôturez-les sur app.hyperliquid.xyz.' },
      {
        more: 'Ce qui s’arrête, ce qui reste',
        body: [{ p: 'Si rxn.gg ne répond plus, vos positions, ordres, TWAP et stops Guard restent où ils sont ; ouvrez app.hyperliquid.xyz avec le même wallet. Un stop Guard reste où il était, mais ne suit plus votre marge jusqu’au retour de RXN.' }],
      },
      { h2: 'Bots et agents', id: 'automation' },
      { p: 'Un bot ou un agent ne trade que dans un mandat que vous signez, avec une clé qui ne peut jamais retirer.' },
      {
        more: 'Ce qui vous protège',
        body: [{ p: 'Le mandat plafonne ce qu’il peut perdre, où, à quel levier et jusqu’à quand, et le moteur de RXN refuse tout ordre qui en sort. Une sortie n’est jamais bloquée, et désactiver la clé l’arrête aussitôt. [Le mandat](/docs/automation#mandate).' }],
      },
      { h2: 'Les risques', id: 'risks' },
      { p: 'Levier, liquidation, gaps à l’ouverture, actualités, slippage et funding peuvent tous vous coûter de l’argent.' },
      { note: 'Ne tradez que ce que vous pouvez perdre. Vos résultats passés, ou ceux d’un agent, ne promettent rien.', tone: 'warn' },
      {
        more: 'Chaque risque en mots simples',
        body: [
          {
            table: {
              head: ['Risque', 'Ce que cela signifie'],
              rows: [
                ['Levier', 'À {exLeverage}, un mouvement de {exMove} contre vous représente toute votre marge. Au-delà de {consentAbove}, le ticket vous demande de confirmer que vous avez compris.'],
                ['Liquidation', 'Si la marge tombe au niveau de maintien, Hyperliquid clôture la position et la marge est perdue. En marge croisée, une perte peut puiser dans tout votre compte.'],
                ['Gaps', 'Les actions continuent de se négocier sur Hyperliquid quand leur bourse est fermée ; à l’ouverture, ou sur un marché rapide, le prix peut sauter au-delà d’un stop ou de Guard.'],
                ['Événements', 'Résultats, inflation et décisions de la Fed font bouger les prix en quelques secondes. Le calendrier vous prévient ; il ne prédit rien.'],
                ['Slippage', 'Un ordre au marché s’exécute aux prix du carnet ; dans un carnet peu liquide, le prix moyen peut être moins bon que celui affiché.'],
                ['Funding', 'Garder une position coûte ou rapporte du funding toutes les heures ; contre vous, il s’accumule.'],
                ['Plateformes HIP-3', 'Les marchés déployés par d’autres équipes ont leurs propres sources de prix, collatéral et règles ; une plateforme peut suspendre ou modifier un marché.'],
                ['Services tiers', 'Votre argent est sur Hyperliquid ; dépôts et bridges passent par Relay, Arbitrum et d’autres réseaux ; les prédictions par AGG et ses plateformes. Une défaillance de leur côté est un risque que RXN ne peut pas supprimer.'],
              ],
            },
          },
          { p: 'La déclaration complète des risques est sur [rxn.gg/risk](/risk) ; les conditions, la politique de confidentialité et toutes les autres pages juridiques sont sur [rxn.gg/legal](/legal).' },
        ],
      },
      { h2: 'Pas un conseil', id: 'advice' },
      { p: 'RXN est un logiciel. Rien sur rxn.gg n’est un conseil financier ni une promesse de gain : vous décidez de chaque trade.' },
      {
        more: 'Ce que cela couvre, et les sanctions',
        body: [{ p: 'La documentation, le conseil du calendrier sur le levier, une probabilité dans Prédictions, le passeport d’un agent, un article de blog — rien de tout cela n’est un conseil. RXN vérifie les adresses dans la liste des sanctions de l’OFAC avant de trader pour elles ; il vous revient de respecter les règles du pays où vous vivez.' }],
      },
    ],
  },

  partners: {
    title: 'Pour les partenaires',
    description: 'Comment RXN gagne de l’argent — frais de builder sur Hyperliquid, algorithmes, prédictions et bridges —, ce qui est partagé et comment se brancher avec liens et widgets.',
    lead: 'Ce que RXN gagne et partage, ce qui est en ligne et comment se brancher, en chiffres vérifiables.',
    blocks: [
      {
        steps: [
          { title: 'Voyez comment RXN gagne', text: 'Des frais sur ce que l’on fait via RXN, jamais sur ce que l’on détient.' },
          { title: 'Vérifiez par vous-même', text: 'Chaque exécution et tous les frais sont publics sur Hyperliquid et DefiLlama.' },
          { title: 'Branchez-vous', text: 'Liens, parrainage et agents : trois façons d’amener des traders.' },
        ],
      },
      {
        flow: [
          { title: 'Un trade sur RXN', text: 'Un ordre sur Hyperliquid, ses frais affichés avant la signature.' },
          { title: 'Les frais de builder', text: '{feeStd} vers l’adresse publique de RXN, sur la blockchain.' },
          { title: 'Redistribués', text: '{partnerShare} au parrain, {creatorShare} au créateur d’un agent, en gain comme en perte.' },
        ],
        caption: 'RXN ne prend rien sur les dépôts et ne trade jamais contre ses utilisateurs.',
      },
      { h2: 'Comment RXN gagne de l’argent', id: 'model' },
      { p: 'Frais de builder sur les ordres Hyperliquid, frais d’application sur bridges, swaps et achats AGG, affichés d’avance.' },
      {
        more: 'Chaque source et chaque taux',
        body: [
          { p: 'RXN perçoit des frais sur ce que les gens font par son intermédiaire, et rien sur ce qu’ils détiennent. Tous les frais sont fixés dans le code ou dans le déploiement ; les frais sur les ordres Hyperliquid vont à l’adresse de builder publique de RXN, les frais de bridge et de swap sont des frais d’application Relay, les frais AGG des frais d’application AGG.' },
          {
            table: {
              head: ['Source', 'Taux', 'Mode de paiement'],
              rows: [
                ['Ordres sur les perpétuels et HIP-3', '{feeStd} ; {feeGrowth} sur les marchés en mode croissance ; 0 sur vos propres post-only', 'Frais de builder d’Hyperliquid, vers l’adresse de builder de RXN'],
                ['Algorithmes (Chase, Scale)', '{feeAlgo} sur les exécutions post-only', 'Frais de builder'],
                ['Prédictions HIP-4', '{hip4BuyFee} sur les achats et {hip4SaleFee} sur les ventes susceptibles de prendre', 'Frais de builder'],
                ['Prédictions AGG', '{aggFee} sur les achats', 'Frais d’application AGG'],
                ['Bridge et swap', '{bridgeBridge} bridge, {bridgeSwap} swap ; dépôts 0', 'Frais d’application Relay'],
              ],
            },
          },
          { p: 'Redistribué : **{partnerShare}** des frais RXN au parrain de chaque trader pendant {partnerMonths} mois (jusqu’à {ambassadorMax} pour les ambassadeurs, par accord avec le propriétaire de RXN), et **{creatorShare}** des frais RXN des activations d’un agent à son créateur, en gain comme en perte, les deux chaque semaine en USDC. RXN ne prend rien sur les dépôts et ne trade pas contre ses utilisateurs.' },
          { p: 'La part d’un parrain ne compte que les nouveaux traders — un wallet qui a tradé sur RXN avant de le rejoindre n’en apporte aucune — et seulement les frais du fichier quotidien des frais de RXN chez Hyperliquid, qui s’arrête vers 12:10 UTC.' },
        ],
      },
      { h2: 'Ce qui est en ligne', id: 'products' },
      { p: 'Chaque fonction avec son état — en ligne, accès anticipé, en démo, en construction ou prévue — figure sur la [carte du produit](/docs/map).' },
      { note: 'Écrit pour rxn.gg au {docsDate} ; chaque chapitre lit les interrupteurs du site où il est intégré.', tone: 'info' },
      { h2: 'Canaux', id: 'channels' },
      { p: 'X, le blog de données, la recherche en {languages} langues, parrains et créateurs d’agents, cartes de résultats partagées.' },
      {
        more: 'Chaque canal',
        body: [
          {
            ul: [
              '**X** — @rxn_gg : ce que RXN construit, ce qu’il propose déjà et ce qui arrive, chaque publication écrite et publiée à la main.',
              '**Telegram** — chaîne [@rxn_gg](https://t.me/rxn_gg) pour les nouvelles ; chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) pour les questions et les échanges.',
              '**Blog** — [rxn.gg/news](/news) : des articles de données où le code vérifie chaque chiffre et une personne approuve chaque article.',
              '**Recherche** — chaque marché et chaque chapitre avec sa propre page, des données structurées et un sitemap, en {languages} langues.',
              '**Parrains et créateurs d’agents** — des personnes payées en USDC pour le trading qu’elles apportent.',
              '**Cartes de résultats partagées**, l’application web et, à leur sortie, le bot Telegram et les widgets partenaires.',
            ],
          },
        ],
      },
      { h2: 'Tirage au sort sur X', id: 'giveaway' },
      { p: 'Une fois par mois sur `rxn.gg/giveaway` : suivez @RXN_GG sur X, republiez la publication du tirage au sort et mentionnez @RXN_GG. Une participation par jour, gratuite et sans trade.' },
      { note: 'Le tirage au sort n’est pas encore ouvert sur ce site.', tone: 'off', when: '!giveaway' },
      {
        more: 'Comment ça marche',
        body: [
          {
            ul: [
              '**Participations** — RXN ne lit rien sur X de manière automatique et ne donne ni points ni XP pour quoi que ce soit fait sur X. Les identifiants sont recopiés à la main depuis les republications et les réponses à la publication. Chaque compte a une participation par jour ; participer un autre jour en ajoute une.',
              '**La graine** — avant l’ouverture du tirage au sort, RXN crée une graine secrète et publie son hash SHA-256 sur la page, avec la balise que lira le tirage : un tour de drand (League of Entropy) qui sort après le gel de la liste.',
              '**Le gel** — 12 heures après le dernier jour, la liste des participations est figée : plus aucune participation n’entre ni ne sort, et la liste complète est publiée avec son hash. 12 heures plus tard, drand publie le tour annoncé, un nombre aléatoire que personne, RXN compris, ne connaissait avant.',
              '**Le tirage** — le SHA-256 de “seed:beacon:listHash:k” désigne la place k parmi les participations des comptes pas encore tirés. La graine est révélée au tirage ; la formule et une courte vérification en Python sont sur la page : toute personne qui a la liste obtient le même gagnant.',
              '**Le procès-verbal** — chaque étape (ouverture, participations d’un jour, liste annulée, compte exclu avec son motif, gel, tirage) est une note sur la page, et chaque note porte le hash de la précédente.',
              '**Le gagnant** — annoncé par @RXN_GG, qui lui demande une adresse de wallet en réponse sur X. RXN ne demande jamais de phrase de récupération, de clé ni de paiement.',
              '**Écarté après le tirage** — Après le tirage, un gagnant n’est écarté que pour ce que chacun peut vérifier sur X : pas de réponse sous 7 jours, le prix refusé, ou ses propres mots indiquant qu’il vit là où le jeu n’est pas ouvert ; la place passe au suivant tiré au sort. Dans les deux derniers cas, la publication du gagnant, faite après l’ouverture du tirage au sort, est liée sur la page à côté de la place transmise.',
            ],
          },
          { p: 'Fermé là où RXN n’est pas proposé ([Juridictions restreintes](/restricted)). 18 ans ou plus, un compte par personne ; l’équipe de RXN ne peut pas gagner. Le prix est indiqué sur la page dès qu’il est fixé. Ni sponsorisé, ni approuvé, ni administré par X.' },
        ],
      },
      { h2: 'Programme créateurs', id: 'creators' },
      { p: 'Sur `rxn.gg/creators` : un créateur est payé pour chaque trader qui s’inscrit avec son lien et trade sur 2 jours différents, jamais pour une publication.' },
      { note: 'Le programme créateurs n’est pas encore ouvert sur ce site.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'Comment ça marche',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Candidature** — dans l’espace partenaire sur `rxn.gg/referrals`, avec le wallet de votre lien partenaire : votre canal principal, le pays où vous vivez et un contact, signés comme un texte (aucune transaction). RXN répond au même endroit.',
              '**Ce qui compte** — un trader inscrit avec votre lien après votre admission et qui a tradé via RXN sur 2 jours UTC différents. Vos propres trades ne comptent jamais, pas plus qu’une inscription que les règles du programme partenaire annulent.',
              '**Ce que vous recevez** — un montant fixe en USDC pour chaque trader qui compte, inscrit dans votre accord et versé manuellement une fois par mois, en plus de la part partenaire que porte tout lien partenaire. Jamais pour une publication, une vue ou un j’aime.',
              '**Règles** — sur X, une publication avec votre lien porte l’étiquette Paid Partnership de X, et sur X le programme n’est pas ouvert aux créateurs de l’Union européenne ou d’Australie. TikTok et YouTube Shorts : uniquement vos propres vidéos. Aucune promesse de gains.',
            ],
          },
        ],
      },
      { h2: 'Risques pour le modèle', id: 'model-risks' },
      { p: 'Les revenus de RXN dépendent de règles qu’il ne fixe pas, et le volume suit les marchés. RXN ne publie aucune prévision.' },
      {
        more: 'Quelles règles',
        body: [{ p: 'Les frais de builder d’Hyperliquid et sa règle des {builderMin}, les frais d’application de Relay et d’AGG, et les marchés que les plateformes HIP-3 choisissent de lister. Les règles sur les perpétuels et les marchés de prédiction diffèrent selon les pays et peuvent changer.' }],
      },
      { h2: 'Des chiffres vérifiables', id: 'numbers' },
      { p: 'Exécutions et frais de l’adresse de builder de RXN : dans les fichiers publics d’Hyperliquid et sur DefiLlama.' },
      {
        more: 'Ce qui est public par ailleurs',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN ne publie ici ni nombre d’utilisateurs ni prévisions. Tout le monde peut vérifier chaque exécution et tous les frais dans les fichiers publics de builders et l’explorateur d’Hyperliquid, ainsi que sur l’indexeur Hyperliquid de DefiLlama ; les points et les classements sur rxn.gg ; le passeport de chaque agent, tiré des exécutions.', when: 'season' },
          { p: 'RXN ne publie ici ni nombre d’utilisateurs ni prévisions. Tout le monde peut vérifier chaque exécution et tous les frais dans les fichiers publics de builders et l’explorateur d’Hyperliquid, ainsi que sur l’indexeur Hyperliquid de DefiLlama, et le passeport de chaque agent, tiré des exécutions.', when: '!season' },
        ],
      },
      { h2: 'Intégrer', id: 'integrate' },
      { p: 'Liens qui ouvrent un marché ou remplissent un ticket, liens partenaires pour le parrainage, MCP pour les agents.' },
      {
        more: 'Liens, attribution et agents',
        body: [
          {
            ul: [
              '**Liens** — `rxn.gg/trade?market=BTC` ouvre un marché ; `rxn.gg/trade?market=xyz:TSLA` un marché HIP-3. Un lien de bot comme `?market=BTC&side=long&margin=50&lev=5` remplit le ticket et ne place rien. [Liens](/docs/developers#links).',
              '**Attribution** — `?ref=<word>` indique d’où vient une visite (un lieu, jamais une personne) ; le crédit de parrainage passe uniquement par un lien partenaire `rxn.gg/r/<word>`, envoyez donc d’abord les traders là.',
              '**Agents** — le serveur MCP de RXN, en accès anticipé (son package n’est pas encore publié ; pour l’essayer en avance, écrivez via le [Support](/support)) : {mcpTools} outils de lecture, et le trading via un mandat que vous signez. [Serveur MCP](/docs/developers#mcp).',
              '**Créateurs d’agents** — publiez un agent et percevez {creatorShare} des frais RXN de ses activations, en gain comme en perte. [Créer un agent](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widgets', id: 'widgets' },
      { p: 'Un marché en direct, un screener ou un bouton pour trader sur votre propre site, chacun menant à RXN avec votre code partenaire.' },
      { note: 'Les widgets ne sont pas encore activés sur rxn.gg : le générateur apparaîtra dans l’espace dès qu’ils le seront.', tone: 'off', when: '!embed' },
      {
        more: 'Les widgets, votre code et ce qu’ils montrent',
        body: [
          {
            ul: [
              '**Cinq widgets** — un bouton « Trader sur RXN », une carte de marché avec prix, financement, intérêt ouvert et volume, un mini screener d’une classe, les événements HIP-3 de la semaine et l’Indice du week-end RXN ; sombres, clairs ou selon l’appareil du visiteur, en {languages} langues.',
              '**Votre code** — créez-les dans votre espace sur [rxn.gg/referrals](/referrals) : chaque clic passe par votre lien partenaire, et les visites venues d’un widget apparaissent sous « Widget » dans vos sources.',
              '**Une ligne** — copiez un cadre (`<iframe>`) pour un site, un lien simple ou un badge en HTML ou Markdown pour les endroits qui interdisent les cadres.',
              '**Lecture seule** — un widget affiche des données publiques d’Hyperliquid avec l’heure de leur lecture ; il n’exécute aucun script et ne détient ni wallet ni clé. Chaque bouton ouvre RXN dans un nouvel onglet, où vous vérifiez l’ordre et le signez vous-même.',
            ],
          },
          { p: '**Arène** — un sixième widget : les meneurs de l’arène des agents cette saison, et le chemin vers le classement complet.', when: 'arena' },
          { p: '**Événements de prédiction** — la probabilité d’un événement, sa dernière semaine en petite ligne et « Trader sur RXN » avec votre code ; la ligne se copie sur la page de l’événement, via « Intégrer ».', when: 'predictEmbed' },
          { p: '**Événements de prédiction** — la probabilité d’un événement, sa dernière semaine en petite ligne et « Trader sur RXN » avec votre code ; la ligne se copie sur la page de l’événement, via « Intégrer ». Pas encore activé sur rxn.gg.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Pages des plateformes', id: 'dex-pages' },
      { p: 'Une page pour chaque plateforme HIP-3 : ses marchés, son volume, son intérêt ouvert, le mode croissance, l’oracle, les horaires et les dernières cotations.' },
      { note: 'Les pages des plateformes ne sont pas encore activées sur rxn.gg.', tone: 'off', when: '!dex' },
      {
        more: 'Ce que montre chaque page',
        body: [
          {
            ul: [
              '**Adresse** — `rxn.gg/dex/<name>`, le nom court de la plateforme tel qu’Hyperliquid l’écrit (`rxn.gg/dex/xyz`). Une plateforme sans aucun marché qui se négocie n’a pas de page.',
              '**Marchés** — les dix plus actifs d’abord, les autres à portée d’un geste sous Tous ; chacun avec son prix, sa variation sur 24 h, son volume, son funding et son intérêt ouvert, une marque là où ses frais diffèrent de la plupart des marchés de la plateforme (mode croissance ou standard) et son propre bouton Trader vers le terminal.',
              '**Dernières cotations** — les quatre marchés les plus récents de la plateforme selon sa propre numérotation, avec le jour de la première bougie journalière de chacun sur Hyperliquid ; ceux négociés pour la première fois ces 30 derniers jours portent la marque Nouveau.',
              '**Horaires** — les carnets d’Hyperliquid tournent 24 h/24 ; pour les marchés qui suivent une action américaine, si sa bourse est ouverte maintenant.',
              '**À propos de la plateforme** — son déployeur, qui met à jour l’oracle et le destinataire des frais, tels que les donne la liste des plateformes d’Hyperliquid. Si la plateforme ne désigne personne pour l’oracle, Hyperliquid considère que c’est le déployeur.',
              '**Pour l’équipe de la plateforme** — des widgets prêts de ses marchés et un lien partenaire, seulement ceux déjà actifs sur rxn.gg. Toute campagne commune avec une plateforme se convient à part.',
            ],
          },
        ],
      },
      { h2: 'Contact', id: 'contact' },
      { p: 'Écrivez à RXN via le [Support](/support), qui liste tous les comptes officiels. Les partenariats sont conclus uniquement par le propriétaire de RXN.' },
    ],
  },

  faq: {
    title: 'FAQ et glossaire',
    description: 'Réponses courtes sur RXN — conservation des fonds, clé, frais, week-end, Guard, prédictions, agents, bots, points — et chaque terme des perpétuels en mots simples.',
    lead: 'Les questions fréquentes, ce que RXN n’a pas encore et les mots des perpétuels, en langage simple.',
    blocks: [
      { h2: 'Questions', id: 'questions' },
      {
        faq: [
          { q: 'RXN détient-il mon argent ?', a: ['Non. Votre argent est sur votre propre compte Hyperliquid, lié à votre wallet. RXN ne le reçoit jamais et ne peut pas le déplacer. [Où est votre argent](/docs#money).'] },
          { q: 'La clé RXN peut-elle retirer mes fonds ?', a: ['Non. Hyperliquid refuse tout retrait ou transfert signé par la clé. Elle peut seulement placer, modifier et annuler des ordres et régler le levier, pendant {keyDays} jours, et vous pouvez la désactiver à tout moment.'] },
          { q: 'Faut-il un wallet pour regarder ?', a: ['Non. Chaque marché, graphique et carnet est en direct sans wallet, et le mode démo vous fait trader {practiceBalance} d’argent fictif aux prix en direct.'] },
          { q: 'Combien coûte un trade ?', a: ['RXN : {feeStd} sur un ordre susceptible de prendre de la liquidité, 0 sur vos propres post-only. Hyperliquid : {hlTaker} taker, {hlMaker} maker à son premier palier. Sur {exSize}, un ordre au marché coûte environ {exTakerTotal}. [Frais](/docs/fees).'] },
          { q: 'Puis-je trader des actions un dimanche ?', a: ['Oui. Les marchés HIP-3 des actions et indices US se négocient 24/7 sur Hyperliquid, pendant que la bourse de New York est fermée. À l’ouverture, le prix peut sauter au-delà d’un stop. [Horaires et week-ends](/docs/trading#hours).'] },
          { q: 'Qu’est-ce que Guard ?', a: ['Un stop automatique que RXN place sur Hyperliquid pour toute la position, à {guardWay} du chemin vers votre prix de liquidation. Il est activé par défaut et clôture la position avant la liquidation. Sur un marché rapide, le prix peut le franchir. [Guard](/docs/trading#guard).'] },
          { q: 'Quel levier puis-je utiliser ?', a: ['Jusqu’au maximum fixé par Hyperliquid pour chaque marché. Au-delà de {consentAbove}, le ticket demande une confirmation.'] },
          { q: 'Comment déposer et retirer ?', a: ['Déposez depuis n’importe quel réseau via Relay ou depuis Arbitrum par la voie officielle ; RXN ne prélève pas de frais sur un dépôt. Retirez vers n’importe quel réseau via Relay, ou vers Arbitrum pour les {hlWithdrawFee} d’Hyperliquid. [Compte et argent](/docs/account).'] },
          { q: 'Que se passe-t-il si rxn.gg est en panne ?', a: ['Vos positions et ordres restent sur Hyperliquid ; gérez-les sur app.hyperliquid.xyz avec le même wallet.'] },
          { q: 'Comment sont payées les prédictions ?', a: ['Une part rapporte $1 si son côté gagne et rien s’il perd ; vous pouvez vendre avant la fin. [Prédictions](/docs/predictions).'] },
          { q: 'Un agent IA peut-il trader pour moi ?', a: ['Oui, dans un budget et jusqu’à une date de fin que vous signez, avec une clé qui ne peut pas retirer. [Agents](/docs/agents).'] },
          { q: 'RXN a-t-il des bots ou du copy trading ?', a: ['Oui : un bot grid, DCA et Tendance, un pilote automatique qui les fait tourner depuis votre ordinateur, et le copy trading sous votre propre mandat — chacun tourne aussi en mode démo. La [carte du produit](/docs/map) dit lesquels tradent de l’argent réel sur ce site. [Suivre un agent](/docs/agents#copy). [Automatisation et bots](/docs/automation).'] },
          { q: 'Les points valent-ils de l’argent ? Y a-t-il un token ?', a: ['Les points n’ont aucune valeur monétaire, et les règles peuvent changer. RXN ne promet ni token ni échange de points.'] },
          { q: 'RXN est-il un courtier ou un exchange ?', a: ['Ni l’un ni l’autre. RXN est un logiciel placé devant Hyperliquid, un exchange qui fonctionne sur sa propre blockchain. RXN ne prend pas la contrepartie des trades et ne fixe pas les prix.'] },
          { q: 'Où sont les conditions et la déclaration des risques ?', a: ['Sur [rxn.gg/legal](/legal) : les conditions, la politique de confidentialité et le reste ; la déclaration complète des risques est sur [rxn.gg/risk](/risk).'] },
          { q: 'Quels wallets fonctionnent ?', a: ['Les wallets EVM de votre navigateur — Rabby, MetaMask, Coinbase Wallet et d’autres. Sur téléphone, ouvrez rxn.gg dans le navigateur de votre application de wallet.'] },
        ],
      },
      { scheme: 'key', labels: ['La clé RXN peut', 'Placer, modifier et annuler des ordres', 'Elle ne peut jamais', 'Retirer ou déplacer votre argent'], caption: 'Hyperliquid refuse lui-même tout retrait ou transfert signé par la clé.' },
      { h2: 'Pas encore là', id: 'not-yet' },
      { p: 'Tout ce qui est en construction ou prévu, avec son état, figure sur la [carte du produit](/docs/map). Aucun token n’existe, et aucun n’est promis.' },
      { h2: 'Glossaire', id: 'glossary' },
      { p: 'Tout le vocabulaire des perpétuels en langage simple, de la base au TWAP.' },
      {
        more: 'Ouvrir le glossaire',
        body: [
          {
            terms: [
              { term: 'Contrat perpétuel (perp)', def: 'Un contrat sur le prix d’un actif sans date d’échéance : vous passez long ou short avec effet de levier, et le funding maintient son prix près de celui de l’actif.' },
              { term: 'Long / Short', def: 'Un long gagne quand le prix monte ; un short gagne quand il baisse.' },
              { term: 'Marge', def: 'L’argent que vous engagez pour une position. C’est ce que vous pouvez perdre sur une position isolée.' },
              { term: 'Effet de levier', def: 'Taille de la position rapportée à la marge. À {exLeverage}, {exMargin} de marge portent une position de {exSize}.' },
              { term: 'Isolée / Croisée', def: 'La marge isolée ne risque que la marge propre de la position ; la marge croisée puise dans tout le compte.' },
              { term: 'Liquidation', def: 'La clôture par Hyperliquid d’une position dont la marge est tombée au niveau de maintien ; la marge est perdue.' },
              { term: 'Marge de maintien', def: 'La marge minimale qu’une position doit conserver : la moitié de la marge initiale au levier maximal du marché.' },
              { term: 'Prix de marque', def: 'Le prix qu’Hyperliquid utilise pour le PnL et la liquidation, construit à partir de plusieurs sources pour qu’un seul trade ne puisse pas le faire bouger.' },
              { term: 'Funding', def: 'Un paiement horaire entre longs et shorts qui maintient un perpétuel près du prix de l’actif.' },
              { term: 'Intérêt ouvert (OI)', def: 'La taille totale des positions ouvertes sur un marché.' },
              { term: 'Carnet d’ordres', def: 'Tous les ordres d’achat et de vente en attente, à chaque prix.' },
              { term: 'Maker / Taker', def: 'L’ordre d’un maker attend dans le carnet ; celui d’un taker s’exécute contre lui tout de suite. Les takers paient généralement plus.' },
              { term: 'Post-only', def: 'Un ordre limite qui ne fait qu’attendre dans le carnet et ne prend jamais. Celui que vous placez vous-même ne paie rien à RXN.' },
              { term: 'Slippage', def: 'L’écart entre le prix que vous voyez et le prix moyen que vous obtenez.' },
              { term: 'TP / SL', def: 'Take profit et stop loss : des ordres qui clôturent une position à un gain ou une perte que vous fixez.' },
              { term: 'Guard', def: 'Le stop automatique de RXN avant la liquidation, à {guardWay} du chemin vers le prix de liquidation.' },
              { term: 'Frais de builder', def: 'Le moyen prévu par Hyperliquid pour qu’une interface comme RXN prélève des frais sur les ordres qu’elle envoie, jusqu’à un plafond que vous approuvez.' },
              { term: 'Clé d’agent', def: 'Une clé qu’un wallet approuve sur Hyperliquid pour trader en son nom. Elle ne peut jamais retirer.' },
              { term: 'HIP-3', def: 'Les marchés que d’autres équipes déploient sur Hyperliquid — actions, indices, matières premières, forex.' },
              { term: 'Mode croissance', def: 'Un réglage HIP-3 où Hyperliquid réduit ses frais sur un marché ; RXN y prélève {feeGrowth}.' },
              { term: 'HIP-4', def: 'Les marchés d’issues (de prédiction) d’Hyperliquid.' },
              { term: 'Plateforme', def: 'L’équipe qui déploie un marché HIP-3, ou le lieu où une prédiction est réglée.' },
              { term: 'Compte unifié', def: 'Un compte Hyperliquid avec un seul solde spot par token, dont les USDC servent de marge pour les perpétuels.' },
              { term: 'Relay', def: 'Un service cross-chain que RXN utilise pour les dépôts, les retraits, les bridges et les swaps.' },
              { term: 'AGG', def: 'Un service qui achemine un ordre de prédiction vers Polymarket et d’autres plateformes ; RXN affiche leurs événements dans un seul onglet.' },
              { term: 'MCP', def: 'Model Context Protocol : la façon dont un assistant IA comme Claude utilise les outils de RXN.' },
              { term: 'Mandat', def: 'Ce que vous signez pour un agent ou un bot : le maximum qu’il peut perdre, les marchés, le levier, la date de fin.' },
              { term: 'Pilote automatique', def: 'RXN qui fait tourner vos bots dans leur mandat : d’abord sur votre ordinateur, plus tard sur un serveur.' },
              { term: 'Copy trading', def: 'Reproduire les trades d’un leader sur votre propre compte, dans vos propres limites.' },
              { term: 'Base', def: 'L’écart entre le prix d’un perpétuel et le prix spot du même actif.' },
              { term: 'TWAP', def: 'Time-weighted average price (prix moyen pondéré dans le temps) : un ordre découpé en tranches dans le temps.' },
              { term: 'Mode démo', def: 'Trader avec de l’argent fictif aux prix en direct.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
