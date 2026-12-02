/**
 * rxn.gg/agents/creator/<address>: every word of a creator's page — their agents, the versions of their code,
 * their runs and what they earned — and of the open-code mark on an agent's page. Written by the server; the creator's
 * card on rxn.gg/agents is handed the few words its form says (`form`, `checks`). A creator's earnings are named only with
 * «win or lose»: the share is of the RXN fee, paid whether the runs won or lost — never a share of a profit.
 */
const creators = {
  metaTitle: 'Creator {who}: AI agents on RXN',
  metaDescription: '{n, plural, one {# agent} other {# agents}} by {who} on RXN: the versions of their code, their runs, and what the creator earned from the RXN fee, win or lose.',
  missing: 'No creator here',
  eyebrow: 'Creator',
  sub: 'The agents this wallet published, the code it signed for them, their runs, and its share of the RXN fee, win or lose.',
  go: 'See the agents',
  build: 'Build an agent',
  figures: {
    agents: 'Agents',
    runs: 'Runs',
    running: 'Running now',
    earned: 'Earned, win or lose',
  },

  agents: {
    title: 'Agents',
    count: '{n, plural, one {# agent} other {# agents}}',
    runs: '{n, plural, =0 {No runs yet} one {# run} other {# runs}}',
    running: '{n} running now',
    lastRun: 'last signed {day}',
    earned: 'Earned {usd}, win or lose',
    withdrawn: 'Withdrawn {day}',
    removed: 'Taken down by RXN',
    partial: 'Part of this page could not be read just now: it may show less than there is.',
  },

  code: {
    title: 'Code',
    open: 'Open code',
    none: 'No code signed',
    noneLine: 'Its creator has not said where its code is.',
    commit: 'commit {commit}',
    checkedOn: 'Checked {day}',
    asOf: 'As of {day}',
    cannot: 'RXN cannot check that a run used this code: an order on Hyperliquid carries the agent’s tag, never the program that placed it.',
    versions: '{n, plural, one {# version} other {# versions}}',
    signed: 'Signed {day}',
    runs: '{n, plural, =0 {no runs signed while it was the latest} one {# run signed while it was the latest} other {# runs signed while it was the latest}}',
    before: '{n, plural, one {# run} other {# runs}} signed before any code',
    how: 'How the check works',
  },
  checks: {
    matches: 'Checked',
    mismatch: 'Does not match',
    missing: 'Not found',
    outside: 'Not on the default branch',
    dropped: 'File gone from the branch',
    limited: 'GitHub limit reached',
    unread: 'Not checked',
  },
  checkLines: {
    matches: 'This commit was public and in the history of the repository’s default branch, and its rxn-agent.json, like the one on that branch when it was checked, named this agent and this wallet.',
    mismatch: 'This commit’s rxn-agent.json named another agent or another wallet.',
    missing: 'Nothing was at this address: the repository is private, moved or gone, GitHub knows no such commit for it, or rxn-agent.json is not at its root.',
    outside: 'Its rxn-agent.json names this agent and this wallet, but the commit is not in the history of the repository’s default branch: it may be on another branch, or only in a fork.',
    dropped: 'This commit is in the history of the repository’s default branch and its rxn-agent.json names this agent and this wallet, but the file on that branch now does not: it was taken out, changed, or pushed only minutes ago. The commit alone proves nothing.',
    limited: 'GitHub’s limit for RXN’s server was reached, so this commit was not checked. Sign it again later.',
    unread: 'The source did not answer, so nothing was checked.',
  },

  earned: {
    title: 'Earned',
    line: '{share} of the RXN fee their runs paid, win or lose: a share of the fee, never of a profit — people who run these agents may lose.',
    week: 'Week',
    fee: 'RXN fee',
    share: 'Creator’s share',
    total: 'Every week kept',
    none: 'Nothing earned yet: a week is counted on the Monday after it, from the fills of the runs.',
    paid: 'Paid on Mondays in USDC to this wallet once {min} or more is due, from the same ledger as referrals; less waits for the next week. What was paid shows to its owner on rxn.gg/agents.',
  },

  form: {
    open: 'Code',
    title: 'Sign where its code is',
    repo: 'Public GitHub repository',
    commit: 'Commit',
    commitHint: 'The full 40-character hash',
    file: 'At that commit, on the repository’s default branch, rxn-agent.json at its root names this agent and your wallet — and stays on that branch:',
    sign: 'Sign',
    badRepo: 'A GitHub repository: github.com/owner/name.',
    badCommit: 'The full commit hash: 40 characters, 0–9 and a–f.',
    fine: 'You sign a message. No transaction, no gas. RXN reads that one file at the commit and on the default branch, once, and asks GitHub whether the commit is on that branch; it cannot check what code a run used.',
    done: 'Signed: {check}.',
    page: 'Your creator page',
    latest: 'Latest: {repo} at {commit} · {check}',
  },

  errors: {
    versions: 'This agent has {n} versions signed: the most one agent keeps.',
    notYours: 'Only the wallet that published this agent can sign where its code is.',
  },
};

export default creators;
