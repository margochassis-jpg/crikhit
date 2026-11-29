import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { bibliotheque, surConnexion } from '../audio';
import { chansonPerso, type FichierAudio } from '../audio/bibliotheque';
import { construireCatalogue } from '../data/catalogue';
import { appliquer, type Action } from '../game/moteur';
import { majMemoire } from '../game/tirage';
import type { Catalogue, EtatJeu } from '../game/types';
import { Ctx } from './ctx';
import { TYPES_PARTIE, type TypePartie } from './typesPartie';
import * as S from './stockage';

export type Ecran = 'accueil' | 'miseEnPlace' | 'jeu' | 'musique' | 'regles';

interface Contexte {
  ecran: Ecran;
  allerA: (e: Ecran) => void;
  catalogue: Catalogue;
  fichiers: FichierAudio[];
  /** Identifiants des chansons disposant d'un fichier importé. */
  locales: Set<string>;
  rechargerFichiers: () => Promise<void>;
  partie: EtatJeu | null;
  demarrer: (e: EtatJeu) => void;
  jouer: (a: Action) => void;
  quitter: () => void;
  enLigne: boolean;
  prefs: S.Preferences;
  majPrefs: (p: Partial<S.Preferences>) => void;
  typePartie: TypePartie;
  nouvellePartieDeType: (t: TypePartie) => void;
}


export function useApp(): Contexte {
  const c = useContext(Ctx) as Contexte | null;
  if (!c) throw new Error('useApp hors du fournisseur');
  return c;
}

export function FournisseurApp({ children }: { children: ReactNode }) {
  const [partie, setPartie] = useState<EtatJeu | null>(() => S.chargerPartie());
  const [ecran, setEcran] = useState<Ecran>(() => (S.chargerPartie() ? 'jeu' : 'accueil'));
  const [fichiers, setFichiers] = useState<FichierAudio[]>([]);
  const [pret, setPret] = useState(false);
  const [enLigne, setEnLigne] = useState(true);
  const [prefs, setPrefs] = useState(S.chargerPrefs);
  const [typePartie, setTypePartie] = useState<TypePartie>(TYPES_PARTIE[0]);
  const nouvellePartieDeType = useCallback((t: TypePartie) => {
    setTypePartie(t);
    setEcran('miseEnPlace');
  }, []);

  const rechargerFichiers = useCallback(async () => {
    try {
      setFichiers(await bibliotheque.lister());
    } catch {
      setFichiers([]);
    }
  }, []);

  useEffect(() => {
    rechargerFichiers().finally(() => setPret(true));
    return surConnexion(setEnLigne);
  }, [rechargerFichiers]);

  const catalogue = useMemo(
    () => construireCatalogue(fichiers.filter((f) => f.chansonId.startsWith('perso-')).map(chansonPerso)),
    [fichiers],
  );
  const locales = useMemo(() => new Set(fichiers.map((f) => f.chansonId)), [fichiers]);

  // Le catalogue est lu via une référence pour que jouer() reste stable.
  const refCatalogue = useRef(catalogue);
  refCatalogue.current = catalogue;

  const jouer = useCallback((a: Action) => {
    setPartie((e) => {
      if (!e) return e;
      const n = appliquer(e, a, refCatalogue.current);
      if (n !== e) S.sauverPartie(n);
      return n;
    });
  }, []);

  const demarrer = useCallback((e: EtatJeu) => {
    S.sauverPartie(e);
    setPartie(e);
    setEcran('jeu');
  }, []);

  const quitter = useCallback(() => {
    setPartie((e) => {
      if (e) S.sauverMemoire(majMemoire(S.chargerMemoire(), e.utilisees, Object.keys(refCatalogue.current)));
      S.sauverPartie(null);
      return null;
    });
    setEcran('accueil');
  }, []);

  const majPrefs = useCallback((p: Partial<S.Preferences>) => {
    setPrefs((v) => {
      const n = { ...v, ...p };
      S.sauverPrefs(n);
      return n;
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('noel', prefs.themeNoel);
  }, [prefs.themeNoel]);

  if (!pret) return null;
  return (
    <Ctx.Provider
      value={{ ecran, allerA: setEcran, catalogue, fichiers, locales, rechargerFichiers, partie, demarrer, jouer, quitter, enLigne, prefs, majPrefs, typePartie, nouvellePartieDeType }}
    >
      {children}
    </Ctx.Provider>
  );
}
