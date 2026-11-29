import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { lecteur } from '../audio';
import type { EtatLecteur } from '../audio/lecteur';
import { useApp } from '../app/contexte';
import { COUT_ACHAT, COUT_CONTESTER, COUT_PASSER } from '../game/jetons';
import {
  anneeValide,
  contestatairesPossibles,
  coteActif,
  coteOppose,
  estCoop,
  friseActive,
  jetonsEnJeu,
  joueurActif,
  nombreCartes,
  peutAcheter,
  peutPasser,
  positionsLibres,
  validationEnAttente,
} from '../game/moteur';
import { prochaines } from '../game/tirage';
import type { Cote, EtatJeu, Joueur } from '../game/types';
import {
  Bandeau,
  Carte,
  CarteAGlisser,
  Confettis,
  Frise,
  Jetons,
  Miroir,
  Oriente,
  PaveNumerique,
  useAntiVeille,
  type Prise,
} from './composants';
import { Fin } from './Fin';
import { Menu } from './Menu';

function useLecteur(): EtatLecteur {
  const [etat, setEtat] = useState(lecteur.etat);
  useEffect(() => lecteur.abonner(setEtat), []);
  return etat;
}

export function Jeu() {
  const { partie, catalogue, jouer, enLigne, prefs } = useApp();
  const audio = useLecteur();
  const [menu, setMenu] = useState(false);
  useAntiVeille(!!partie && partie.phase !== 'fin');

  const chansonId = partie?.manche?.chansonId ?? null;
  const phase = partie?.phase;

  // Charge la chanson du tour (sans lancer le son : il faut un appui).
  useEffect(() => {
    if (!chansonId || !catalogue[chansonId]) return;
    if (phase === 'intro' || phase === 'ecoute') void lecteur.charger(catalogue[chansonId]);
  }, [chansonId, phase, catalogue]);

  // Préchargement des 3 prochaines chansons ; les introuvables sortent de la pioche.
  const pioche = partie?.pioche;
  useEffect(() => {
    if (!pioche) return;
    const suivantes = prochaines(pioche, 3).map((id) => catalogue[id]).filter(Boolean);
    let annule = false;
    void lecteur.precharger(suivantes).then((introuvables) => {
      if (!annule && introuvables.length) jouer({ type: 'RETIRER_DE_PIOCHE', ids: introuvables });
    });
    return () => {
      annule = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chansonId, enLigne]);

  // Extrait introuvable ou en erreur : autre chanson, sans pénalité.
  useEffect(() => {
    if (audio.statut === 'indisponible' && audio.chansonId && audio.chansonId === chansonId && (phase === 'intro' || phase === 'ecoute')) {
      jouer({ type: 'INDISPONIBLE', chansonId: audio.chansonId });
    }
  }, [audio.statut, audio.chansonId, chansonId, phase, jouer]);

  // Plus de son une fois la partie finie.
  useEffect(() => {
    if (phase === 'fin') lecteur.arreter();
  }, [phase]);

  if (!partie) return null;
  if (partie.phase === 'fin') return <Fin />;

  const table = prefs.modeTable && partie.joueurs.some((j) => j.cote);
  const cote: Cote = !table ? 'bas' : partie.phase === 'contestation' ? coteContestataires(partie) : coteActif(partie);
  const reveler = partie.phase === 'revelation' || partie.phase === 'resultat';

  const corps = (
    <>
      {reveler && table ? (
        <Miroir>{(c) => <Revelation compact cote={c} />}</Miroir>
      ) : (
        <div className="ecran">
          {/* Mode table : scores retournés sur le bord opposé, bandeau normal près de l'équipe concernée. */}
          {table ? <BandeauOppose /> : <EnTete onMenu={() => setMenu(true)} enLigne={enLigne} />}
          {partie.phase === 'intro' && <Intro audio={audio} />}
          {partie.phase === 'ecoute' && <Ecoute audio={audio} />}
          {partie.phase === 'annee' && <SaisieAnnee />}
          {partie.phase === 'contestation' && <Contestation />}
          {reveler && <Revelation />}
          {table && <EnTete onMenu={() => setMenu(true)} enLigne={enLigne} />}
        </div>
      )}
      {reveler && table && (
        <button className="btn rond fantome" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', zIndex: 5 }} onClick={() => setMenu(true)} aria-label="Menu">
          ☰
        </button>
      )}
    </>
  );

  return (
    <>
      {table ? <Oriente cote={cote}>{corps}</Oriente> : corps}
      {menu && <Menu onFermer={() => setMenu(false)} />}
    </>
  );
}

/** Côté où se trouvent les contestataires possibles (mode table). */
function coteContestataires(e: EtatJeu): Cote {
  const c = contestatairesPossibles(e)[0]?.cote;
  return c ?? coteOppose(coteActif(e));
}

// ---------------------------------------------------------------------------

function EnTete({ onMenu, enLigne }: { onMenu: () => void; enLigne: boolean }) {
  const { partie } = useApp();
  const e = partie!;
  const coop = estCoop(e);
  return (
    <div className="ligne" style={{ flexWrap: 'nowrap' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        {coop ? (
          <div className="puce-joueur actif" style={{ '--couleur': 'var(--or)' } as CSSProperties}>
            <span className="pastille">{e.friseCommune.length}</span>
            <span>
              Équipe · {e.reglages.scoreMaximal ? 'score max' : `objectif ${e.reglages.cartesPourGagner}`}
            </span>
            <Jetons n={e.jetonsEquipe} />
          </div>
        ) : (
          <Bandeau joueurs={e.joueurs} actifId={joueurActif(e).id} jetonsVisibles={jetonsEnJeu(e)} cartes={(j) => nombreCartes(e, j.id)} />
        )}
      </div>
      {!enLigne && <span className="hors-ligne">Hors ligne</span>}
      <button className="btn rond fantome" onClick={onMenu} aria-label="Menu">
        ☰
      </button>
    </div>
  );
}

/** Mode table : rappel des scores lisible depuis l'autre côté. */
function BandeauOppose() {
  const { partie } = useApp();
  const e = partie!;
  return (
    <div style={{ transform: 'rotate(180deg)', opacity: 0.85, pointerEvents: 'none' }}>
      {!estCoop(e) && (
        <Bandeau joueurs={e.joueurs} actifId={joueurActif(e).id} jetonsVisibles={jetonsEnJeu(e)} cartes={(j) => nombreCartes(e, j.id)} />
      )}
    </div>
  );
}

function Message() {
  const { partie } = useApp();
  const m = partie?.manche?.message;
  return m ? (
    <div className="message-discret" key={m + partie?.manche?.chansonId}>
      {m}
    </div>
  ) : null;
}

// ---------------------------------------------------------------------------
// 1. Au tour de…
// ---------------------------------------------------------------------------
function Intro({ audio }: { audio: EtatLecteur }) {
  const { partie, catalogue, jouer } = useApp();
  const e = partie!;
  const j = joueurActif(e);
  const coop = estCoop(e);
  const achat = e.manche?.achat ? catalogue[e.manche.achat] : null;
  const pret = audio.statut === 'pret' && audio.chansonId === e.manche?.chansonId;

  const ecouter = () => {
    void lecteur.debloquer();
    void lecteur.jouer(); // dans le geste : exigé par Safari iOS
    jouer({ type: 'ECOUTER' });
  };

  return (
    <>
      <div className="espace" />
      <div className="colonne centre" style={{ alignItems: 'center' }}>
        <div className="doux">Tour {e.tour}</div>
        <h1 style={{ color: j.couleur }}>{coop ? `À ${j.nom} d’écouter !` : `Au tour de ${j.nom}`}</h1>
        {!coop && j.niveau !== 'original' && <div className="doux">Niveau {j.niveau === 'pro' ? 'Pro' : 'Expert'}</div>}
        <Message />
        {achat && (
          <div className="colonne" style={{ alignItems: 'center' }}>
            <div className="retourne">
              <div className="retourne-interne">
                <Carte chanson={achat} />
              </div>
            </div>
            <div>Carte achetée et placée dans ta frise !</div>
          </div>
        )}
      </div>
      <Frise ids={friseActive(e)} catalogue={catalogue} surbrillance={e.manche?.achat} />
      <div className="ligne" style={{ justifyContent: 'center' }}>
        {peutAcheter(e) && (
          <button className="btn or" onClick={() => jouer({ type: 'ACHETER' })}>
            Acheter une carte · {COUT_ACHAT} ●
          </button>
        )}
        {audio.statut === 'hors-ligne' ? (
          <>
            <span className="hors-ligne">Pas de connexion pour cette chanson</span>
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
      <div className="espace" />
    </>
  );
}

// ---------------------------------------------------------------------------
// 2-3. Écoute et placement
// ---------------------------------------------------------------------------
function Controles({ audio }: { audio: EtatLecteur }) {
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

function Ecoute({ audio }: { audio: EtatLecteur }) {
  const { partie, catalogue, jouer } = useApp();
  const e = partie!;
  const [choisi, setChoisi] = useState<number | null>(null);
  useEffect(() => setChoisi(null), [e.manche?.chansonId]);
  const coop = estCoop(e);

  return (
    <>
      <Message />
      <Controles audio={audio} />
      <div className="espace" />
      <div className="centre">
        <h3>Où places-tu cette chanson ?</h3>
      </div>
      {choisi === null && <CarteAGlisser onChoisir={setChoisi} />}
      <Frise ids={friseActive(e)} catalogue={catalogue} placement choisi={choisi} onChoisir={setChoisi} />
      <div className="ligne" style={{ justifyContent: 'center' }}>
        {peutPasser(e) && (
          <button className="btn fantome" onClick={() => jouer({ type: 'PASSER' })}>
            Passer · {COUT_PASSER} {coop ? 'jeton d’équipe' : '●'}
          </button>
        )}
        <button className="btn principal geant" disabled={choisi === null} onClick={() => choisi !== null && jouer({ type: 'PLACER', position: choisi })}>
          Valider l’emplacement
        </button>
      </div>
      <div className="espace" />
    </>
  );
}

// ---------------------------------------------------------------------------
// Expert : année exacte
// ---------------------------------------------------------------------------
function SaisieAnnee() {
  const { partie, jouer } = useApp();
  const [v, setV] = useState('');
  const annee = Number(v);
  return (
    <>
      <div className="espace" />
      <div className="colonne centre" style={{ alignItems: 'center' }}>
        <h2>En quelle année ?</h2>
        <div className="doux">{joueurActif(partie!).nom}, niveau Expert : l’année exacte est exigée.</div>
        <PaveNumerique valeur={v} onChange={setV} />
        <button className="btn principal geant" disabled={v.length !== 4 || !anneeValide(annee)} onClick={() => jouer({ type: 'SAISIR_ANNEE', annee })}>
          Valider {v.length === 4 ? v : ''}
        </button>
      </div>
      <div className="espace" />
    </>
  );
}

// ---------------------------------------------------------------------------
// 4. Contestation
// ---------------------------------------------------------------------------
function prisesManche(e: EtatJeu): Prise[] {
  const m = e.manche!;
  const nom = (id: string) => e.joueurs.find((j) => j.id === id)!;
  const actif = joueurActif(e);
  return [
    ...(m.position !== null ? [{ position: m.position, couleur: actif.couleur, nom: actif.nom }] : []),
    ...m.contestations.map((c) => ({ position: c.position, couleur: nom(c.joueurId).couleur, nom: nom(c.joueurId).nom })),
  ];
}

function Contestation() {
  const { partie, catalogue, jouer } = useApp();
  const e = partie!;
  const [qui, setQui] = useState<Joueur | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [annee, setAnnee] = useState('');
  const possibles = contestatairesPossibles(e);
  const libres = positionsLibres(e);
  const actif = joueurActif(e);

  const annuler = () => {
    setQui(null);
    setPosition(null);
    setAnnee('');
  };
  const confirmer = () => {
    if (!qui || position === null) return;
    jouer({ type: 'CONTESTER', joueurId: qui.id, position, annee: qui.niveau === 'expert' ? Number(annee) : null });
    annuler();
  };

  if (qui) {
    const expert = qui.niveau === 'expert';
    return (
      <>
        <div className="centre colonne" style={{ alignItems: 'center' }}>
          <h2 style={{ color: qui.couleur }}>{qui.nom} conteste</h2>
          <div className="doux">Choisis un autre emplacement sur la frise de {actif.nom} (mise : {COUT_CONTESTER} jeton).</div>
        </div>
        <Frise
          ids={friseActive(e)}
          catalogue={catalogue}
          placement
          choisi={position}
          onChoisir={(p) => libres.includes(p) && setPosition(p)}
          prises={prisesManche(e)}
        />
        {expert && position !== null && <PaveNumerique valeur={annee} onChange={setAnnee} />}
        <div className="ligne" style={{ justifyContent: 'center' }}>
          <button className="btn fantome" onClick={annuler}>
            Annuler
          </button>
          <button
            className="btn principal geant"
            disabled={position === null || (expert && (annee.length !== 4 || !anneeValide(Number(annee))))}
            onClick={confirmer}
          >
            Contester · {COUT_CONTESTER} ●
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="espace" />
      <div className="centre colonne" style={{ alignItems: 'center' }}>
        <h1>Quelqu’un conteste ?</h1>
        <div className="doux">
          {actif.nom} a placé la chanson. Un adversaire peut miser {COUT_CONTESTER} jeton sur un autre emplacement.
        </div>
      </div>
      <Frise ids={friseActive(e)} catalogue={catalogue} placement prises={prisesManche(e)} />
      <div className="ligne" style={{ justifyContent: 'center' }}>
        {possibles.map((j) => (
          <button key={j.id} className="btn" style={{ background: j.couleur, color: '#111' }} onClick={() => setQui(j)}>
            {j.nom} conteste · <Jetons n={j.jetons} />
          </button>
        ))}
      </div>
      <div className="ligne" style={{ justifyContent: 'center' }}>
        <button className="btn principal geant" onClick={() => jouer({ type: 'REVELER' })}>
          {e.manche!.contestations.length ? 'Personne d’autre · Révéler' : 'Personne · Révéler'}
        </button>
      </div>
      <div className="espace" />
    </>
  );
}

// ---------------------------------------------------------------------------
// 5. Révélation, validation de la tablée, résultat
// ---------------------------------------------------------------------------
function Revelation({ compact, cote }: { compact?: boolean; cote?: Cote }) {
  const { partie, catalogue, jouer } = useApp();
  const e = partie!;
  const m = e.manche!;
  const chanson = catalogue[m.chansonId];
  const attente = validationEnAttente(e, catalogue);
  const r = m.resultat;
  const joueur = (id: string) => e.joueurs.find((j) => j.id === id)!;
  const actif = joueurActif(e);
  const succes = r && r.issue.type !== 'defaussee';
  const pochette = useMemo(() => lecteur.pochette, [m.chansonId]); // eslint-disable-line react-hooks/exhaustive-deps

  const issue = !r
    ? null
    : r.issue.type === 'gardee'
      ? { titre: 'Bien joué !', texte: estCoop(e) ? 'La carte rejoint la frise commune.' : `La carte reste dans la frise de ${actif.nom}.`, couleur: 'var(--vert)' }
      : r.issue.type === 'volee'
        ? { titre: `Volée par ${joueur(r.issue.joueurId).nom} !`, texte: 'Elle file dans sa frise, au bon endroit.', couleur: joueur(r.issue.joueurId).couleur }
        : { titre: 'Raté…', texte: estCoop(e) ? 'Carte défaussée, un jeton d’équipe perdu.' : 'Carte défaussée.', couleur: 'var(--rouge)' };

  const details: string[] = [];
  if (r?.jetonGagne) details.push(`${actif.nom} gagne un jeton.`);
  if (r?.jetonRendu) details.push(`${joueur(r.jetonRendu).nom} récupère son jeton misé.`);
  if (m.anneeProposee !== null) details.push(`Année proposée : ${m.anneeProposee}.`);
  if (r && r.issue.type !== 'volee' && m.contestations.length) details.push('Les jetons misés sont perdus.');

  const boutons = attente ? (
    <div className="colonne" style={{ alignItems: 'center' }}>
      <div className="centre" style={{ fontWeight: 800, fontSize: compact ? 20 : 26 }}>
        <span style={{ color: joueur(attente).couleur }}>{joueur(attente).nom}</span> avait annoncé l’artiste et le titre ?
      </div>
      <div className="ligne" style={{ justifyContent: 'center' }}>
        <button className="btn secondaire" onClick={() => jouer({ type: 'VALIDER_NOM', joueurId: attente, trouve: true })}>
          ✓ Artiste et titre trouvés
        </button>
        <button className="btn fantome" onClick={() => jouer({ type: 'VALIDER_NOM', joueurId: attente, trouve: false })}>
          ✗ Pas trouvés
        </button>
      </div>
    </div>
  ) : (
    <button className="btn principal geant" onClick={() => jouer({ type: 'SUIVANT' })}>
      {e.fin ? 'Voir les résultats 🏆' : 'Joueur suivant →'}
    </button>
  );

  const carte = (
    <div className="retourne" key={m.chansonId}>
      <div className="retourne-interne">
        <Carte chanson={chanson} grande={!compact} pochette={pochette} />
      </div>
    </div>
  );

  const texte = issue && (
    <div className={`colonne centre ${succes ? 'rebond' : 'secousse'}`} style={{ alignItems: 'center', gap: 4 }}>
      <h2 style={{ color: issue.couleur }}>{issue.titre}</h2>
      <div>{issue.texte}</div>
      {details.map((d) => (
        <div key={d} className="doux">
          {d}
        </div>
      ))}
    </div>
  );

  if (compact) {
    return (
      <>
        {cote === 'bas' && <Confettis declencheur={succes ? m.chansonId : null} />}
        <div className="ligne" style={{ flexWrap: 'nowrap', gap: 20, maxWidth: '100%' }}>
          {carte}
          <div className="colonne" style={{ minWidth: 0, maxWidth: 520 }}>
            {pochette && <img src={pochette} alt="" style={{ width: 84, height: 84, borderRadius: 12 }} />}
            {texte ?? <h2>C’était…</h2>}
            {boutons}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Confettis declencheur={succes ? m.chansonId : null} />
      <div className="espace" />
      <div className="ligne" style={{ justifyContent: 'center', gap: 32 }}>
        {carte}
        <div className="colonne" style={{ alignItems: 'center', maxWidth: 480 }}>
          {texte ?? <h2>C’était…</h2>}
          {boutons}
        </div>
      </div>
      {r && <Frise ids={friseActive(e)} catalogue={catalogue} surbrillance={r.issue.type === 'gardee' ? m.chansonId : null} />}
      <div className="espace" />
    </>
  );
}
