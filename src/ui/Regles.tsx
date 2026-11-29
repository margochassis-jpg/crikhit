import { useApp } from '../app/contexte';

export function ContenuRegles() {
  return (
    <div className="colonne" style={{ gap: 10, fontSize: 19 }}>
      <h2>Règles de Crik’Hit</h2>
      <p style={{ margin: 0 }}>
        <strong>But :</strong> être le premier à avoir le nombre de cartes requis (10 par défaut) dans sa frise chronologique.
      </p>
      <p style={{ margin: 0 }}>
        <strong>Un tour :</strong> écoute la chanson mystère, puis place-la au bon endroit de ta frise (avant, après ou entre tes cartes).
        Bien placée, elle reste ; mal placée, elle est défaussée. Deux chansons de la même année peuvent être dans n’importe quel ordre.
      </p>
      <h3>Jetons (max. 5)</h3>
      <ul style={{ margin: 0, paddingLeft: 22 }}>
        <li>
          <strong>Passer</strong> (1 jeton, à ton tour) : une autre chanson.
        </li>
        <li>
          <strong>Acheter</strong> (3 jetons, avant l’écoute) : une carte ajoutée directement, bien placée.
        </li>
        <li>
          <strong>Contester</strong> (1 jeton, au tour d’un autre) : mise sur un autre emplacement. Si le joueur actif s’est trompé et que tu as raison,
          tu prends la carte.
        </li>
        <li>
          <strong>Gagner un jeton</strong> (Original) : annonce l’artiste et le titre avant la révélation.
        </li>
      </ul>
      <h3>Niveaux</h3>
      <ul style={{ margin: 0, paddingLeft: 22 }}>
        <li>
          <strong>Original</strong> : 2 jetons. Le bon emplacement suffit.
        </li>
        <li>
          <strong>Pro</strong> : 5 jetons, aucun à gagner. Bon emplacement + artiste + titre.
        </li>
        <li>
          <strong>Expert</strong> : 3 jetons, aucun à gagner. Bon emplacement + artiste + titre + année exacte.
        </li>
        <li>En Pro et Expert, un vol réussi rend le jeton misé.</li>
      </ul>
      <h3>Coopératif</h3>
      <p style={{ margin: 0 }}>
        Une frise commune et 5 jetons d’équipe. Chaque erreur coûte un jeton. Victoire au nombre de cartes requis, défaite à 0 jeton. En « score
        maximal », on joue jusqu’au dernier jeton pour battre le record.
      </p>
    </div>
  );
}

export function Regles() {
  const { allerA } = useApp();
  return (
    <div className="ecran defile" style={{ maxWidth: 820, margin: '0 auto' }}>
      <ContenuRegles />
      <button className="btn principal" onClick={() => allerA('accueil')}>
        Retour
      </button>
    </div>
  );
}
