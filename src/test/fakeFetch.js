import { vi } from 'vitest';

/** A fetch stub returning one JSON response. */
export function jsonResponse(status, body) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(body === undefined ? '' : JSON.stringify(body)),
  });
}
