/**
 * Lecteur audio de Crik'Hit.
 * - Safari iOS exige un geste utilisateur : débloquer() est appelé au premier appui,
 *   et jouer() est toujours déclenché par un appui (bouton « Écouter »).
 * - Source : fichier importé (IndexedDB) s'il existe, sinon extrait iTunes, sinon extrait Deezer.
 * - Point de départ et durée d'écoute (30 s, 60 s, complet) pour les fichiers importés.
 * - Préchargement des prochaines chansons (URL d'extrait + données audio).
 * - Extrait introuvable ou en erreur → statut « indisponible » (le jeu tire une autre chanson).
 */
import type { Chanson } from '../game/types';
import type { DureeEcoute, FichierAudio } from './bibliotheque';
import type { Extrait } from './itunes';

/** Sous-ensemble de HTMLAudioElement utilisé (remplaçable dans les tests). */
export interface ElementAudio {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  muted: boolean;
  preload: string;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  addEventListener(type: string, f: () => void): void;
}

export interface SourceAudio {
  url: string;
  debut: number;
  /** Durée d'écoute en secondes, ou null pour le morceau complet. */
  duree: number | null;
  pochette: string | null;
  origine: 'fichier' | 'itunes' | 'deezer';
  /** Libère l'URL d'objet (fichier importé). */
  liberer?: () => void;
}

export type Statut = 'vide' | 'chargement' | 'pret' | 'lecture' | 'pause' | 'fini' | 'indisponible' | 'hors-ligne';

export interface EtatLecteur {
  statut: Statut;
  /** Chanson à laquelle se rapporte ce statut. */
  chansonId: string | null;
  /** Avancement 0..1 dans la fenêtre d'écoute. */
  progression: number;
  /** Secondes écoulées dans la fenêtre d'écoute. */
  ecoule: number;
  /** Longueur de la fenêtre d'écoute (secondes), si connue. */
  longueur: number | null;
}

export interface SourceExtraits {
  recuperer(ids: number[]): Promise<Map<number, Extrait | null>>;
  oublier(id: number): void;
}

export interface Dependances {
  creerAudio: () => ElementAudio;
  extraits: SourceExtraits;
  /** Seconde source (Deezer) pour les chansons sans trackId iTunes. */
  deezer?: SourceExtraits;
  fichierPour: (chansonId: string) => Promise<FichierAudio | null>;
  creerUrlObjet: (b: Blob) => string;
  revoquerUrlObjet: (u: string) => void;
  /** Télécharge les données audio pour un démarrage sans délai (peut échouer : on lira en flux). */
  precharger?: (url: string) => Promise<Blob>;
  enLigne: () => boolean;
}

// WAV silencieux très court, pour débloquer l'audio sur iOS.
const SILENCE =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQQAAAAAAA==';

export function dureeEnSecondes(d: DureeEcoute): number | null {
  return d === 'complet' ? null : d;
}

export class Lecteur {
  private audio: ElementAudio;
  private debloque = false;
  private source: SourceAudio | null = null;
  private chanson: Chanson | null = null;
  private relances = 0;
  private prechargees = new Map<string, Promise<SourceAudio | null>>();
  private abonnes = new Set<(e: EtatLecteur) => void>();
  etat: EtatLecteur = { statut: 'vide', chansonId: null, progression: 0, ecoule: 0, longueur: null };

  constructor(private d: Dependances) {
    this.audio = d.creerAudio();
    this.audio.preload = 'auto';
    this.audio.addEventListener('timeupdate', () => this.surTemps());
    this.audio.addEventListener('ended', () => this.majEtat({ statut: 'fini', progression: 1 }));
    this.audio.addEventListener('error', () => void this.surErreur());
    this.audio.addEventListener('playing', () => this.majEtat({ statut: 'lecture' }));
    this.audio.addEventListener('loadedmetadata', () => this.majEtat({ longueur: this.longueur() }));
  }

  /** Pochette de l'extrait en cours (iTunes), si connue. */
  get pochette(): string | null {
    return this.source?.pochette ?? null;
  }

  abonner(f: (e: EtatLecteur) => void): () => void {
    this.abonnes.add(f);
    f(this.etat);
    return () => {
      this.abonnes.delete(f);
    };
  }

  private majEtat(p: Partial<EtatLecteur>) {
    this.etat = { ...this.etat, ...p };
    for (const f of this.abonnes) f(this.etat);
  }

  /** À appeler dans le gestionnaire du tout premier appui de la partie. */
  async debloquer(): Promise<void> {
    if (this.debloque) return;
    this.debloque = true;
    // Une chanson est déjà chargée : son lancement par l'appui suffit à débloquer l'audio.
    if (this.source) return;
    try {
      this.audio.muted = true;
      this.audio.src = SILENCE;
      await this.audio.play();
      this.audio.pause();
    } catch {
      /* certains navigateurs n'en ont pas besoin */
    } finally {
      this.audio.muted = false;
    }
  }

  /** Résout la source d'une chanson : fichier importé d'abord, sinon extrait iTunes. */
  async resoudre(chanson: Chanson): Promise<SourceAudio | null> {
    const f = await this.d.fichierPour(chanson.id).catch(() => null);
    if (f) {
      const url = this.d.creerUrlObjet(f.blob);
      return {
        url,
        debut: Math.max(0, f.debut),
        duree: dureeEnSecondes(f.duree),
        pochette: null,
        origine: 'fichier',
        liberer: () => this.d.revoquerUrlObjet(url),
      };
    }
    const distante = this.sourceDistante(chanson);
    if (!distante) return null;
    if (!this.d.enLigne()) throw new ErreurHorsLigne();
    const e = (await distante.service.recuperer([distante.id])).get(distante.id);
    if (!e) return null;
    return { url: e.previewUrl, debut: 0, duree: null, pochette: e.pochette, origine: distante.origine };
  }

  /** Extrait en ligne d'une chanson : iTunes en priorité, sinon Deezer. */
  private sourceDistante(c: Chanson): { service: SourceExtraits; id: number; origine: 'itunes' | 'deezer' } | null {
    if (c.trackId !== null) return { service: this.d.extraits, id: c.trackId, origine: 'itunes' };
    if (c.deezerId && this.d.deezer) return { service: this.d.deezer, id: c.deezerId, origine: 'deezer' };
    return null;
  }

  /**
   * Précharge les prochaines chansons en arrière-plan (URL d'extrait en un seul appel,
   * puis données audio). Renvoie les identifiants introuvables, à retirer de la pioche.
   */
  async precharger(chansons: Chanson[]): Promise<string[]> {
    const ids = chansons.map((c) => c.trackId).filter((x): x is number => x !== null);
    if (ids.length && this.d.enLigne()) await this.d.extraits.recuperer(ids).catch(() => undefined);
    // Les extraits Deezer sont résolus un par un dans preparer().
    const introuvables: string[] = [];
    await Promise.all(
      chansons.map(async (c) => {
        if (!this.prechargees.has(c.id)) this.prechargees.set(c.id, this.preparer(c));
        const s = await this.prechargees.get(c.id)!.catch(() => undefined);
        if (s === null) introuvables.push(c.id);
      }),
    );
    // Oublie les préchargements qui ne sont plus dans la liste.
    const garder = new Set(chansons.map((c) => c.id));
    if (this.chanson) garder.add(this.chanson.id);
    for (const [id, p] of this.prechargees) {
      if (!garder.has(id)) {
        this.prechargees.delete(id);
        p.then((s) => s?.liberer?.()).catch(() => undefined);
      }
    }
    return introuvables;
  }

  private async preparer(c: Chanson): Promise<SourceAudio | null> {
    const s = await this.resoudre(c);
    if (!s || s.origine === 'fichier' || !this.d.precharger) return s;
    try {
      const blob = await this.d.precharger(s.url);
      const url = this.d.creerUrlObjet(blob);
      return { ...s, url, liberer: () => this.d.revoquerUrlObjet(url) };
    } catch {
      return s; // CORS ou réseau : lecture en flux depuis l'URL d'origine
    }
  }

  /** Prépare la chanson à jouer (sans lancer le son). */
  async charger(chanson: Chanson): Promise<Statut> {
    if (this.chanson?.id === chanson.id && this.source) return this.etat.statut;
    this.arreter();
    this.chanson = chanson;
    this.relances = 0;
    this.majEtat({ statut: 'chargement', chansonId: chanson.id, progression: 0, ecoule: 0, longueur: null });
    let s: SourceAudio | null;
    try {
      s = await (this.prechargees.get(chanson.id) ?? this.resoudre(chanson));
      this.prechargees.delete(chanson.id);
    } catch (e) {
      this.prechargees.delete(chanson.id);
      this.majEtat({ statut: e instanceof ErreurHorsLigne ? 'hors-ligne' : 'indisponible' });
      return this.etat.statut;
    }
    if (this.chanson?.id !== chanson.id) {
      s?.liberer?.();
      return this.etat.statut;
    }
    if (!s) {
      this.majEtat({ statut: 'indisponible' });
      return 'indisponible';
    }
    this.source = s;
    this.audio.src = s.url;
    this.audio.load();
    this.majEtat({ statut: 'pret', longueur: s.duree });
    return 'pret';
  }

  /** Lance ou reprend la lecture. Doit être appelé depuis un appui. */
  async jouer(): Promise<void> {
    if (!this.source) return;
    if (this.etat.statut === 'fini' || this.etat.statut === 'pret') this.audio.currentTime = this.source.debut;
    try {
      await this.audio.play();
      this.majEtat({ statut: 'lecture' });
    } catch {
      this.majEtat({ statut: 'pause' });
    }
  }

  pause() {
    this.audio.pause();
    if (this.source) this.majEtat({ statut: 'pause' });
  }

  async reecouter(): Promise<void> {
    if (!this.source) return;
    this.audio.currentTime = this.source.debut;
    this.majEtat({ progression: 0, ecoule: 0 });
    await this.jouer();
  }

  arreter() {
    this.audio.pause();
    this.source?.liberer?.();
    this.source = null;
    this.chanson = null;
    this.majEtat({ statut: 'vide', chansonId: null, progression: 0, ecoule: 0, longueur: null });
  }

  private longueur(): number | null {
    if (!this.source) return null;
    const total = Number.isFinite(this.audio.duration) ? this.audio.duration - this.source.debut : null;
    if (this.source.duree === null) return total;
    return total === null ? this.source.duree : Math.min(this.source.duree, total);
  }

  private surTemps() {
    if (!this.source) return;
    const ecoule = Math.max(0, this.audio.currentTime - this.source.debut);
    const longueur = this.longueur();
    if (this.source.duree !== null && ecoule >= this.source.duree) {
      this.audio.pause();
      this.majEtat({ statut: 'fini', progression: 1, ecoule: this.source.duree, longueur });
      return;
    }
    this.majEtat({ ecoule, longueur, progression: longueur ? Math.min(1, ecoule / longueur) : 0 });
  }

  /** Erreur de lecture : une relance avec une URL d'extrait fraîche, puis « indisponible ». */
  private async surErreur() {
    const c = this.chanson;
    if (!c || !this.source || this.source.url === SILENCE) return;
    if (!this.d.enLigne() && this.source.origine !== 'fichier') {
      this.majEtat({ statut: 'hors-ligne' });
      return;
    }
    const distante = this.sourceDistante(c);
    if (this.source.origine !== 'fichier' && distante && this.relances === 0) {
      this.relances++;
      distante.service.oublier(distante.id);
      this.source = null;
      const s = await this.resoudre(c).catch(() => null);
      if (s && this.chanson?.id === c.id) {
        this.source = s;
        this.audio.src = s.url;
        this.audio.load();
        this.majEtat({ statut: 'pret' });
        return;
      }
    }
    this.majEtat({ statut: 'indisponible' });
  }
}

export class ErreurHorsLigne extends Error {
  constructor() {
    super('Pas de connexion');
  }
}
