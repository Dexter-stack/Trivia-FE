import { describe, expect, it, vi } from 'vitest';
import { submitReport, trackShare } from './reports';
import * as client from './client';

vi.mock('./client', () => ({ apiRequest: vi.fn() }));

describe('reports and share taps', () => {
  it('sends the round a report is about, with the note trimmed', async () => {
    client.apiRequest.mockResolvedValue({ data: { received: true, already_reported: false } });
    await submitReport({ mode: 'room', code: 'ABC123', number: 2 }, 'typo', '  Spelling  ');
    expect(client.apiRequest).toHaveBeenLastCalledWith('/api/reports', {
      method: 'POST',
      body: { mode: 'room', code: 'ABC123', number: 2, reason: 'typo', note: 'Spelling' },
    });
    expect(await submitReport({ mode: 'solo', gameId: 'g1', number: 1 }, 'other')).toEqual({ alreadyReported: false });
    expect(client.apiRequest.mock.lastCall[1].body).toEqual({ mode: 'solo', game_id: 'g1', number: 1, reason: 'other' });
  });

  it('counts a share tap without ever failing', async () => {
    client.apiRequest.mockRejectedValue(new Error('offline'));
    expect(() => trackShare('daily')).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();
    expect(client.apiRequest).toHaveBeenLastCalledWith('/api/events/share', { method: 'POST', body: { kind: 'daily' } });
  });
});
