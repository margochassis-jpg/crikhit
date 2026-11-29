import { describe, expect, it, vi } from 'vitest';
import { expiration, ServiceDeezer, urlPiste } from './deezer';

describe('extraits Deezer', () => {
  it('lit l’expiration des URL signées', () => {
    expect(expiration('https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=1795987772~acl=/x')).toBe(1795987772000);
    expect(expiration('https://exemple/x.mp3')).toBeNull();
  });

  it('demande la piste en JSONP et garde l’extrait jusqu’à son expiration', async () => {
    let t = 1_000_000_000_000;
    const transport = vi.fn(async (url: string) => {
      expect(url).toBe(urlPiste(5));
      return { id: 5, preview: `https://dz/5.mp3?hdnea=exp=${t / 1000 + 600}~`, album: { cover_big: 'https://img/5.jpg' } };
    });
    const s = new ServiceDeezer(transport, () => t);
    expect((await s.recuperer([5])).get(5)?.pochette).toBe('https://img/5.jpg');
    await s.recuperer([5]);
    expect(transport).toHaveBeenCalledTimes(1);
    t += 600_000; // au-delà de l’expiration (moins la marge)
    await s.recuperer([5]);
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('renvoie null pour une piste introuvable ou illisible', async () => {
    const s = new ServiceDeezer(async (url) => (url.includes('/1?') ? { error: { code: 800 } } : { id: 2, preview: '', readable: false }));
    const r = await s.recuperer([1, 2]);
    expect(r.get(1)).toBeNull();
    expect(r.get(2)).toBeNull();
  });
});
