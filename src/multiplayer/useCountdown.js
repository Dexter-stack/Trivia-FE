import { useEffect, useState } from 'react';

/**
 * Milliseconds left until a server deadline.
 * @param {number} endsAt       deadline, server clock (ms)
 * @param {number} clockOffset  server time minus client time (ms)
 */
export function useCountdown(endsAt, clockOffset = 0, tickMs = 250) {
  const compute = () => Math.max(0, endsAt - (Date.now() + clockOffset));
  const [left, setLeft] = useState(compute);

  useEffect(() => {
    setLeft(compute());
    const id = setInterval(() => {
      const next = compute();
      setLeft(next);
      if (next === 0) clearInterval(id);
    }, tickMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, clockOffset, tickMs]);

  return left;
}
