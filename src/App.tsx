import { FournisseurApp, useApp } from './app/contexte';
import { Accueil } from './ui/Accueil';
import { FiletSecurite } from './ui/FiletSecurite';
import { Neige } from './ui/composants';
import { Jeu } from './ui/Jeu';
import { MaMusique } from './ui/MaMusique';
import { MiseEnPlace } from './ui/MiseEnPlace';
import { Regles } from './ui/Regles';

function Ecrans() {
  const { ecran, partie, prefs } = useApp();
  return (
    <>
      {prefs.themeNoel && <Neige />}
      {ecran === 'jeu' && partie ? (
        <Jeu />
      ) : ecran === 'miseEnPlace' ? (
        <MiseEnPlace />
      ) : ecran === 'musique' ? (
        <MaMusique />
      ) : ecran === 'regles' ? (
        <Regles />
      ) : (
        <Accueil />
      )}
    </>
  );
}

export default function App() {
  return (
    <FiletSecurite>
      <FournisseurApp>
        <Ecrans />
      </FournisseurApp>
    </FiletSecurite>
  );
}
