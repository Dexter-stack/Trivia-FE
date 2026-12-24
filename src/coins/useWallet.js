import { useCallback, useEffect, useState } from 'react';
import { isAccountRequired } from '../api/client';
import { getToken } from '../api/token';

/**
 * The player's coins, loaded once. status: loading | ready | signup (no
 * token, or a guest: coins need an account) | error | off (no loader given).
 */
export function useWallet(load) {
  const [state, setState] = useState(() => ({
    status: !load ? 'off' : getToken() ? 'loading' : 'signup',
    wallet: null,
  }));

  useEffect(() => {
    if (state.status !== 'loading') return undefined;
    let live = true;
    load()
      .then((wallet) => live && setState({ status: 'ready', wallet }))
      .catch((err) => {
        if (!live) return;
        const signup = isAccountRequired(err) || err?.status === 401;
        setState({ status: signup ? 'signup' : 'error', wallet: null });
      });
    return () => {
      live = false;
    };
  }, [load, state.status]);

  // The server's balance after a purchase, or a price it says has changed.
  const setCoins = useCallback(
    (coins) => setState((s) => (s.wallet ? { ...s, wallet: { ...s.wallet, coins } } : s)),
    [],
  );
  const setPrice = useCallback(
    (key, price) =>
      setState((s) => (s.wallet ? { ...s, wallet: { ...s.wallet, prices: { ...s.wallet.prices, [key]: price } } } : s)),
    [],
  );

  return { ...state, setCoins, setPrice };
}
