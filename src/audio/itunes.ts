/**
 * Récupération des extraits iTunes (30 s) à partir des trackId du catalogue.
 * - fetch d'abord ; si CORS bloque, repli en JSONP (paramètre callback) ;
 * - plusieurs trackId en un seul appel (préchargement des prochaines chansons) ;
 * - cache mémoire + localStorage (les URL d'extraits changent rarement).
 * Seul previewUrl et artworkUrl sont lus : JAMAIS l'année renvoyée par iTunes.
 */

export interface Extrait {
  previewUrl: string;
  pochette: string | null;
}

interface ReponseLookup {
  results: { trackId?: number; previewUrl?: string; artworkUrl100?: string }[];
}

export type Transport = (url: string) => Promise<ReponseLookup>;

const PAYS = 'BE';
const CLE_CACHE = 'crikhit.extraits.v1';
const DUREE_CACHE_MS = 3 * 24 * 3600 * 1000;
const DELAI_MS = 8000;

export function urlLookup(ids: number[]): string {
  return `https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${PAYS}&entity=song`;
}

/** Pochette en grand format (600 px) à partir de l'URL 100 px. */
export function grandePochette(url: string | undefined): string | null {
  return url ? url.replace(/\/\d+x\d+bb\./, '/600x600bb.') : null;
}

export const transportFetch: Transport = async (url) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), DELAI_MS);
  try {
    const rep = await fetch(url, { signal: ctrl.signal });
    if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
    return (await rep.json()) as ReponseLookup;
  } finally {
    clearTimeout(t);
  }
};

let compteurJsonp = 0;
export const transportJsonp: Transport = (url) =>
  new Promise((resolve, reject) => {
    const nom = `__crikhit_jsonp_${Date.now()}_${compteurJsonp++}`;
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
    w[nom] = (data: ReponseLookup) => {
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

/** Essaie fetch puis JSONP ; mémorise le transport qui marche. */
export function transportAuto(principal: Transport = transportFetch, secours: Transport = transportJsonp): Transport {
  let prefereSecours = false;
  return async (url) => {
    if (!prefereSecours) {
      try {
        return await principal(url);
      } catch {
        prefereSecours = true;
      }
    }
    return secours(url);
  };
}

interface Stockage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export class ServiceExtraits {
  private cache = new Map<number, Extrait & { t: number }>();
  private enCours = new Map<number, Promise<Extrait | null>>();

  constructor(
    private transport: Transport = transportAuto(),
    private stockage: Stockage | null = typeof localStorage !== 'undefined' ? localStorage : null,
    private maintenant: () => number = Date.now,
  ) {
    try {
      const brut = this.stockage?.getItem(CLE_CACHE);
      if (brut) for (const [id, e] of Object.entries(JSON.parse(brut))) this.cache.set(Number(id), e as Extrait & { t: number });
    } catch {
      /* cache illisible : ignoré */
    }
  }

  private valide(id: number): Extrait | null {
    const e = this.cache.get(id);
    if (!e || this.maintenant() - e.t > DUREE_CACHE_MS) return null;
    return { previewUrl: e.previewUrl, pochette: e.pochette };
  }

  private sauver() {
    try {
      this.stockage?.setItem(CLE_CACHE, JSON.stringify(Object.fromEntries(this.cache)));
    } catch {
      /* quota dépassé : tant pis */
    }
  }

  /** Oublie un extrait (ex. URL expirée ayant provoqué une erreur de lecture). */
  oublier(id: number) {
    this.cache.delete(id);
    this.sauver();
  }

  /**
   * Récupère plusieurs extraits en un appel. Renvoie null pour les introuvables.
   * Une erreur réseau est propagée (à distinguer d'un extrait introuvable).
   */
  async recuperer(ids: number[]): Promise<Map<number, Extrait | null>> {
    const res = new Map<number, Extrait | null>();
    const manquants: number[] = [];
    for (const id of ids) {
      const v = this.valide(id);
      if (v) res.set(id, v);
      else if (!this.enCours.has(id)) manquants.push(id);
    }
    if (manquants.length) {
      const lot = this.transport(urlLookup(manquants)).then((data) => {
        const trouves = new Map<number, Extrait>();
        for (const r of data.results) {
          if (r.trackId && r.previewUrl) {
            const e = { previewUrl: r.previewUrl, pochette: grandePochette(r.artworkUrl100) };
            trouves.set(r.trackId, e);
            this.cache.set(r.trackId, { ...e, t: this.maintenant() });
          }
        }
        this.sauver();
        return trouves;
      });
      for (const id of manquants) {
        this.enCours.set(
          id,
          lot.then((t) => t.get(id) ?? null).finally(() => this.enCours.delete(id)),
        );
      }
    }
    await Promise.all(
      ids.filter((id) => !res.has(id)).map(async (id) => res.set(id, await (this.enCours.get(id) ?? Promise.resolve(this.valide(id))))),
    );
    return res;
  }

  async recupererUn(id: number): Promise<Extrait | null> {
    return (await this.recuperer([id])).get(id) ?? null;
  }
}
