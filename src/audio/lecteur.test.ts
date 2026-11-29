import { describe, expect, it, vi } from 'vitest';
import type { Chanson } from '../game/types';
import type { FichierAudio } from './bibliotheque';
import type { Extrait } from './itunes';
import { Lecteur, type Dependances, type ElementAudio } from './lecteur';

class FauxAudio implements ElementAudio {
  src = '';
  currentTime = 0;
  duration = 30;
  paused = true;
  muted = false;
  preload = '';
  joue = vi.fn(async () => {
    this.paused = false;
  });
  ecouteurs = new Map<string, (() => void)[]>();
  play() {
    return this.joue();
  }
  pause() {
    this.paused = true;
  }
  load() {}
  addEventListener(t: string, f: () => void) {
    this.ecouteurs.set(t, [...(this.ecouteurs.get(t) ?? []), f]);
  }
  emettre(t: string) {
    for (const f of this.ecouteurs.get(t) ?? []) f();
  }
}

const chanson = (o: Partial<Chanson> = {}): Chanson => ({ id: 'c1', titre: 'T', artiste: 'A', annee: 1990, trackId: 11, tags: [], ...o });

function monter(o: { fichier?: Partial<FichierAudio> | null; extraits?: Record<number, Extrait | null>; enLigne?: boolean } = {}) {
  const audio = new FauxAudio();
  const recuperer = vi.fn(async (ids: number[]) => new Map(ids.map((id) => [id, o.extraits?.[id] ?? null])));
  const oublier = vi.fn();
  const d: Dependances = {
    creerAudio: () => audio,
    extraits: { recuperer, oublier },
    fichierPour: async () =>
      o.fichier ? ({ blob: new Blob(), debut: 0, duree: 30, ...o.fichier } as FichierAudio) : null,
    creerUrlObjet: () => 'blob:local',
    revoquerUrlObjet: vi.fn(),
    enLigne: () => o.enLigne ?? true,
  };
  return { lecteur: new Lecteur(d), audio, recuperer, oublier };
}

const ext = (n: number): Extrait => ({ previewUrl: `https://audio/${n}.m4a`, pochette: null });

describe('Lecteur', () => {
  it('débloque l’audio au premier appui (iOS)', async () => {
    const { lecteur, audio } = monter();
    await lecteur.debloquer();
    await lecteur.debloquer();
    expect(audio.joue).toHaveBeenCalledTimes(1);
    expect(audio.muted).toBe(false);
  });

  it('joue l’extrait iTunes', async () => {
    const { lecteur, audio } = monter({ extraits: { 11: ext(11) } });
    expect(await lecteur.charger(chanson())).toBe('pret');
    expect(audio.src).toBe('https://audio/11.m4a');
    await lecteur.jouer();
    expect(lecteur.etat.statut).toBe('lecture');
  });

  it('se rabat sur Deezer quand la chanson n’a pas de trackId iTunes', async () => {
    const { lecteur, audio, recuperer } = monter();
    const dz = { recuperer: vi.fn(async (ids: number[]) => new Map(ids.map((id) => [id, { previewUrl: `https://dz/${id}.mp3`, pochette: null }]))), oublier: vi.fn() };
    (lecteur as unknown as { d: Dependances }).d.deezer = dz;
    expect(await lecteur.charger(chanson({ id: 'c2', trackId: null, deezerId: 77 }))).toBe('pret');
    expect(audio.src).toBe('https://dz/77.mp3');
    expect(recuperer).not.toHaveBeenCalled();
    expect(dz.recuperer).toHaveBeenCalledWith([77]);
  });

  it('préfère le fichier importé et respecte départ et durée', async () => {
    const { lecteur, audio, recuperer } = monter({ fichier: { debut: 40, duree: 30 }, extraits: { 11: ext(11) } });
    await lecteur.charger(chanson());
    expect(audio.src).toBe('blob:local');
    expect(recuperer).not.toHaveBeenCalled();
    audio.duration = 200;
    await lecteur.jouer();
    expect(audio.currentTime).toBe(40);
    audio.currentTime = 55;
    audio.emettre('timeupdate');
    expect(lecteur.etat.progression).toBeCloseTo(0.5);
    audio.currentTime = 70;
    audio.emettre('timeupdate');
    expect(lecteur.etat.statut).toBe('fini');
    expect(audio.paused).toBe(true);
  });

  it('réécouter repart du point de départ', async () => {
    const { lecteur, audio } = monter({ fichier: { debut: 12, duree: 'complet' } });
    await lecteur.charger(chanson());
    await lecteur.jouer();
    audio.currentTime = 50;
    await lecteur.reecouter();
    expect(audio.currentTime).toBe(12);
  });

  it('extrait introuvable → indisponible', async () => {
    const { lecteur } = monter({ extraits: {} });
    expect(await lecteur.charger(chanson())).toBe('indisponible');
    expect(await monter().lecteur.charger(chanson({ trackId: null }))).toBe('indisponible');
  });

  it('erreur de lecture : relance une fois avec une URL fraîche, puis indisponible', async () => {
    const { lecteur, audio, oublier, recuperer } = monter({ extraits: { 11: ext(11) } });
    await lecteur.charger(chanson());
    audio.emettre('error');
    await vi.waitFor(() => expect(recuperer).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(lecteur.etat.statut).toBe('pret'));
    expect(oublier).toHaveBeenCalledWith(11);
    audio.emettre('error');
    await vi.waitFor(() => expect(lecteur.etat.statut).toBe('indisponible'));
  });

  it('hors ligne sans fichier importé → hors-ligne', async () => {
    const { lecteur } = monter({ enLigne: false, extraits: { 11: ext(11) } });
    expect(await lecteur.charger(chanson())).toBe('hors-ligne');
  });

  it('hors ligne avec fichier importé → jouable', async () => {
    const { lecteur } = monter({ enLigne: false, fichier: {} });
    expect(await lecteur.charger(chanson())).toBe('pret');
  });

  it('précharge les 3 prochaines en un appel et signale les introuvables', async () => {
    const { lecteur, recuperer } = monter({ extraits: { 1: ext(1), 2: ext(2) } });
    const prochaines = [chanson({ id: 'a', trackId: 1 }), chanson({ id: 'b', trackId: 2 }), chanson({ id: 'c', trackId: 3 })];
    expect(await lecteur.precharger(prochaines)).toEqual(['c']);
    expect(recuperer.mock.calls[0][0]).toEqual([1, 2, 3]);
    recuperer.mockClear();
    expect(await lecteur.charger(prochaines[0])).toBe('pret');
    expect(recuperer).not.toHaveBeenCalled(); // déjà préchargée
  });
});
