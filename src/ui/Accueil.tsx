import { useApp } from '../app/contexte';
import { TYPES_PARTIE } from '../app/typesPartie';
import { Logo } from './composants';

export function Accueil() {
  const { partie, allerA, prefs, majPrefs, fichiers, enLigne, nouvellePartieDeType } = useApp();
  return (
    <div className="ecran" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Logo />
      <div className="doux centre" style={{ fontSize: 22 }}>
        Écoute, devine l’époque, construis ta frise.
      </div>
      <div className="colonne" style={{ width: 'min(100%, 760px)', marginTop: 12 }}>
        {partie && (
          <button className="btn principal geant" onClick={() => allerA('jeu')}>
            Reprendre la partie
          </button>
        )}
        {partie && <div className="doux centre">ou choisir un catalogue pour une nouvelle partie :</div>}
        <div className="grille-catalogues">
          {TYPES_PARTIE.map((t) => (
            <button key={t.id} className={`btn ${partie ? 'secondaire' : 'principal'}`} onClick={() => nouvellePartieDeType(t)}>
              <span className="titre-type">
                {t.icone} {t.titre}
              </span>
              <span className="sous-titre">{t.sousTitre}</span>
            </button>
          ))}
        </div>
        <div className="ligne" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => allerA('musique')}>
            🎵 Ma musique {fichiers.length > 0 && <span className="doux">({fichiers.length})</span>}
          </button>
          <button className="btn" onClick={() => allerA('regles')}>
            📖 Règles
          </button>
          <button className="btn fantome" onClick={() => majPrefs({ themeNoel: !prefs.themeNoel })}>
            🎄 Noël : {prefs.themeNoel ? 'oui' : 'non'}
          </button>
        </div>
      </div>
      {!enLigne && <span className="hors-ligne">Hors ligne : seules les chansons importées sont jouables</span>}
      <div className="doux centre" style={{ fontSize: 15, marginTop: 'auto' }}>
        Fonctionne sans compte · aucune donnée collectée · extraits fournis par iTunes et Deezer
      </div>
    </div>
  );
}
