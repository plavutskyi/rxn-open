'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { settingsNow } from '@/lib/bar/use-settings';
import { coinWord } from '@/lib/trading/words';
import { closeFlow } from './close-flow';
import { Confirm } from './Confirm';
import { useTradeT } from './hooks';

/**
 * A close asked once first where the person turned on «Confirm before a close» in the gear — and always where it
 * stands under the thumb on the first screen (`always`: a phone's strip). The hook gives the way to close, the
 * dialog that asks (on «Back» first), whether a close it sent is still under way (until the account is read again after
 * it), and the words the last one left for a few seconds: why it did not go (`failed`), or what it did (`closed`) — each
 * its own market's line, never another's (`./close-flow.ts`). `offered: false` takes a question back: the position is
 * gone, or its Close is no longer offered — nothing to ask.
 */
export function useCloseAsk({ always = false, offered }: { always?: boolean; offered?: boolean } = {}) {
  const t = useTradeT();
  const [flow] = useState(() => closeFlow({ asks: () => always || settingsNow().closeConfirm }));
  const state = useSyncExternalStore(flow.subscribe, flow.state, flow.state);
  useEffect(() => {
    if (offered === false) flow.back();
  }, [offered, flow]);
  const asked = state.asked;
  const dialog = (
    <Confirm
      open={asked !== null}
      title={asked ? (asked.share === 1 ? t('positions.closeAsk.all', { coin: coinWord(asked.coin) }) : t('positions.closeAsk.share', { percent: String(asked.share * 100), coin: coinWord(asked.coin) })) : ''}
      act={t('positions.close')}
      backFirst
      onClose={flow.back}
      onAct={flow.act}
    >
      <p>{t('positions.closeAsk.note')}</p>
    </Confirm>
  );
  return { ask: flow.ask, dialog, going: state.going > 0, failed: state.failed, closed: state.closed };
}
