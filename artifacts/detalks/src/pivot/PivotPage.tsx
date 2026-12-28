import { useState } from 'react';
import { DetalksProto, SCREENS, type Session } from './Detalks';
import { Lens, blankSession } from './Lens';
import './pivot.css';

/**
 * The thirteen screens of the 27 December document, mounted in the app at
 * /pivot. This is the document's build, not a replacement for the existing
 * screens: the rest of the app keeps its own routes and its own look while
 * this branch is reviewed.
 */
export default function PivotPage() {
  const [session, setSession] = useState<Session>(blankSession);

  return (
    <div className="dl-page">
      <header className="dl-page-head">
        <div>
          <p className="dl-mono">detalks pivot · 27 december document</p>
          <h1>Thirteen screens</h1>
          <p className="dl-page-lede">
            Every screen in the document, live. Tap through the phone; the panel beside it is what the
            system records while you do. The conversation goes to /api/pivot/turn when the deployment has a model key; with no key the scripted engine answers instead.
          </p>
        </div>
        <ol className="dl-page-index">
          {SCREENS.map((s) => (
            <li key={s.id}>
              <span>{String(s.n).padStart(2, '0')}</span>
              <em>{s.name}</em>
            </li>
          ))}
        </ol>
      </header>
      <div className="dl-stage">
        <div className="dl-stage-phone">
          <DetalksProto onSession={setSession} live />
        </div>
        <Lens s={session} />
      </div>
    </div>
  );
}
