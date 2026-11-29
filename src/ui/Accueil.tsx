import { useApp } from '../app/contexte';
import { Logo } from './composants';

export function Accueil() {
  const { partie, allerA, prefs, majPrefs, fichiers, enLigne } = useApp();
  return (
    <div className="ecran" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Logo />
      <div className="doux centre" style={{ fontSize: 22 }}>
        Écoute, devine l’époque, construis ta frise.
      </div>
      <div className="colonne" style={{ width: 'min(100%, 460px)', marginTop: 16 }}>
        {partie && (
          <button className="btn principal geant" onClick={() => allerA('jeu')}>
            Reprendre la partie
          </button>
        )}
        <button className={`btn ${partie ? 'secondaire' : 'principal geant'}`} onClick={() => allerA('miseEnPlace')}>
          Nouvelle partie
        </button>
        <button className="btn" onClick={() => allerA('musique')}>
          🎵 Ma musique {fichiers.length > 0 && <span className="doux">({fichiers.length})</span>}
        </button>
        <button className="btn" onClick={() => allerA('regles')}>
          📖 Règles
        </button>
        <button className="btn fantome" onClick={() => majPrefs({ themeNoel: !prefs.themeNoel })}>
          🎄 Thème de Noël : {prefs.themeNoel ? 'activé' : 'désactivé'}
        </button>
      </div>
      {!enLigne && <span className="hors-ligne">Hors ligne : seules les chansons importées sont jouables</span>}
      <div className="doux centre" style={{ fontSize: 15, marginTop: 'auto' }}>
        Fonctionne sans compte · aucune donnée collectée · extraits fournis par iTunes
      </div>
    </div>
  );
}
