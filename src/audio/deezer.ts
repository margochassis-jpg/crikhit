/**
 * Extraits Deezer (30 s), seconde source quand iTunes n'a pas la chanson.
 * - L'API Deezer n'autorise pas les appels directs depuis une page web (pas d'en-tête CORS) :
 *   on passe par JSONP (`output=jsonp`). Les fichiers MP3 d'extrait, eux, sont servis avec CORS.
 * - Les URL d'extrait sont signées et expirent (paramètre `exp=`) : cache mémoire seulement,
 *   jusqu'à un peu avant l'expiration.
 */
import type { Extrait } from './itunes';

interface PisteDeezer {
  id?: number;
  preview?: string;
  readable?: boolean;
  album?: { cover_big?: string };
  error?: unknown;
}

export type TransportDeezer = (url: string) => Promise<PisteDeezer>;

const DELAI_MS = 8000;
const MARGE_MS = 60_000;
const DUREE_PAR_DEFAUT_MS = 10 * 60_000;

export function urlPiste(id: number): string {
  return `https://api.deezer.com/track/${id}?output=jsonp`;
}

/** Instant d'expiration d'une URL d'extrait signée (ms), ou null si absent. */
export function expiration(url: string): number | null {
  const m = /exp=(\d+)/.exec(url);
  return m ? Number(m[1]) * 1000 : null;
}

let compteur = 0;
export const transportJsonpDeezer: TransportDeezer = (url) =>
  new Promise((resolve, reject) => {
    const nom = `__crikhit_dz_${Date.now()}_${compteur++}`;
    const script = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const nettoyer = () => {
      clearTimeout(t);
      delete w[nom];
      script.remove();
    };
    const t = setTimeout(() => {
      nettoyer();
      reject(new Error('Délai JSONP dépassé'));
    }, DELAI_MS);
    w[nom] = (data: PisteDeezer) => {
      nettoyer();
      resolve(data);
    };
    script.onerror = () => {
      nettoyer();
      reject(new Error('Échec JSONP'));
    };
    script.src = `${url}&callback=${nom}`;
    document.head.appendChild(script);
  });

export class ServiceDeezer {
  private cache = new Map<number, Extrait & { expire: number }>();

  constructor(
    private transport: TransportDeezer = transportJsonpDeezer,
    private maintenant: () => number = Date.now,
  ) {}

  oublier(id: number) {
    this.cache.delete(id);
  }

  private async un(id: number): Promise<Extrait | null> {
    const c = this.cache.get(id);
    if (c && c.expire > this.maintenant()) return { previewUrl: c.previewUrl, pochette: c.pochette };
    const p = await this.transport(urlPiste(id));
    if (p.error || !p.preview || p.readable === false) return null;
    const e: Extrait = { previewUrl: p.preview, pochette: p.album?.cover_big ?? null };
    const exp = expiration(p.preview);
    this.cache.set(id, { ...e, expire: exp ? exp - MARGE_MS : this.maintenant() + DUREE_PAR_DEFAUT_MS });
    return e;
  }

  /** Même contrat que ServiceExtraits.recuperer : null = introuvable, erreur réseau propagée. */
  async recuperer(ids: number[]): Promise<Map<number, Extrait | null>> {
    const res = new Map<number, Extrait | null>();
    await Promise.all(ids.map(async (id) => res.set(id, await this.un(id))));
    return res;
  }
}
