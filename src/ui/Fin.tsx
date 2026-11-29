import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useApp } from '../app/contexte';
import { lancerRevanche } from '../app/partie';
import { chargerMemoire, chargerRecord, sauverMemoire, sauverRecord } from '../app/stockage';
import { classement, estCoop } from '../game/moteur';
import { majMemoire } from '../game/tirage';
import { Confettis, Frise } from './composants';

export function Fin() {
  const { partie, catalogue, locales, enLigne, demarrer, quitter } = useApp();
  const e = partie!;
  const coop = estCoop(e);
  const score = e.friseCommune.length;
  const [ancienRecord] = useState(chargerRecord);

  // Mémoire inter-parties et record coopératif, une seule fois.
  useEffect(() => {
    sauverMemoire(majMemoire(chargerMemoire(), e.utilisees, Object.keys(catalogue)));
    if (coop && e.reglages.scoreMaximal && score > chargerRecord()) sauverRecord(score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rang = useMemo(() => classement(e), [e]);
  const gagnant = e.joueurs.find((j) => j.id === e.fin?.gagnantId);
  const fete = e.fin?.motif === 'victoire' || (coop && e.reglages.scoreMaximal) || e.fin?.motif === 'pioche-vide';

  let titre: string;
  if (coop) {
    if (e.reglages.scoreMaximal) titre = score > ancienRecord ? `Nouveau record : ${score} cartes !` : `${score} cartes`;
    else titre = e.fin?.motif === 'victoire' ? 'Victoire collective !' : 'Plus de jetons… perdu !';
  } else titre = gagnant ? `${gagnant.nom} gagne !` : 'Fin de partie';

  return (
    <div className="ecran defile">
      <Confettis declencheur={fete ? 'fin' : null} nombre={120} />
      <div className="colonne centre" style={{ alignItems: 'center', marginTop: 20 }}>
        <div style={{ fontSize: 80 }} aria-hidden>
          {fete ? '🏆' : '🎧'}
        </div>
        <h1 style={{ color: gagnant?.couleur }}>{titre}</h1>
        {e.fin?.motif === 'pioche-vide' && <div className="doux">Plus aucune chanson disponible avec ces filtres.</div>}
        {coop && e.reglages.scoreMaximal && <div className="doux">Record précédent : {ancienRecord} cartes</div>}
      </div>

      {coop ? (
        <Frise ids={e.friseCommune} catalogue={catalogue} />
      ) : (
        <div className="colonne" style={{ width: 'min(100%, 760px)', alignSelf: 'center' }}>
          {rang.map((j, i) => (
            <div key={j.id} className="panneau ligne" style={{ '--couleur': j.couleur, flexWrap: 'nowrap' } as CSSProperties}>
              <span style={{ fontSize: 34, fontWeight: 900, width: 50 }}>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`}</span>
              <span className="pastille">{j.frise.length}</span>
              <strong style={{ flex: 1, fontSize: 26 }}>{j.nom}</strong>
              <span className="doux">{j.frise.length} cartes</span>
            </div>
          ))}
        </div>
      )}

      <div className="ligne" style={{ justifyContent: 'center', marginBottom: 20 }}>
        <button className="btn fantome" onClick={quitter}>
          Accueil
        </button>
        <button className="btn principal geant" onClick={() => demarrer(lancerRevanche(e, catalogue, locales, enLigne))}>
          Revanche !
        </button>
      </div>
    </div>
  );
}
