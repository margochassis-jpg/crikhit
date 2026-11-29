import { Component, type ReactNode } from 'react';

/** Affiche un écran de secours au lieu d'une page blanche ; la partie reste sauvegardée. */
export class FiletSecurite extends Component<{ children: ReactNode }, { erreur: Error | null }> {
  state = { erreur: null as Error | null };

  static getDerivedStateFromError(erreur: Error) {
    return { erreur };
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <div className="ecran" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <h2>Oups, un petit couac 🎧</h2>
        <p className="doux">La partie est sauvegardée : recharge pour reprendre exactement où vous en étiez.</p>
        <button className="btn principal geant" onClick={() => location.reload()}>
          Recharger
        </button>
        <p className="doux" style={{ fontSize: 14 }}>{this.state.erreur.message}</p>
      </div>
    );
  }
}
