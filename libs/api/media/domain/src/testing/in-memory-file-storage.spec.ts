import { FakeClock } from '@shelvio/api/clock/testing';
import { InMemoryFileStorage } from './in-memory-file-storage';

describe('InMemoryFileStorage', () => {
  it('lists the objects written before a given time, by its clock', async () => {
    const clock = new FakeClock('2026-12-01T10:00:00Z');
    const storage = new InMemoryFileStorage(clock);
    await storage.put('old.webp', new Uint8Array([1]), 'image/webp');
    clock.advance(60_000);
    await storage.put('new.webp', new Uint8Array([2]), 'image/webp');

    expect(await storage.list(new Date('2026-12-01T10:01:00Z'))).toEqual(['old.webp']);
    expect((await storage.list(new Date('2026-12-01T10:01:01Z'))).sort()).toEqual([
      'new.webp',
      'old.webp',
    ]);

    await storage.delete('old.webp');
    expect(await storage.list(new Date('2026-12-01T10:01:01Z'))).toEqual(['new.webp']);
  });
});
