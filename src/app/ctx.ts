// Contexte isolé dans son propre module : son identité ne change pas lors d'un rechargement à chaud du catalogue.
import { createContext } from 'react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const Ctx = createContext<any>(null);
