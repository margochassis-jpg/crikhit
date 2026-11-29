import { useState } from 'react';
import { useApp } from '../app/contexte';
import { ContenuRegles } from './Regles';

export function Menu({ onFermer }: { onFermer: () => void }) {
  const { partie, jouer, quitter, prefs, majPrefs } = useApp();
  const [vue, setVue] = useState<'menu' | 'regles' | 'quitter'>('menu');
  const peutAnnuler = (partie?.annulation.length ?? 0) > 0;
  const table = partie?.joueurs.some((j) => j.cote);

  return (
    <div className="voile" onClick={onFermer}>
      <div className="panneau colonne defile" onClick={(e) => e.stopPropagation()}>
        {vue === 'menu' && (
          <>
            <h2>Menu</h2>
            <button className="btn" onClick={() => setVue('regles')}>
              📖 Règles
            </button>
            <button
              className="btn"
              disabled={!peutAnnuler}
              onClick={() => {
                jouer({ type: 'ANNULER' });
                onFermer();
              }}
            >
              ↶ Annuler la dernière action
            </button>
            <button className="btn" onClick={() => majPrefs({ themeNoel: !prefs.themeNoel })}>
              🎄 Thème de Noël : {prefs.themeNoel ? 'activé' : 'désactivé'}
            </button>
            {table && (
              <button className="btn" onClick={() => majPrefs({ modeTable: !prefs.modeTable })}>
                🔄 Écran tourné vers l’équipe : {prefs.modeTable ? 'oui' : 'non'}
              </button>
            )}
            <button className="btn danger" onClick={() => setVue('quitter')}>
              Quitter la partie
            </button>
            <button className="btn principal" onClick={onFermer}>
              Reprendre
            </button>
          </>
        )}
        {vue === 'regles' && (
          <>
            <ContenuRegles />
            <button className="btn principal" onClick={() => setVue('menu')}>
              Retour
            </button>
          </>
        )}
        {vue === 'quitter' && (
          <>
            <h2>Quitter la partie ?</h2>
            <p>La partie en cours sera perdue.</p>
            <div className="ligne">
              <button className="btn fantome" onClick={() => setVue('menu')}>
                Non, continuer
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  onFermer();
                  quitter();
                }}
              >
                Oui, quitter
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
