import { lecteur } from '../audio';
import type { EtatLecteur } from '../audio/lecteur';
import { useApp } from '../app/contexte';
import { joueurActif } from '../game/moteur';
import type { EtatJeu } from '../game/types';
import type { Prise } from './composants';

// Éléments partagés par l'écran de jeu classique et l'écran partagé (mode table).

export function Message() {
  const { partie } = useApp();
  const m = partie?.manche?.message;
  return m ? (
    <div className="message-discret" key={m + partie?.manche?.chansonId}>
      {m}
    </div>
  ) : null;
}

export function Controles({ audio }: { audio: EtatLecteur }) {
  const enLecture = audio.statut === 'lecture';
  return (
    <div className="ligne" style={{ justifyContent: 'center', flexWrap: 'nowrap' }}>
      <div className={`ondes${enLecture ? '' : ' arret'}`} aria-hidden>
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="lecteur">
        <button
          className="btn rond secondaire"
          style={{ width: 68, height: 68, fontSize: 28 }}
          onClick={() => (enLecture ? lecteur.pause() : void lecteur.jouer())}
          aria-label={enLecture ? 'Pause' : 'Lecture'}
        >
          {enLecture ? '❚❚' : '▶'}
        </button>
        <div className="progression" role="progressbar" aria-valuenow={Math.round(audio.progression * 100)}>
          <div style={{ width: `${audio.progression * 100}%` }} />
        </div>
        <button className="btn fantome" onClick={() => void lecteur.reecouter()}>
          ↺ Réécouter
        </button>
      </div>
    </div>
  );
}

export function prisesManche(e: EtatJeu): Prise[] {
  const m = e.manche!;
  const nom = (id: string) => e.joueurs.find((j) => j.id === id)!;
  const actif = joueurActif(e);
  return [
    ...(m.position !== null ? [{ position: m.position, couleur: actif.couleur, nom: actif.nom }] : []),
    ...m.contestations.map((c) => ({ position: c.position, couleur: nom(c.joueurId).couleur, nom: nom(c.joueurId).nom })),
  ];
}
