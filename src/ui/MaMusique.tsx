import { useRef, useState } from 'react';
import { bibliotheque } from '../audio';
import { Bibliotheque, trouverDansCatalogue, type DureeEcoute, type FichierAudio } from '../audio/bibliotheque';
import { depuisNomFichier, lireMetadonnees } from '../audio/metadonnees';
import { useApp } from '../app/contexte';
import { CHANSONS } from '../data/catalogue';
import { anneeValide } from '../game/moteur';

const DUREES: { v: DureeEcoute; l: string }[] = [
  { v: 30, l: '30 s' },
  { v: 60, l: '60 s' },
  { v: 'complet', l: 'Complet' },
];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

async function preparer(fichier: File): Promise<FichierAudio> {
  // Les métadonnées sont en tête (mp3) ou souvent dans les premiers Mo (m4a).
  const tete = new Uint8Array(await fichier.slice(0, Math.min(fichier.size, 8 * 1024 * 1024)).arrayBuffer());
  let meta = {};
  try {
    meta = lireMetadonnees(tete);
  } catch {
    /* métadonnées illisibles */
  }
  const m = { ...depuisNomFichier(fichier.name), ...meta } as { titre?: string; artiste?: string; annee?: number };
  const correspondance = trouverDansCatalogue(m.titre ?? '', m.artiste ?? '', CHANSONS);
  const id = uid();
  return {
    id,
    chansonId: correspondance?.id ?? `perso-${id}`,
    titre: correspondance?.titre ?? m.titre ?? '',
    artiste: correspondance?.artiste ?? m.artiste ?? '',
    // L'année du catalogue est vérifiée ; celle du fichier n'est qu'une suggestion.
    annee: correspondance?.annee ?? m.annee ?? 0,
    debut: 0,
    duree: 30,
    francophone: correspondance ? correspondance.tags.includes('fr') : false,
    nomFichier: fichier.name,
    type: fichier.type || 'audio/mpeg',
    blob: fichier,
    ajouteLe: Date.now(),
  };
}

export function MaMusique() {
  const { allerA, fichiers, rechargerFichiers } = useApp();
  const entree = useRef<HTMLInputElement>(null);
  const [edition, setEdition] = useState<FichierAudio | null>(null);
  const [file, setFile] = useState<FichierAudio[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);

  const importer = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setErreur(null);
    void Bibliotheque.demanderPersistance();
    const prepares: FichierAudio[] = [];
    for (const f of Array.from(liste)) {
      try {
        prepares.push(await preparer(f));
      } catch {
        setErreur(`Impossible de lire « ${f.name} ».`);
      }
    }
    setFile(prepares.slice(1));
    setEdition(prepares[0] ?? null);
  };

  const enregistrer = async (f: FichierAudio) => {
    try {
      await bibliotheque.enregistrer(f);
      await rechargerFichiers();
      const [suivant, ...reste] = file;
      setEdition(suivant ?? null);
      setFile(reste);
    } catch {
      setErreur('Enregistrement impossible : espace de stockage insuffisant ?');
    }
  };

  const supprimer = async (id: string) => {
    await bibliotheque.supprimer(id);
    await rechargerFichiers();
  };

  if (edition) {
    return <Formulaire key={edition.id} fichier={edition} restants={file.length} onValider={enregistrer} onAnnuler={() => (setEdition(null), setFile([]))} />;
  }

  return (
    <div className="ecran defile" style={{ maxWidth: 900, margin: '0 auto' }}>
      <div className="ligne">
        <button className="btn rond fantome" onClick={() => allerA('accueil')} aria-label="Retour">
          ←
        </button>
        <h2>Ma musique</h2>
      </div>
      <p className="doux" style={{ margin: 0 }}>
        Importe des fichiers m4a ou mp3 depuis l’app Fichiers. Ils restent sur cet appareil (jamais envoyés). Une chanson du catalogue qui a un fichier
        importé est jouée depuis ce fichier, même sans connexion.
      </p>
      <input
        ref={entree}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac"
        multiple
        hidden
        onChange={(e) => {
          void importer(e.target.files);
          e.target.value = '';
        }}
      />
      <button className="btn principal geant" onClick={() => entree.current?.click()}>
        + Importer des fichiers
      </button>
      {erreur && <div className="hors-ligne">{erreur}</div>}
      {fichiers.length === 0 ? (
        <div className="doux centre">Aucun fichier importé pour l’instant.</div>
      ) : (
        <div className="colonne">
          {[...fichiers]
            .sort((a, b) => a.annee - b.annee)
            .map((f) => (
              <div key={f.id} className="panneau ligne" style={{ flexWrap: 'nowrap' }}>
                <strong style={{ fontSize: 28, width: 70 }}>{f.annee}</strong>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800 }}>{f.titre}</div>
                  <div className="doux">
                    {f.artiste} · {f.chansonId.startsWith('perso-') ? 'chanson perso' : 'catalogue'} · {f.duree === 'complet' ? 'complet' : `${f.duree} s`}
                    {f.debut ? ` dès ${f.debut} s` : ''}
                  </div>
                </div>
                <button className="btn fantome" onClick={() => setEdition(f)}>
                  Modifier
                </button>
                <button className="btn rond danger" onClick={() => void supprimer(f.id)} aria-label="Supprimer">
                  ✕
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function Formulaire({
  fichier,
  restants,
  onValider,
  onAnnuler,
}: {
  fichier: FichierAudio;
  restants: number;
  onValider: (f: FichierAudio) => void;
  onAnnuler: () => void;
}) {
  const [f, setF] = useState(fichier);
  const audio = useRef<HTMLAudioElement>(null);
  const [url] = useState(() => URL.createObjectURL(fichier.blob));
  const maj = (p: Partial<FichierAudio>) => setF((v) => ({ ...v, ...p }));
  const catalogue = f.chansonId.startsWith('perso-') ? null : CHANSONS.find((c) => c.id === f.chansonId);
  const valide = f.titre.trim() && f.artiste.trim() && anneeValide(f.annee);

  const associer = (titre: string, artiste: string) => {
    const c = trouverDansCatalogue(titre, artiste, CHANSONS);
    maj(c ? { chansonId: c.id, annee: c.annee, francophone: c.tags.includes('fr') } : { chansonId: f.chansonId.startsWith('perso-') ? f.chansonId : `perso-${f.id}` });
  };

  return (
    <div className="ecran defile" style={{ maxWidth: 760, margin: '0 auto' }}>
      <h2>{fichier.nomFichier}</h2>
      {restants > 0 && <div className="doux">Encore {restants} fichier(s) après celui-ci.</div>}
      <audio ref={audio} src={url} controls style={{ width: '100%' }} />
      <label className="colonne" style={{ gap: 4 }}>
        Titre
        <input className="champ" value={f.titre} onChange={(e) => maj({ titre: e.target.value })} onBlur={() => associer(f.titre, f.artiste)} />
      </label>
      <label className="colonne" style={{ gap: 4 }}>
        Artiste
        <input className="champ" value={f.artiste} onChange={(e) => maj({ artiste: e.target.value })} onBlur={() => associer(f.titre, f.artiste)} />
      </label>
      <label className="colonne" style={{ gap: 4 }}>
        Année de sortie originale
        <input
          className="champ"
          inputMode="numeric"
          value={f.annee || ''}
          disabled={!!catalogue}
          onChange={(e) => maj({ annee: Number(e.target.value.replace(/\D/g, '').slice(0, 4)) })}
        />
      </label>
      {catalogue ? (
        <div style={{ color: 'var(--vert)' }}>✓ Reconnue dans le catalogue : année vérifiée {catalogue.annee}. Ce fichier remplacera l’extrait en ligne.</div>
      ) : (
        <div className="doux">Chanson personnelle : vérifie bien l’année de sortie originale (pas celle d’une compilation).</div>
      )}
      {!catalogue && (
        <div className="choix">
          <button aria-pressed={f.francophone} onClick={() => maj({ francophone: !f.francophone })}>
            {f.francophone ? '✓ ' : ''}Chanson francophone
          </button>
        </div>
      )}
      <div className="ligne">
        <span>Départ de la lecture</span>
        <button className="btn rond" onClick={() => maj({ debut: Math.max(0, f.debut - 5) })} aria-label="Moins 5 secondes">
          −5
        </button>
        <strong style={{ minWidth: 64, textAlign: 'center' }}>{f.debut} s</strong>
        <button className="btn rond" onClick={() => maj({ debut: f.debut + 5 })} aria-label="Plus 5 secondes">
          +5
        </button>
        <button className="btn fantome" onClick={() => maj({ debut: Math.floor(audio.current?.currentTime ?? 0) })}>
          Prendre la position actuelle
        </button>
      </div>
      <div className="ligne">
        <span>Durée d’écoute</span>
        <div className="choix">
          {DUREES.map((d) => (
            <button key={d.l} aria-pressed={f.duree === d.v} onClick={() => maj({ duree: d.v })}>
              {d.l}
            </button>
          ))}
        </div>
      </div>
      <div className="ligne" style={{ justifyContent: 'flex-end', marginBottom: 24 }}>
        <button
          className="btn fantome"
          onClick={() => {
            URL.revokeObjectURL(url);
            onAnnuler();
          }}
        >
          Annuler
        </button>
        <button
          className="btn principal"
          disabled={!valide}
          onClick={() => {
            URL.revokeObjectURL(url);
            onValider({ ...f, titre: f.titre.trim(), artiste: f.artiste.trim() });
          }}
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}
