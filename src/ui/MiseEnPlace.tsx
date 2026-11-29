import { useMemo, useState, type CSSProperties } from 'react';
import { lecteur } from '../audio';
import { useApp } from '../app/contexte';
import { chansonsEligibles, chansonsNecessaires, nouvellePartie } from '../app/partie';
import { chargerConfig, chargerRecord, sauverConfig } from '../app/stockage';
import { TYPES_PARTIE, typeDeFiltres } from '../app/typesPartie';
import type { ConfigJoueur, Cote, Mode, Niveau, Reglages } from '../game/types';

const COULEURS = ['#4f9dff', '#ff4d6d', '#3ddc84', '#ffd23f', '#b07cff', '#ff8a3d', '#2de2e6', '#ff7ad9', '#c6f04a', '#e0e0e0'];
const DECENNIES = [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
const NIVEAUX: { v: Niveau; l: string }[] = [
  { v: 'original', l: 'Original' },
  { v: 'pro', l: 'Pro' },
  { v: 'expert', l: 'Expert' },
];

const PAR_DEFAUT: { joueurs: ConfigJoueur[]; reglages: Reglages } = {
  joueurs: [
    { nom: 'Équipe bleue', couleur: COULEURS[0], niveau: 'original', cote: 'bas' },
    { nom: 'Équipe rouge', couleur: COULEURS[1], niveau: 'original', cote: 'haut' },
  ],
  reglages: {
    mode: 'competitif',
    jetonsActives: true,
    cartesPourGagner: 10,
    scoreMaximal: false,
    filtres: { decennies: [], francophoneUniquement: false, noel: true },
  },
};

function Bascule({ valeur, onChange, children }: { valeur: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <div className="choix">
      <button aria-pressed={valeur} onClick={() => onChange(!valeur)}>
        {valeur ? '✓ ' : ''}
        {children}
      </button>
    </div>
  );
}

export function MiseEnPlace() {
  const { allerA, catalogue, locales, enLigne, demarrer, prefs, majPrefs, typePartie } = useApp();
  const init = chargerConfig() ?? PAR_DEFAUT;
  const [joueurs, setJoueurs] = useState<ConfigJoueur[]>(init.joueurs);
  // Le type choisi sur l'accueil fixe le filtre « francophone » ; le reste des réglages est repris de la dernière partie.
  const [r, setR] = useState<Reglages>(() => ({
    ...init.reglages,
    filtres: { ...init.reglages.filtres, ...typePartie.filtres },
  }));
  const [palette, setPalette] = useState<number | null>(null);

  const coop = r.mode === 'cooperatif';
  const min = coop ? 1 : 2;
  const eligibles = useMemo(() => chansonsEligibles(catalogue, r.filtres, locales, enLigne), [catalogue, r.filtres, locales, enLigne]);
  const besoin = chansonsNecessaires(joueurs.length, r.cartesPourGagner);
  const nomsOk = joueurs.every((j) => j.nom.trim());

  const majJoueur = (i: number, p: Partial<ConfigJoueur>) => setJoueurs((js) => js.map((j, k) => (k === i ? { ...j, ...p } : j)));
  const ajouter = () =>
    setJoueurs((js) => {
      const libre = COULEURS.find((c) => !js.some((j) => j.couleur === c)) ?? COULEURS[js.length % COULEURS.length];
      const cote: Cote = js.filter((j) => j.cote === 'bas').length <= js.filter((j) => j.cote === 'haut').length ? 'bas' : 'haut';
      return [...js, { nom: `Équipe ${js.length + 1}`, couleur: libre, niveau: 'original', cote }];
    });
  const majFiltres = (p: Partial<Reglages['filtres']>) => setR((v) => ({ ...v, filtres: { ...v.filtres, ...p } }));

  const lancer = () => {
    void lecteur.debloquer(); // premier appui de la partie : débloque l'audio sur iOS
    const js = joueurs.map((j) => ({ ...j, nom: j.nom.trim(), cote: prefs.modeTable ? j.cote : undefined }));
    sauverConfig({ joueurs, reglages: r });
    demarrer(nouvellePartie(js, r, catalogue, locales, enLigne));
  };

  return (
    <div className="ecran defile" style={{ maxWidth: 900, margin: '0 auto' }}>
      <div className="ligne">
        <button className="btn rond fantome" onClick={() => allerA('accueil')} aria-label="Retour">
          ←
        </button>
        <h2>Nouvelle partie · {typeDeFiltres(r.filtres).titre}</h2>
      </div>

      <section className="panneau colonne">
        <h3>Catalogue</h3>
        <div className="choix">
          {TYPES_PARTIE.map((t) => (
            <button key={t.id} aria-pressed={typeDeFiltres(r.filtres).id === t.id} onClick={() => majFiltres(t.filtres)}>
              {t.icone} {t.titre}
            </button>
          ))}
        </div>
      </section>

      <section className="panneau colonne">
        <h3>Mode de jeu</h3>
        <div className="choix">
          {(['competitif', 'cooperatif'] as Mode[]).map((m) => (
            <button key={m} aria-pressed={r.mode === m} onClick={() => setR((v) => ({ ...v, mode: m }))}>
              {m === 'competitif' ? '⚔️ Compétitif' : '🤝 Coopératif'}
            </button>
          ))}
        </div>
        <Bascule valeur={prefs.modeTable} onChange={(v) => majPrefs({ modeTable: v })}>
          iPad posé au milieu de la table (équipes face à face)
        </Bascule>
        {coop && (
          <div className="doux">
            Une frise commune, 5 jetons d’équipe, chaque erreur coûte un jeton. {chargerRecord() > 0 && `Record : ${chargerRecord()} cartes.`}
          </div>
        )}
      </section>

      <section className="panneau colonne">
        <h3>{coop ? 'Joueurs (chacun son tour à l’écoute)' : 'Joueurs ou équipes'}</h3>
        {joueurs.map((j, i) => (
          <div key={i} className="colonne" style={{ gap: 8, paddingBottom: 10, borderBottom: '1px solid #ffffff12' }}>
            <div className="ligne" style={{ flexWrap: 'nowrap' }}>
              <button
                className="btn rond"
                style={{ background: j.couleur, flex: '0 0 auto' }}
                onClick={() => setPalette(palette === i ? null : i)}
                aria-label="Couleur"
              />
              <input className="champ" value={j.nom} maxLength={18} onChange={(e) => majJoueur(i, { nom: e.target.value })} aria-label="Nom" />
              {joueurs.length > min && (
                <button className="btn rond fantome" onClick={() => setJoueurs((js) => js.filter((_, k) => k !== i))} aria-label="Retirer">
                  ✕
                </button>
              )}
            </div>
            {palette === i && (
              <div className="couleurs">
                {COULEURS.map((c) => (
                  <button
                    key={c}
                    style={{ '--c': c } as CSSProperties}
                    aria-pressed={j.couleur === c}
                    onClick={() => {
                      majJoueur(i, { couleur: c });
                      setPalette(null);
                    }}
                    aria-label={c}
                  />
                ))}
              </div>
            )}
            <div className="ligne">
              {!coop && (
                <div className="choix">
                  {NIVEAUX.map((n) => (
                    <button key={n.v} aria-pressed={j.niveau === n.v} onClick={() => majJoueur(i, { niveau: n.v })}>
                      {n.l}
                    </button>
                  ))}
                </div>
              )}
              {prefs.modeTable && (
                <div className="choix">
                  {(['bas', 'haut'] as Cote[]).map((c) => (
                    <button key={c} aria-pressed={(j.cote ?? 'bas') === c} onClick={() => majJoueur(i, { cote: c })}>
                      {c === 'bas' ? '⬇ Côté bas' : '⬆ Côté haut'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {joueurs.length < 10 && (
          <button className="btn fantome" onClick={ajouter}>
            + Ajouter un joueur ou une équipe
          </button>
        )}
      </section>

      <section className="panneau colonne">
        <h3>Options</h3>
        {!coop && (
          <Bascule valeur={r.jetonsActives} onChange={(v) => setR((x) => ({ ...x, jetonsActives: v }))}>
            Jetons activés
          </Bascule>
        )}
        <div className="ligne">
          <span>Cartes pour gagner</span>
          <button className="btn rond" onClick={() => setR((x) => ({ ...x, cartesPourGagner: Math.max(3, x.cartesPourGagner - 1) }))} aria-label="Moins">
            −
          </button>
          <strong style={{ fontSize: 32, minWidth: 48, textAlign: 'center' }}>{r.cartesPourGagner}</strong>
          <button className="btn rond" onClick={() => setR((x) => ({ ...x, cartesPourGagner: Math.min(30, x.cartesPourGagner + 1) }))} aria-label="Plus">
            +
          </button>
        </div>
        {coop && (
          <Bascule valeur={r.scoreMaximal} onChange={(v) => setR((x) => ({ ...x, scoreMaximal: v }))}>
            Score maximal (jouer jusqu’au dernier jeton)
          </Bascule>
        )}
      </section>

      <section className="panneau colonne">
        <h3>Chansons</h3>
        <div className="choix">
          <button aria-pressed={r.filtres.decennies.length === 0} onClick={() => majFiltres({ decennies: [] })}>
            Toutes les époques
          </button>
          {DECENNIES.map((d) => (
            <button
              key={d}
              aria-pressed={r.filtres.decennies.includes(d)}
              onClick={() =>
                majFiltres({
                  decennies: r.filtres.decennies.includes(d) ? r.filtres.decennies.filter((x) => x !== d) : [...r.filtres.decennies, d].sort(),
                })
              }
            >
              {d === 1940 ? 'Avant 50' : `${String(d).slice(2)}’s`}
            </button>
          ))}
        </div>
        <div className="ligne">
          <Bascule valeur={r.filtres.noel} onChange={(v) => majFiltres({ noel: v })}>
            Avec les chansons de Noël
          </Bascule>
        </div>
        <div style={{ fontWeight: 800, color: eligibles.length < besoin ? 'var(--rouge)' : 'var(--vert)' }}>
          {eligibles.length} chanson{eligibles.length > 1 ? 's' : ''} disponible{eligibles.length > 1 ? 's' : ''}
          {!enLigne && ` (hors ligne : uniquement vos fichiers importés)`}
          {eligibles.length < besoin && ` — il en faut au moins ${besoin}`}
        </div>
      </section>

      <button className="btn principal geant" disabled={!nomsOk || eligibles.length < besoin} onClick={lancer} style={{ marginBottom: 24 }}>
        Lancer la partie
      </button>
    </div>
  );
}
