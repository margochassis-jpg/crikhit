import type { Filtres } from '../game/types';

/**
 * Types de partie proposés sur l'accueil. Chaque type n'est qu'un préréglage de filtres :
 * pour ajouter un style (rock, années 80…), étiqueter les chansons dans songs.json
 * (tag « rock » par exemple) puis ajouter une entrée ici avec `style: 'rock'`.
 */
export interface TypePartie {
  id: string;
  icone: string;
  titre: string;
  sousTitre: string;
  filtres: Pick<Filtres, 'francophoneUniquement' | 'style'>;
}

export const TYPES_PARTIE: TypePartie[] = [
  {
    id: 'variete',
    icone: '🎶',
    titre: 'Partie normale',
    sousTitre: 'Variété : tous les styles, toutes les époques',
    filtres: { francophoneUniquement: false, style: null },
  },
  {
    id: 'francaise',
    icone: '🎤',
    titre: 'Variété française',
    sousTitre: 'Uniquement des chansons francophones',
    filtres: { francophoneUniquement: true, style: null },
  },
  {
    id: 'ambiance',
    icone: '📻',
    titre: 'Radio Contact',
    sousTitre: 'La playlist de Tonton',
    filtres: { francophoneUniquement: false, style: 'ambiance' },
  },
  {
    id: 'ete',
    icone: '☀️',
    titre: 'France Summer Party',
    sousTitre: 'Les tubes de l’été pour danser',
    filtres: { francophoneUniquement: false, style: 'ete' },
  },
];

/** Type correspondant aux filtres d'une partie (le premier par défaut). */
export function typeDeFiltres(f: Pick<Filtres, 'francophoneUniquement' | 'style'>): TypePartie {
  return (
    TYPES_PARTIE.find((t) => t.filtres.francophoneUniquement === f.francophoneUniquement && (t.filtres.style ?? null) === (f.style ?? null)) ??
    TYPES_PARTIE[0]
  );
}
