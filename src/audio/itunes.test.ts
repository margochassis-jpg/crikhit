import { describe, expect, it, vi } from 'vitest';
import { ServiceExtraits, grandePochette, transportAuto, urlLookup, type Transport } from './itunes';

const memoire = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

const reponse = (ids: number[]) => ({
  results: ids.map((trackId) => ({ trackId, previewUrl: `https://audio/${trackId}.m4a`, artworkUrl100: `https://img/${trackId}/100x100bb.jpg` })),
});

describe('ServiceExtraits', () => {
  it('construit l’URL de lookup pour la Belgique', () => {
    expect(urlLookup([1, 2])).toBe('https://itunes.apple.com/lookup?id=1,2&country=BE&entity=song');
    expect(grandePochette('https://img/x/100x100bb.jpg')).toBe('https://img/x/600x600bb.jpg');
  });

  it('récupère plusieurs extraits en un seul appel, puis depuis le cache', async () => {
    const transport = vi.fn<Transport>(async () => reponse([1, 2, 3]));
    const s = new ServiceExtraits(transport, memoire());
    const r = await s.recuperer([1, 2, 3]);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(r.get(2)?.previewUrl).toBe('https://audio/2.m4a');
    expect(r.get(2)?.pochette).toBe('https://img/2/600x600bb.jpg');
    await s.recupererUn(2);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('renvoie null pour un extrait introuvable', async () => {
    const s = new ServiceExtraits(async () => reponse([1]), memoire());
    const r = await s.recuperer([1, 99]);
    expect(r.get(99)).toBeNull();
  });

  it('ne double pas les appels simultanés', async () => {
    const transport = vi.fn<Transport>(async () => reponse([5]));
    const s = new ServiceExtraits(transport, memoire());
    await Promise.all([s.recupererUn(5), s.recupererUn(5)]);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('persiste le cache et le fait expirer', async () => {
    const stock = memoire();
    let t = 0;
    await new ServiceExtraits(async () => reponse([7]), stock, () => t).recupererUn(7);
    const transport = vi.fn<Transport>(async () => reponse([7]));
    const s2 = new ServiceExtraits(transport, stock, () => t);
    await s2.recupererUn(7);
    expect(transport).not.toHaveBeenCalled();
    t = 4 * 24 * 3600 * 1000;
    await s2.recupererUn(7);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('propage une erreur réseau (≠ extrait introuvable)', async () => {
    const s = new ServiceExtraits(async () => Promise.reject(new Error('hors ligne')), memoire());
    await expect(s.recupererUn(1)).rejects.toThrow('hors ligne');
  });
});

describe('transportAuto', () => {
  it('bascule en JSONP si fetch échoue (CORS) et s’en souvient', async () => {
    const principal = vi.fn<Transport>(async () => Promise.reject(new TypeError('CORS')));
    const secours = vi.fn<Transport>(async () => reponse([1]));
    const t = transportAuto(principal, secours);
    await t('u1');
    await t('u2');
    expect(principal).toHaveBeenCalledTimes(1);
    expect(secours).toHaveBeenCalledTimes(2);
  });
});
