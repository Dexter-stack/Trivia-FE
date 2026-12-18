import { describe, expect, it } from 'vitest';
import { echoConfig } from './echo';

describe('echoConfig', () => {
  it('builds a Reverb config with bearer-token channel auth', () => {
    const cfg = echoConfig('tok', {
      VITE_API_URL: 'https://api.example.com/',
      VITE_REVERB_HOST: 'ws.example.com',
      VITE_REVERB_PORT: '443',
      VITE_REVERB_KEY: 'key123',
      VITE_REVERB_SCHEME: 'https',
    });
    expect(cfg).toMatchObject({
      broadcaster: 'reverb',
      key: 'key123',
      wsHost: 'ws.example.com',
      wsPort: 443,
      wssPort: 443,
      forceTLS: true,
      enabledTransports: ['ws', 'wss'],
      authEndpoint: 'https://api.example.com/api/broadcasting/auth',
      bearerToken: 'tok',
    });
  });

  it('works over plain ws for local dev', () => {
    const cfg = echoConfig('t', { VITE_API_URL: 'http://localhost:8000', VITE_REVERB_HOST: 'localhost', VITE_REVERB_PORT: '8080', VITE_REVERB_SCHEME: 'http' });
    expect(cfg).toMatchObject({ forceTLS: false, wsPort: 8080 });
  });

  it('reads the key from VITE_REVERB_APP_KEY (backend name) before VITE_REVERB_KEY', () => {
    expect(echoConfig('t', { VITE_REVERB_APP_KEY: 'app', VITE_REVERB_KEY: 'old' }).key).toBe('app');
    expect(echoConfig('t', { VITE_REVERB_KEY: 'old' }).key).toBe('old');
  });
});
