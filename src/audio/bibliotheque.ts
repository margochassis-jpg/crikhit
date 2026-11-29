/**
 * « Ma musique » : fichiers audio importés, stockés dans IndexedDB sur l'appareil
 * uniquement (jamais envoyés à un serveur).
 */
import type { Chanson } from '../game/types';

export type DureeEcoute = 30 | 60 | 'complet';

export interface FichierAudio {
  id: string;
  /** Chanson du catalogue jouée par ce fichier, ou chanson personnelle (id « perso-… »). */
  chansonId: string;
  titre: string;
  artiste: string;
  annee: number;
  /** Point de départ de la lecture, en secondes. */
  debut: number;
  duree: DureeEcoute;
  francophone: boolean;
  nomFichier: string;
  type: string;
  blob: Blob;
  ajouteLe: number;
}

const BASE = 'crikhit';
const MAGASIN = 'fichiers';

function ouvrir(idb: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(BASE, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MAGASIN)) {
        db.createObjectStore(MAGASIN, { keyPath: 'id' }).createIndex('chansonId', 'chansonId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function requete<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export class Bibliotheque {
  private db: Promise<IDBDatabase>;

  constructor(idb?: IDBFactory) {
    this.db = ouvrir(idb);
  }

  private async magasin(mode: IDBTransactionMode) {
    return (await this.db).transaction(MAGASIN, mode).objectStore(MAGASIN);
  }

  async lister(): Promise<FichierAudio[]> {
    return requete((await this.magasin('readonly')).getAll() as IDBRequest<FichierAudio[]>);
  }

  async enregistrer(f: FichierAudio): Promise<void> {
    await requete((await this.magasin('readwrite')).put(f));
  }

  async supprimer(id: string): Promise<void> {
    await requete((await this.magasin('readwrite')).delete(id));
  }

  async pourChanson(chansonId: string): Promise<FichierAudio | null> {
    const idx = (await this.magasin('readonly')).index('chansonId');
    return ((await requete(idx.get(chansonId))) as FichierAudio | undefined) ?? null;
  }

  /** Demande au navigateur de ne pas effacer ces données (Safari peut purger après 7 jours sans visite). */
  static async demanderPersistance(): Promise<boolean> {
    try {
      return (await navigator.storage?.persist?.()) ?? false;
    } catch {
      return false;
    }
  }
}

/** Chanson de jeu correspondant à un fichier personnel sans équivalent dans le catalogue. */
export function chansonPerso(f: FichierAudio): Chanson {
  return {
    id: f.chansonId,
    titre: f.titre,
    artiste: f.artiste,
    annee: f.annee,
    trackId: null,
    tags: ['perso', f.francophone ? 'fr' : 'int'],
  };
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Cherche la chanson du catalogue qui correspond au fichier importé (titre + artiste). */
export function trouverDansCatalogue(titre: string, artiste: string, catalogue: Chanson[]): Chanson | null {
  const t = norm(titre);
  const a = norm(artiste);
  if (!t) return null;
  return (
    catalogue.find((c) => norm(c.titre) === t && (!a || norm(c.artiste).includes(a) || a.includes(norm(c.artiste).split(' ')[0]))) ??
    null
  );
}
