import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Catalogue, Chanson, Cote, Joueur } from '../game/types';
import { decennie } from '../game/tirage';

// ---------------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------------
export function Logo({ taille }: { taille?: number }) {
  return (
    <span className="logo" style={taille ? { fontSize: taille } : undefined} aria-label="Crik'Hit">
      <span className="vinyle-logo" aria-hidden />
      <span>
        Crik<span className="apostrophe">’</span>
        <span className="hit">Hit</span>
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Cartes
// ---------------------------------------------------------------------------
const TEINTES: Record<number, number> = { 1940: 35, 1950: 200, 1960: 25, 1970: 45, 1980: 300, 1990: 175, 2000: 260, 2010: 340, 2020: 145 };

export function Carte({ chanson, grande, pochette, style }: { chanson: Chanson; grande?: boolean; pochette?: string | null; style?: CSSProperties }) {
  const teinte = TEINTES[decennie(chanson.annee)] ?? 330;
  return (
    <div className={`carte${grande ? ' grande' : ''}`} style={{ '--teinte': teinte, ...style } as CSSProperties}>
      <div className="disque" aria-hidden />
      <div className="annee">{chanson.annee}</div>
      {grande && pochette && <img className="pochette" src={pochette} alt="" />}
      <div className="titre">{chanson.titre}</div>
      <div className="artiste">{chanson.artiste}</div>
    </div>
  );
}

export function CarteMystere({ style, mini }: { style?: CSSProperties; mini?: boolean }) {
  return (
    <div className={`carte mystere${mini ? ' mini' : ''}`} style={style} aria-label="Chanson mystère">
      <span className="point">?</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Frise : défile au doigt ; en placement, chaque intervalle est une large zone.
// ---------------------------------------------------------------------------
export interface Prise {
  position: number;
  couleur: string;
  nom: string;
}

interface PropsFrise {
  ids: string[];
  catalogue: Catalogue;
  placement?: boolean;
  choisi?: number | null;
  onChoisir?: (position: number) => void;
  /** Emplacements déjà pris (joueur actif, contestataires). */
  prises?: Prise[];
  /** Carte à mettre en évidence (nouvellement ajoutée). */
  surbrillance?: string | null;
}

export function Frise({ ids, catalogue, placement, choisi = null, onChoisir, prises = [], surbrillance }: PropsFrise) {
  const ref = useRef<HTMLDivElement>(null);
  const priseA = useMemo(() => new Map(prises.map((p) => [p.position, p])), [prises]);
  const glisser = useGlisser(onChoisir);

  // Recentre la frise sur l'emplacement choisi ou la carte mise en évidence.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cible =
      (choisi !== null && el.querySelector<HTMLElement>(`[data-position="${choisi}"]`)) ||
      (surbrillance && el.querySelector<HTMLElement>(`[data-id="${surbrillance}"]`));
    if (cible) cible.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [choisi, surbrillance, ids.length]);

  const creneau = (p: number) => {
    const prise = priseA.get(p);
    const estChoisi = choisi === p;
    if (!placement) return <span key={`c${p}`} className="creneau" aria-hidden />;
    return (
      <button
        key={`c${p}`}
        data-position={p}
        className={`creneau${estChoisi ? ' choisi' : ''}${prise ? ' pris' : ''}`}
        style={prise ? ({ '--couleur': prise.couleur } as CSSProperties) : undefined}
        disabled={!!prise || !onChoisir}
        onClick={() => onChoisir?.(p)}
        aria-label={libelleCreneau(p, ids, catalogue)}
      >
        {estChoisi ? (
          <div {...glisser}>
            <CarteMystere />
          </div>
        ) : prise ? (
          prise.nom
        ) : (
          '+'
        )}
      </button>
    );
  };

  return (
    <div ref={ref} className={`frise${placement ? ' placement' : ''}`}>
      {ids.length === 0 && !placement && <span className="vide">Frise vide</span>}
      {creneau(0)}
      {ids.map((id, i) => (
        <FragmentCarte key={id} id={id} catalogue={catalogue} surbrillance={surbrillance === id}>
          {creneau(i + 1)}
        </FragmentCarte>
      ))}
    </div>
  );
}

function FragmentCarte({ id, catalogue, surbrillance, children }: { id: string; catalogue: Catalogue; surbrillance: boolean; children: ReactNode }) {
  const c = catalogue[id];
  return (
    <>
      <div data-id={id} className={surbrillance ? 'rebond' : undefined}>
        {c ? <Carte chanson={c} /> : null}
      </div>
      {children}
    </>
  );
}

/**
 * Glisser-déposer : la carte mystère suit le doigt d'intervalle en intervalle.
 * Fonctionne aussi quand l'écran est retourné (mode table), car on lit l'élément sous le doigt.
 */
export function useGlisser(onChoisir: ((p: number) => void) | undefined) {
  const actif = useRef(false);
  const derniere = useRef<number | null>(null);
  const bouger = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y);
    const creneau = el?.closest<HTMLElement>('[data-position]');
    if (creneau && !creneau.hasAttribute('disabled')) {
      const p = Number(creneau.dataset.position);
      if (p !== derniere.current) {
        derniere.current = p;
        onChoisir?.(p);
      }
    }
    // Défilement automatique près des bords de la frise.
    const frise = (creneau ?? el)?.closest<HTMLElement>('.frise') ?? document.querySelector<HTMLElement>('.frise.placement');
    if (frise) {
      const r = frise.getBoundingClientRect();
      if (y >= r.top - 80 && y <= r.bottom + 80) {
        if (x < r.left + 70) frise.scrollBy({ left: -24 });
        else if (x > r.right - 70) frise.scrollBy({ left: 24 });
      }
    }
  };
  return {
    style: { touchAction: 'none', cursor: 'grab' } as CSSProperties,
    onPointerDown: (e: React.PointerEvent) => {
      if (!onChoisir) return;
      actif.current = true;
      derniere.current = null;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (actif.current) bouger(e.clientX, e.clientY);
    },
    onPointerUp: () => {
      actif.current = false;
    },
    onPointerCancel: () => {
      actif.current = false;
    },
  };
}

/** Carte mystère à glisser dans la frise (avant le premier choix). */
export function CarteAGlisser({ onChoisir }: { onChoisir: (p: number) => void }) {
  const g = useGlisser(onChoisir);
  return (
    <div className="ligne" style={{ justifyContent: 'center', gap: 16, flexWrap: 'nowrap' }}>
      <div {...g}>
        <CarteMystere mini />
      </div>
      <span className="doux">Touche un emplacement
        <br />
        ou glisse la carte dans ta frise</span>
    </div>
  );
}

function libelleCreneau(p: number, ids: string[], catalogue: Catalogue): string {
  const avant = p > 0 ? catalogue[ids[p - 1]]?.annee : null;
  const apres = p < ids.length ? catalogue[ids[p]]?.annee : null;
  if (avant == null && apres == null) return 'Placer ici';
  if (avant == null) return `Avant ${apres}`;
  if (apres == null) return `Après ${avant}`;
  return `Entre ${avant} et ${apres}`;
}

// ---------------------------------------------------------------------------
// Bandeau permanent : joueur actif, cartes et jetons de chacun
// ---------------------------------------------------------------------------
export function Jetons({ n, max = 5 }: { n: number; max?: number }) {
  return (
    <span className="jetons" aria-label={`${n} jeton${n > 1 ? 's' : ''}`}>
      {'●'.repeat(Math.min(n, max))}
      <span style={{ opacity: 0.25 }}>{'●'.repeat(Math.max(0, max - n))}</span>
    </span>
  );
}

export function Bandeau({
  joueurs,
  actifId,
  jetonsVisibles,
  cartes,
}: {
  joueurs: Joueur[];
  actifId: string | null;
  jetonsVisibles: boolean;
  cartes: (j: Joueur) => number;
}) {
  return (
    <div className="bandeau" role="list" aria-label="Scores">
      {joueurs.map((j) => (
        <div
          key={j.id}
          role="listitem"
          className={`puce-joueur${j.id === actifId ? ' actif' : ''}`}
          style={{ '--couleur': j.couleur } as CSSProperties}
        >
          <span className="pastille">{cartes(j)}</span>
          <span>{j.nom}</span>
          {jetonsVisibles && <Jetons n={j.jetons} />}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mode table : l'interface se tourne vers l'équipe concernée.
// ---------------------------------------------------------------------------
export function Oriente({ cote, children }: { cote: Cote; children: ReactNode }) {
  return <div className={`oriente ${cote}`}>{children}</div>;
}

/** Deux moitiés en miroir : chacune lisible depuis son côté de la table. */
export function Miroir({ children, separateur = true }: { children: (cote: Cote) => ReactNode; separateur?: boolean }) {
  return (
    <>
      <div className="moitie haut">{children('haut')}</div>
      {separateur && <div className="separateur" aria-hidden />}
      <div className="moitie bas">{children('bas')}</div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pavé numérique (année en mode Expert)
// ---------------------------------------------------------------------------
export function PaveNumerique({ valeur, onChange, max = 4 }: { valeur: string; onChange: (v: string) => void; max?: number }) {
  const touche = (t: string) => {
    if (t === '⌫') onChange(valeur.slice(0, -1));
    else if (t === 'C') onChange('');
    else if (valeur.length < max) onChange(valeur + t);
  };
  return (
    <div className="colonne" style={{ alignItems: 'center' }}>
      <div className="saisie-annee" aria-live="polite">
        {valeur.padEnd(max, '_')}
      </div>
      <div className="pave">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((t) => (
          <button key={t} className={`btn${t === 'C' || t === '⌫' ? ' fantome' : ''}`} onClick={() => touche(t)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Animations festives
// ---------------------------------------------------------------------------
const COULEURS_CONFETTIS = ['#ff3d8b', '#ffd23f', '#2de2e6', '#8a5cff', '#3ddc84', '#ff8a3d'];

export function Confettis({ declencheur, nombre = 70 }: { declencheur: unknown; nombre?: number }) {
  const [vague, setVague] = useState(0);
  useEffect(() => {
    if (declencheur) setVague((v) => v + 1);
  }, [declencheur]);
  const pieces = useMemo(
    () =>
      Array.from({ length: nombre }, (_, i) => ({
        left: Math.random() * 100,
        dx: (Math.random() - 0.5) * 300,
        r: Math.random() * 900 - 450,
        delai: Math.random() * 0.5,
        couleur: COULEURS_CONFETTIS[i % COULEURS_CONFETTIS.length],
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vague, nombre],
  );
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!vague) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 3200);
    return () => clearTimeout(t);
  }, [vague]);
  if (!visible) return null;
  return (
    <div className="confettis" key={vague} aria-hidden>
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{ left: `${p.left}%`, background: p.couleur, animationDelay: `${p.delai}s`, '--dx': `${p.dx}px`, '--r': `${p.r}deg` } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function Neige() {
  const flocons = useMemo(
    () =>
      Array.from({ length: 28 }, () => ({
        left: Math.random() * 100,
        taille: 3 + Math.random() * 5,
        duree: 9 + Math.random() * 10,
        delai: -Math.random() * 18,
        dx: (Math.random() - 0.5) * 120,
      })),
    [],
  );
  return (
    <div className="neige" aria-hidden>
      {flocons.map((f, i) => (
        <i
          key={i}
          style={{ left: `${f.left}%`, width: f.taille, height: f.taille, animationDuration: `${f.duree}s`, animationDelay: `${f.delai}s`, '--dx': `${f.dx}px` } as CSSProperties}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empêche la mise en veille pendant une partie (Wake Lock API si disponible)
// ---------------------------------------------------------------------------
export function useAntiVeille(actif: boolean) {
  useEffect(() => {
    if (!actif || !('wakeLock' in navigator)) return;
    let verrou: WakeLockSentinel | null = null;
    let fini = false;
    const demander = async () => {
      try {
        if (document.visibilityState === 'visible' && !fini) verrou = await navigator.wakeLock.request('screen');
      } catch {
        /* refusé (batterie faible…) */
      }
    };
    const surVisibilite = () => void demander();
    demander();
    document.addEventListener('visibilitychange', surVisibilite);
    return () => {
      fini = true;
      document.removeEventListener('visibilitychange', surVisibilite);
      verrou?.release().catch(() => undefined);
    };
  }, [actif]);
}
