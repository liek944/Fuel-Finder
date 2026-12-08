import { describe, it, expect } from 'vitest';
import { offlineStorage } from '../offlineStorage';

describe('offlineStorage IndexedDB guard', () => {
  it('imports without throwing or emitting unhandled rejections when indexedDB is undefined', () => {
    expect(typeof indexedDB).toBe('undefined');
    expect(offlineStorage).toBeDefined();
  });

  it('rejects cleanly when a DB operation is called without indexedDB', async () => {
    await expect(offlineStorage.getOfflineStations()).rejects.toThrow(
      'IndexedDB is not available in this environment'
    );
  });
});
