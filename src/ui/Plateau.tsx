/**
 * Écran partagé (mode table, compétitif) : l'iPad est posé à plat entre deux camps.
 * - Chaque moitié appartient à un côté de la table et reste toujours à l'endroit pour lui :
 *   noms, jetons, cartes et frise de l'équipe de ce côté.
 * - Au centre, la platine (vinyle qui tourne pendant l'écoute) et les boutons de la phase,
 *   tournés vers le camp qui doit agir.
 * - Pendant une contestation, la moitié des adversaires affiche la frise de l'équipe active
 *   pour qu'ils y choisissent leur emplacement depuis leur place.
 * La révélation reste affichée en miroir (écran Révélation), lisible des deux côtés.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { lecteur } from '../audio';
import type { EtatLecteur } from '../audio/lecteur';
import { useApp } from '../app/contexte';
import { COUT_ACHAT, COUT_CONTESTER, COUT_PASSER } from '../game/jetons';
import {
  anneeValide,
  contestatairesPossibles,
  coteActif,
  coteOppose,
  jetonsEnJeu,
  joueurActif,
  peutAcheter,
  peutPasser,
  positionsLibres,
} from '../game/moteur';
import type { Cote, EtatJeu, Joueur } from '../game/types';
import { Frise, Jetons, PaveNumerique } from './composants';
import { Controles, Message, prisesManche } from './jeuCommun';

interface Contestant {
  qui: Joueur;
  position: number | null;
  annee: string;
}

export function Plateau({ audio, onMenu }: { audio: EtatLecteur; onMenu: () => void }) {
  const { partie, jouer } = useApp();
  const e = partie!;
  const phase = e.phase;
  const actif = joueurActif(e);
  const coteJeu = coteActif(e);

  // Emplacement choisi par l'équipe active (écoute) et contestation en cours.
  const [choisi, setChoisi] = useState<number | null>(null);
  const [conteste, setConteste] = useState<Contestant | null>(null);
  useEffect(() => {
    setChoisi(null);
    setConteste(null);
  }, [e.manche?.chansonId, phase]);

  const possibles = phase === 'contestation' ? contestatairesPossibles(e) : [];
  const coteAdverse = possibles[0]?.cote ?? coteOppose(coteJeu);
  // Le centre se tourne vers le camp qui doit agir.
  const coteCentre: Cote = phase === 'contestation' ? coteAdverse : coteJeu;

  const libres = phase === 'contestation' ? positionsLibres(e) : [];
  const zone = (cote: Cote) => (
    <ZoneCamp
      cote={cote}
      choisi={choisi}
      onChoisir={phase === 'ecoute' && cote === coteJeu ? setChoisi : undefined}
      conteste={phase === 'contestation' && cote === coteAdverse ? conteste : null}
      onContester={(p) => conteste && libres.includes(p) && setConteste({ ...conteste, position: p })}
    />
  );

  return (
    <div className="plateau">
      <div className="camp haut">{zone('haut')}</div>
      <div className={`platine-zone ${coteCentre}`}>
        <Centre
          audio={audio}
          choisi={choisi}
          conteste={conteste}
          setConteste={setConteste}
          onValider={() => choisi !== null && jouer({ type: 'PLACER', position: choisi })}
        />
        <button className="btn rond fantome menu-plateau" onClick={onMenu} aria-label="Menu">
          ☰
        </button>
      </div>
      <div className="camp bas">{zone('bas')}</div>
      {/* Rappel discret de qui joue, sur le bord du camp actif */}
      <div className={`fil-tour ${coteJeu}`} style={{ '--couleur': actif.couleur } as CSSProperties} aria-hidden />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Une moitié : le camp d'un côté de la table
// ---------------------------------------------------------------------------
function ZoneCamp({
  cote,
  choisi,
  onChoisir,
  conteste,
  onContester,
}: {
  cote: Cote;
  choisi: number | null;
  onChoisir?: (p: number) => void;
  conteste: Contestant | null;
  onContester: (p: number) => void;
}) {
  const { partie, catalogue } = useApp();
  const e = partie!;
  const actif = joueurActif(e);
  const equipes = e.joueurs.filter((j) => (j.cote ?? 'bas') === cote);
  const contestation = e.phase === 'contestation';

  // Frise montrée de ce côté :
  // - pendant la contestation, côté adversaires : la frise de l'équipe active (pour y miser) ;
  // - sinon la frise de l'équipe active si elle est de ce côté, ou de la prochaine équipe de ce côté.
  let frise: { joueur: Joueur; ids: string[]; placement: boolean; enContestation: boolean } | null = null;
  if (contestation && cote !== (actif.cote ?? 'bas')) {
    frise = { joueur: actif, ids: actif.frise, placement: true, enContestation: true };
  } else {
    const j = equipes.find((x) => x.id === actif.id) ?? prochaineDuCamp(e, equipes);
    if (j) {
      const estActif = j.id === actif.id;
      frise = { joueur: j, ids: j.frise, placement: estActif && (e.phase === 'ecoute' || contestation), enContestation: false };
    }
  }

  return (
    <>
      <div className="camp-entete">
        {equipes.map((j) => (
          <div
            key={j.id}
            className={`puce-joueur${j.id === actif.id ? ' actif' : ''}`}
            style={{ '--couleur': j.couleur } as CSSProperties}
          >
            <span className="pastille">{j.frise.length}</span>
            <span>{j.nom}</span>
            {jetonsEnJeu(e) && <Jetons n={j.jetons} />}
          </div>
        ))}
        {frise && frise.joueur.cote !== cote && (
          <span className="doux">
            Frise de <b style={{ color: frise.joueur.couleur }}>{frise.joueur.nom}</b>
          </span>
        )}
      </div>
      {frise && (
        <Frise
          ids={frise.ids}
          catalogue={catalogue}
          placement={frise.placement}
          choisi={frise.enContestation ? (conteste?.position ?? null) : frise.joueur.id === actif.id ? choisi : null}
          onChoisir={frise.enContestation ? (conteste ? onContester : undefined) : onChoisir}
          prises={contestation ? prisesManche(e) : []}
        />
      )}
    </>
  );
}

/** Prochaine équipe de ce camp à jouer (ordre du tour). */
function prochaineDuCamp(e: EtatJeu, equipes: Joueur[]): Joueur | undefined {
  if (!equipes.length) return undefined;
  const n = e.joueurs.length;
  for (let k = 1; k <= n; k++) {
    const j = e.joueurs[(e.actif + k) % n];
    if (equipes.some((x) => x.id === j.id)) return j;
  }
  return equipes[0];
}

// ---------------------------------------------------------------------------
// Centre : platine et actions de la phase, tournés vers le camp qui agit
// ---------------------------------------------------------------------------
function Centre({
  audio,
  choisi,
  conteste,
  setConteste,
  onValider,
}: {
  audio: EtatLecteur;
  choisi: number | null;
  conteste: Contestant | null;
  setConteste: (c: Contestant | null) => void;
  onValider: () => void;
}) {
  const { partie, catalogue, jouer } = useApp();
  const e = partie!;
  const j = joueurActif(e);
  const enLecture = audio.statut === 'lecture';

  let titre: ReactNode = null;
  let corps: ReactNode = null;

  if (e.phase === 'intro') {
    const pret = audio.statut === 'pret' && audio.chansonId === e.manche?.chansonId;
    const achat = e.manche?.achat ? catalogue[e.manche.achat] : null;
    const ecouter = () => {
      void lecteur.debloquer();
      void lecteur.jouer(); // dans le geste : exigé par Safari iOS
      jouer({ type: 'ECOUTER' });
    };
    titre = (
      <>
        <div className="doux">Tour {e.tour}{j.niveau !== 'original' ? ` · niveau ${j.niveau === 'pro' ? 'Pro' : 'Expert'}` : ''}</div>
        <h2 style={{ color: j.couleur }}>Au tour de {j.nom}</h2>
        <Message />
        {achat && <div className="doux">Carte achetée : {achat.titre} ({achat.annee}) rejoint ta frise.</div>}
      </>
    );
    corps = (
      <div className="ligne" style={{ justifyContent: 'center' }}>
        {peutAcheter(e) && (
          <button className="btn or" onClick={() => jouer({ type: 'ACHETER' })}>
            Acheter · {COUT_ACHAT} ●
          </button>
        )}
        {audio.statut === 'hors-ligne' ? (
          <>
            <span className="hors-ligne">Pas de connexion</span>
            <button className="btn secondaire" onClick={() => void lecteur.charger(catalogue[e.manche!.chansonId])}>
              Réessayer
            </button>
            <button className="btn fantome" onClick={() => jouer({ type: 'INDISPONIBLE', chansonId: e.manche!.chansonId })}>
              Autre chanson
            </button>
          </>
        ) : (
          <button className="btn principal geant" disabled={!pret} onClick={ecouter}>
            {pret ? '▶ Écouter' : 'Chargement…'}
          </button>
        )}
      </div>
    );
  } else if (e.phase === 'ecoute') {
    titre = (
      <>
        <Message />
        <div className="consigne">
          <b style={{ color: j.couleur }}>{j.nom}</b> : touche l’emplacement de la chanson dans ta frise
        </div>
      </>
    );
    corps = (
      <>
        <Controles audio={audio} />
        <div className="ligne" style={{ justifyContent: 'center' }}>
          {peutPasser(e) && (
            <button className="btn fantome" onClick={() => jouer({ type: 'PASSER' })}>
              Passer · {COUT_PASSER} ●
            </button>
          )}
          <button className="btn principal" disabled={choisi === null} onClick={onValider}>
            Valider l’emplacement
          </button>
        </div>
      </>
    );
  } else if (e.phase === 'annee') {
    corps = <SaisieAnneeCentre />;
  } else if (e.phase === 'contestation') {
    const possibles = contestatairesPossibles(e);
    if (conteste) {
      const expert = conteste.qui.niveau === 'expert';
      const ok = conteste.position !== null && (!expert || (conteste.annee.length === 4 && anneeValide(Number(conteste.annee))));
      titre = (
        <div className="consigne">
          <b style={{ color: conteste.qui.couleur }}>{conteste.qui.nom}</b> conteste : touche un autre emplacement sur la frise de{' '}
          <b style={{ color: j.couleur }}>{j.nom}</b>, de votre côté.
        </div>
      );
      corps = (
        <>
          {expert && conteste.position !== null && (
            <PaveNumerique valeur={conteste.annee} onChange={(annee) => setConteste({ ...conteste, annee })} />
          )}
          <div className="ligne" style={{ justifyContent: 'center' }}>
            <button className="btn fantome" onClick={() => setConteste(null)}>
              Annuler
            </button>
            <button
              className="btn principal"
              disabled={!ok}
              onClick={() => {
                jouer({
                  type: 'CONTESTER',
                  joueurId: conteste.qui.id,
                  position: conteste.position!,
                  annee: expert ? Number(conteste.annee) : null,
                });
                setConteste(null);
              }}
            >
              Contester · {COUT_CONTESTER} ●
            </button>
          </div>
        </>
      );
    } else {
      titre = (
        <>
          <h2>Quelqu’un conteste ?</h2>
          <div className="doux">
            {j.nom} a placé la chanson. Misez {COUT_CONTESTER} jeton sur un autre emplacement.
          </div>
        </>
      );
      corps = (
        <div className="ligne" style={{ justifyContent: 'center' }}>
          {possibles.map((p) => (
            <button
              key={p.id}
              className="btn"
              style={{ background: p.couleur, color: '#111' }}
              onClick={() => setConteste({ qui: p, position: null, annee: '' })}
            >
              {p.nom} conteste
            </button>
          ))}
          <button className="btn principal" onClick={() => jouer({ type: 'REVELER' })}>
            {e.manche!.contestations.length ? 'Personne d’autre · Révéler' : 'Personne · Révéler'}
          </button>
        </div>
      );
    }
  }

  return (
    <div className="platine-contenu">
      <div className={`platine${enLecture ? ' tourne' : ''}`} aria-hidden>
        {e.phase === 'ecoute' && choisi === null ? <span className="platine-point">?</span> : null}
      </div>
      <div className="colonne platine-texte">
        {titre}
        {corps}
      </div>
    </div>
  );
}

function SaisieAnneeCentre() {
  const { partie, jouer } = useApp();
  const [v, setV] = useState('');
  const annee = Number(v);
  return (
    <div className="ligne" style={{ justifyContent: 'center', alignItems: 'center', flexWrap: 'nowrap', gap: 20 }}>
      <div className="colonne" style={{ alignItems: 'center', gap: 6 }}>
        <h3>En quelle année ?</h3>
        <div className="doux">{joueurActif(partie!).nom}, niveau Expert</div>
        <button className="btn principal" disabled={v.length !== 4 || !anneeValide(annee)} onClick={() => jouer({ type: 'SAISIR_ANNEE', annee })}>
          Valider {v.length === 4 ? v : ''}
        </button>
      </div>
      <PaveNumerique valeur={v} onChange={setV} />
    </div>
  );
}

