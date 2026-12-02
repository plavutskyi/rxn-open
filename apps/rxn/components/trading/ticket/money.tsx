'use client';

import { useEffect, useState } from 'react';
import { MAIN_DEX, moneyStep, moveCapCents, moveProblem, offersOneBalance, SPOT, UNIFIED_ACTIONS_A_DAY, USDC_TOKEN_INDEX, type MoneyPlace } from '../../../engine/dex-money.ts';
import { dexOfCoin } from '../../../engine/dexes.ts';
import { centsText, withdrawCents } from '../../../engine/withdraw.ts';
import { rich } from '@/i18n/rich';
import { useDeposit } from '@/lib/deposit/store';
import { WAYS } from '@/lib/deposits';
import { BUILDER_ADDRESS } from '@/lib/docs';
import { venueOf } from '@/lib/market/names';
import { useMarket } from '@/lib/market/store';
import { HL } from '@/lib/network';
import { collateralOf, readSpot, readTokenNames, tokenNameOf, tokenWireOf, type PerpAccount, type SpotState } from '@/lib/trading/account';
import { dollars } from '@/lib/trading/form';
import { useTrading } from '@/lib/trading/store';
import { MOVE_SETTLE_MS } from '@/lib/trading/transfer';
import { useWallet } from '@/lib/wallet/store';
import { Info } from '../../Info';
import { Confirm } from '../Confirm';
import { useTradeT } from '../hooks';
import s from '../trading.module.css';
import { Field, Seg } from './fields';

/**
 * Where the money is, on every market's ticket: a standard Hyperliquid account keeps a balance per dex and one
 * in spot, so a market can read «$0 free» with the money a step away. The block says how much lies where and brings it
 * here with one signature; what it offers is the engine's (`engine/dex-money.ts`), for any market by its dex's own margin
 * token. It stands in the professional ticket and the simple one, and says nothing while the money is here.
 *
 * Two actions, one of them the block's button (one balance, a button to switch, where it can be):
 * - **One balance**: the whole account to unified, one press and one signature; the money then works on every USDC
 *   market, with nothing to move again. With a position open anywhere the press asks first, since that position will
 *   share the balance. Never for an address that collects builder fees, nor for a market on another token.
 * - **Move**: `sendAsset`, the amount and «Max» beside it: the way where one balance cannot be, and the quiet way for who
 *   would keep the balances apart. It changes nothing but where the money lies, and goes back the same way: the same block
 *   stands on the market left empty.
 *
 * Only the person's wallet signs either, and only on their press; the block is reached with trading on, so the key is
 * never what is asked. One balance is offered earlier too, on the step that turns trading on (`OneBalanceEarly`): a
 * standard account need never meet a market at $0.
 */

const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function DexMoney({ coin, account, short }: { coin: string; account: PerpAccount | null; short: boolean }) {
  const t = useTradeT();
  const owner = useTrading((st) => st.owner);
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const exists = useTrading((st) => st.profile?.exists ?? false);
  const builder = useTrading((st) => st.config?.builder);
  const accounts = useTrading((st) => st.accounts);
  const movedAt = useTrading((st) => st.movedAt);
  const movedOk = useTrading((st) => st.movedOk);
  /* A dex's margin token is learned with its markets: the block looks again once they are read. */
  useTrading((st) => st.markets);
  const dexes = useMarket((st) => st.dexList);
  const [spot, setSpot] = useState<SpotState | null>(null);
  /* It looks again when the pause after a move ends, and when the tokens' names come. */
  const [, wake] = useState(0);
  const to = dexOfCoin(coin);
  const thin = account !== null && (short || account.accountValue < 0.01);

  useEffect(() => {
    if (!owner || mode === null || !thin) return;
    let live = true;
    void readTokenNames().then(() => live && wake((n) => n + 1));
    /* A unified account's spot is its balance, already read; a standard one's is one more place the money may be. */
    if (mode === 'standard') void readSpot(owner).then((state) => live && setSpot(state), () => undefined);
    return () => {
      live = false;
    };
  }, [owner, mode, thin, coin, movedAt]);

  useEffect(() => {
    if (movedAt === null) return;
    const left = MOVE_SETTLE_MS - (Date.now() - movedAt);
    if (left <= 0) return;
    const id = setTimeout(() => wake((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [movedAt]);

  if (!owner || !account) return null;
  const token = collateralOf(to);
  const places: MoneyPlace[] = [];
  if (token !== null) {
    for (const [dex, a] of Object.entries(accounts ?? {})) if (collateralOf(dex) === token) places.push({ place: dex, free: a.withdrawable, value: a.accountValue, held: a.positions.length > 0 });
    const balance = spot?.balances.get(token);
    if (balance) places.push({ place: SPOT, free: Math.max(0, balance.total - balance.hold), value: balance.total, held: false });
  }
  const step = moneyStep({ to, mode, token, places, short, spotRead: spot !== null });
  if (step.step === 'none' || token === null) return null;

  /* Hyperliquid's reads may lag its answer: for a while after a move the block offers no other, and never from the balance before it. */
  if (movedAt !== null && Date.now() - movedAt < MOVE_SETTLE_MS)
    return (
      <p className={s.quiet} role="status" data-testid="dex-money-settling">
        {t(movedOk ? 'ticket.dex.reading' : 'ticket.dex.unsure')}
      </p>
    );

  const nameOf = (place: string) => (place === MAIN_DEX ? t('ticket.dex.main') : place === SPOT ? t('ticket.dex.spot') : venueOf(place, dexes));
  const tokenName = tokenNameOf(token);
  if (step.step === 'empty') return <Empty token={token} tokenName={tokenName} dexName={nameOf(to)} />;
  const one = token === USDC_TOKEN_INDEX && offersOneBalance({ owner, mode, exists, builders: [BUILDER_ADDRESS, builder] });
  const positions = Object.values(accounts ?? {}).some((a) => a.positions.length > 0);
  const word = tokenName ?? t('ticket.dex.marginToken');
  if (step.step === 'held') return <Held here={step.here} holding={step.holding} tokenName={word} nameOf={nameOf} one={one} positions={positions} />;
  return <Move key={`${coin}:${step.sources.map((p) => p.place).join()}`} to={to} here={step.here} sources={step.sources} token={token} tokenName={word} nameOf={nameOf} one={one} positions={positions} />;
}

/** Nothing anywhere: USDC comes through the deposit, and a dex's own token from where it is sold. */
function Empty({ token, tokenName, dexName }: { token: number; tokenName: string | null; dexName: string }) {
  const t = useTradeT();
  if (token !== USDC_TOKEN_INDEX)
    return (
      <p className={s.quiet} data-testid="dex-money-token">
        {rich(t('ticket.dex.unified', { token: tokenName ?? t('ticket.dex.marginToken'), dex: dexName, own: tokenName ?? t('ticket.dex.ownToken'), it: tokenName ?? t('ticket.dex.it') }), {
          get: (words) => (
            <a href={HL.app} target="_blank" rel="noopener noreferrer">
              {words}
            </a>
          ),
        })}
      </p>
    );
  return (
    <div className={s.money} data-testid="dex-money-empty">
      <p className={s.moneyHead}>{t('ticket.dex.none')}</p>
      {WAYS.length > 0 ? (
        <button type="button" className={s.act} onClick={() => useDeposit.getState().show()}>
          {t('panel.deposit')}
        </button>
      ) : (
        <a className={s.actLink} href={HL.network === 'testnet' ? `${HL.app}/drip` : HL.app} target="_blank" rel="noopener noreferrer">
          {HL.network === 'testnet' ? t('panel.testUsdc') : t('panel.depositOnHyperliquid')}
        </a>
      )}
    </div>
  );
}


/**
 * One balance on the step that turns trading on: offered before any market reads $0, to a standard account the
 * block would offer it to, and quietly — «Enable trading» stays the step's one button, and trading turns on without it.
 * Its own press, its own signature in the wallet: never chained to the key's. Gone once the account is unified, and for a
 * while after a switch that landed, so the same press is not offered twice while Hyperliquid's reads catch up.
 */
export function OneBalanceEarly() {
  const owner = useTrading((st) => st.owner);
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const exists = useTrading((st) => st.profile?.exists ?? false);
  const builder = useTrading((st) => st.config?.builder);
  const positions = useTrading((st) => Object.values(st.accounts ?? {}).some((a) => a.positions.length > 0));
  const movedAt = useTrading((st) => st.movedAt);
  const [, wake] = useState(0);

  useEffect(() => {
    if (movedAt === null) return;
    const left = MOVE_SETTLE_MS - (Date.now() - movedAt);
    if (left <= 0) return;
    const id = setTimeout(() => wake((n) => n + 1), left + 50);
    return () => clearTimeout(id);
  }, [movedAt]);

  if (!owner || !offersOneBalance({ owner, mode, exists, builders: [BUILDER_ADDRESS, builder] })) return null;
  if (movedAt !== null && Date.now() - movedAt < MOVE_SETTLE_MS) return null;
  return (
    <div className={s.oneEarly} data-testid="enable-one">
      <OneBalance positions={positions} early />
    </div>
  );
}

/**
 * One balance: the block's one button, what it means under it, and a question first when a position will share the balance.
 * `early` — the same on the step that turns trading on, where it is the quiet way beside that step's button.
 */
function OneBalance({ positions, early = false }: { positions: boolean; early?: boolean }) {
  const t = useTradeT();
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const wallet = useWallet((st) => st.wallet);
  const [asking, setAsking] = useState(false);
  const limit = UNIFIED_ACTIONS_A_DAY.toLocaleString('en-US');
  const switchOver = () => wallet && void useTrading.getState().oneBalance(wallet.provider);
  return (
    <>
      <button type="button" className={early ? s.moneyMove : s.act} disabled={busy !== null || signing !== null || !wallet} onClick={() => (positions ? setAsking(true) : switchOver())} data-testid="dex-money-one">
        {signing === 'mode' ? t('ticket.dex.wallet') : t('ticket.dex.oneOffer')}
      </button>
      <p className={s.moneyNote} data-testid="dex-money-one-note">
        {early ? t('panel.oneEarly') : t('ticket.dex.oneNote', { limit })}
        <Info label={t('ticket.dex.oneAbout')} wide>
          {t('ticket.dex.oneGood')} {t('ticket.dex.oneRisk')} {t('ticket.dex.oneLimit', { limit })}
        </Info>
      </p>
      {/* A position open anywhere will share the balance: the press asks before the wallet does. */}
      <Confirm
        open={asking}
        title={t('ticket.dex.oneTitle')}
        act={t('ticket.dex.oneAct')}
        busy={busy !== null || signing !== null}
        onAct={() => {
          setAsking(false);
          switchOver();
        }}
        onClose={() => setAsking(false)}
      >
        <ul className={s.moneyFacts} data-testid="dex-money-one-facts">
          <li>{t('ticket.dex.oneGood')}</li>
          <li>{t('ticket.dex.oneRisk')}</li>
          <li>{t('ticket.dex.oneLimit', { limit })}</li>
        </ul>
      </Confirm>
    </>
  );
}

/** Rows of what lies where. */
function Places({ places, nameOf, figure }: { places: readonly MoneyPlace[]; nameOf: (place: string) => string; figure: (place: MoneyPlace) => number }) {
  return (
    <dl className={s.moneyRows}>
      {places.map((place) => (
        <div key={place.place} data-testid={`money-${place.place || 'main'}`}>
          <dt>{nameOf(place.place)}</dt>
          <dd>{dollars(figure(place))}</dd>
        </div>
      ))}
    </dl>
  );
}

/** All of it stands as margin elsewhere: there is money, nothing to move, and one balance still the way to use it here. */
function Held({ here, holding, tokenName, nameOf, one, positions }: { here: MoneyPlace; holding: readonly MoneyPlace[]; tokenName: string; nameOf: (place: string) => string; one: boolean; positions: boolean }) {
  const t = useTradeT();
  return (
    <div className={s.money} data-testid="dex-money-held-all">
      <p className={s.moneyHead}>{t('ticket.dex.heldHead', { token: tokenName })}</p>
      <Places places={[...holding, here]} nameOf={nameOf} figure={(place) => place.value} />
      {one && <OneBalance positions={positions} />}
    </div>
  );
}

/**
 * The money elsewhere: how much lies where, and the one button. It is one balance where the account can have it, the move
 * behind a quiet line; otherwise the move itself, of all of it unless a position leans on it.
 */
function Move({ to, here, sources, token, tokenName, nameOf, one, positions }: { to: string; here: MoneyPlace; sources: readonly MoneyPlace[]; token: number; tokenName: string; nameOf: (place: string) => string; one: boolean; positions: boolean }) {
  const t = useTradeT();
  const busy = useTrading((st) => st.busy);
  const signing = useTrading((st) => st.signing);
  const wallet = useWallet((st) => st.wallet);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const from = sources.find((p) => p.place === picked) ?? sources[0]!;
  const cap = moveCapCents(from);
  const text = typed ?? (from.held ? '' : centsText(cap));
  const cents = withdrawCents(text);
  const problem = moveProblem(cents, from);
  const toName = nameOf(to);
  const fromName = nameOf(from.place);

  const move = async () => {
    if (!wallet || cents === null || problem) return;
    await readTokenNames();
    const wire = tokenWireOf(token);
    if (!wire) return useTrading.getState().tell(t('store.moveNotSent'), false);
    void useTrading.getState().moveMoney(wallet.provider, { from: from.place, to, token: wire, cents, names: { from: fromName, to: toName } });
  };

  return (
    <div className={s.money} data-testid="dex-money">
      <p className={s.moneyHead}>
        {t('ticket.dex.elsewhere', { token: tokenName })}
        <Info label={t('ticket.dex.about')} wide>
          {t('ticket.dex.aboutText', { dex: toName })}
        </Info>
      </p>
      <Places places={[...sources, here]} nameOf={nameOf} figure={(place) => place.free} />
      {one && <OneBalance positions={positions} />}
      {one && !moving && (
        <button type="button" className={s.moneyOther} disabled={busy !== null || signing !== null} onClick={() => setMoving(true)} data-testid="dex-money-open">
          {t('ticket.dex.moveOffer', { to: toName })}
        </button>
      )}
      {(!one || moving) && (
        <>
          {sources.length > 1 && (
            <Seg
              label={t('ticket.dex.from')}
              items={sources.map((p) => [p.place, nameOf(p.place)] as const)}
              value={from.place}
              onChange={(place) => {
                setPicked(place);
                setTyped(null);
              }}
            />
          )}
          <Field
            label={t('ticket.dex.amount')}
            value={text}
            onChange={setTyped}
            placeholder="0.00"
            end={
              <button type="button" className={s.mini} onClick={() => setTyped(centsText(cap))}>
                {t('ticket.amount.max')}
              </button>
            }
          />
          {from.held && (
            <p className={s.why} data-testid="dex-money-held">
              {t('ticket.dex.held', { from: fromName })}
            </p>
          )}
          {/* Beside one balance the move is the quieter way: the block keeps one button that stands out. */}
          <button type="button" className={one ? s.moneyMove : s.act} disabled={busy !== null || signing !== null || !wallet || problem !== null} onClick={() => void move()} data-testid="dex-money-move">
            {signing === 'move' ? t('ticket.dex.wallet') : problem === 'amount' ? t('ticket.dex.typeAmount') : problem === 'balance' ? t('ticket.dex.tooMuch', { usd: usd(cap), from: fromName }) : t('ticket.dex.move', { usd: usd(cents ?? 0), to: toName })}
          </button>
        </>
      )}
    </div>
  );
}
