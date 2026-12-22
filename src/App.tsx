import { useEffect, useState } from 'react';
import type { ArcGISIdentityManager } from '@esri/arcgis-rest-request';
import { createApi, type Api } from './api';
import { restoreSession, save, signIn, signOut } from './auth';
import Register from './Register';

const logo = `${import.meta.env.BASE_URL}halo.png`;

type State =
  | { view: 'loading' }
  | { view: 'signedOut'; error?: string }
  | { view: 'failed'; error: string; session: ArcGISIdentityManager }
  | { view: 'ready'; api: Api; session?: ArcGISIdentityManager };

export default function App() {
  const [state, setState] = useState<State>({ view: 'loading' });

  useEffect(() => {
    void (async () => {
      if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
        const { demoApi } = await import('./demo');
        return setState({ view: 'ready', api: demoApi });
      }
      let session: ArcGISIdentityManager | null = null;
      try {
        session = await restoreSession();
        if (!session) return setState({ view: 'signedOut' });
        const api = await createApi(session);
        save(session);
        setState({ view: 'ready', api, session });
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        setState(session ? { view: 'failed', error, session } : { view: 'signedOut', error });
      }
    })();
  }, []);

  if (state.view === 'ready') {
    const { api, session } = state;
    return (
      <>
        <header className="topbar">
          <img src={logo} alt="The HALO Trust" />
          <span className="topbar-title">Реєстр невідповідностей</span>
          <span className="topbar-user">{api.userName}</span>
          {session && (
            <button className="btn btn-onnavy" onClick={() => signOut(session)}>
              Вийти
            </button>
          )}
        </header>
        <Register api={api} />
      </>
    );
  }

  return (
    <main className="cover">
      <div className="cover-book">
        <img src={logo} alt="The HALO Trust" />
        <h1>Книга реєстрації невідповідностей та коригувальних дій</h1>
        <p>Представництво Хало Траст в Україні</p>
        {state.view === 'loading' && <p role="status">Завантаження…</p>}
        {state.view === 'signedOut' && (
          <button className="btn btn-ice" onClick={signIn}>
            Увійти через ArcGIS Portal
          </button>
        )}
        {state.view === 'failed' && (
          <button className="btn btn-ice" onClick={() => signOut(state.session)}>
            Увійти з іншим обліковим записом
          </button>
        )}
        {(state.view === 'failed' || state.view === 'signedOut') && state.error && (
          <p className="cover-error" role="alert">
            Не вдалося відкрити реєстр. {state.error}
          </p>
        )}
      </div>
    </main>
  );
}
