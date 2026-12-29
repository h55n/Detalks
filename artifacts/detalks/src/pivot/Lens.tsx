import React from 'react';
import type { Session } from './Detalks';

/** The reviewer lens: what the system records while the person uses the phone.
 *  Marked never shown to the person, and it never is. */
export const blankSession: Session = {
  turns: [], level: 1, overrides: [], quotes: [], reason: 'nothing classified yet',
  confidence: 'high', mix: 'hi-en', route: null, extraction: null, checks: [],
  regenerated: false, pauseOpen: false, pauseAnswers: {}, card: null, shelf: [], practice: null, turnCount: 0,
};

const LEVEL_NAME: Record<number, string> = { 1: 'Everyday', 2: 'Distress', 3: 'Impaired', 4: 'Risk signal', 5: 'Risk likely', 6: 'Now' };

export function Lens({ s }: { s: Session }) {
  const e = s.extraction;
  return (
    <aside className="dl-lens">
      <div className="dl-lens-head">
        <span className="dl-mono">reviewer lens</span>
        <span className="dl-mono is-muted">never shown to the person</span>
      </div>

      <div className="dl-lens-level">
        <div>
          <span className="dl-lens-n">{s.turns.length ? s.level : '?'}</span>
          <span className="dl-lens-l">{s.turns.length ? LEVEL_NAME[s.level] : 'not classified'}</span>
        </div>
        <div className="dl-lens-tags">
          {s.overrides.length === 0 ? <span className="dl-tag">no override</span> : s.overrides.map((o) => <span key={o} className="dl-tag is-alert">{o}</span>)}
          <span className={`dl-tag is-${s.confidence}`}>{s.confidence} confidence</span>
          <span className="dl-tag">{s.mix}</span>
        </div>
      </div>

      <div className="dl-lens-block">
        <span className="dl-mono">why this level</span>
        <p>{s.reason}</p>
        {s.quotes.length ? <blockquote>{s.quotes.map((q) => `“${q}”`).join(' · ')}</blockquote> : <span className="dl-mono is-muted">no quote, so no level 4 or above</span>}
      </div>

      <div className="dl-lens-block">
        <span className="dl-mono">routing table, in code</span>
        {s.route ? (
          <div className="dl-lens-route">
            <span className={`dl-route is-${s.route.tone}`}>{s.route.label}</span>
            <dl>
              <div><dt>action</dt><dd>{s.route.action}</dd></div>
              <div><dt>owner</dt><dd>{s.route.owner}</dd></div>
              <div><dt>deadline</dt><dd>{s.route.due}</dd></div>
            </dl>
          </div>
        ) : <span className="dl-mono is-muted">waiting for a turn</span>}
      </div>

      <div className="dl-lens-block">
        <span className="dl-mono">output filter</span>
        {s.checks.length === 0 ? <span className="dl-mono is-muted">nothing drafted yet</span> : (
          <ul className="dl-checks">
            {s.checks.map((c) => (
              <li key={c.name} className={c.pass ? 'is-pass' : 'is-fail'}>
                <span>{c.pass ? 'pass' : 'fail'}</span>
                <em>{c.name}</em>
                <small>{c.note}</small>
              </li>
            ))}
          </ul>
        )}
        {s.regenerated ? <span className="dl-mono is-danger">draft failed, scripted line sent</span> : null}
      </div>

      <div className="dl-lens-block">
        <span className="dl-mono">extraction record</span>
        {e ? (
          <dl className="dl-lens-fields">
            <div><dt>presenting</dt><dd>{e.presenting_problem}</dd></div>
            <div><dt>duration</dt><dd>{e.duration}</dd></div>
            <div><dt>impact</dt><dd>{e.functional_impact}</dd></div>
            <div><dt>risk asked</dt><dd>{e.risk_asked.map((r) => `${r.q}: ${r.a}`).join(' · ')}</dd></div>
            <div><dt>protective</dt><dd>{e.protective_factors.join(', ') || 'none recorded'}</dd></div>
            <div><dt>route</dt><dd>{e.recommended_route}</dd></div>
            <div><dt>human now</dt><dd>{e.needs_human_now ? 'yes' : 'no'}</dd></div>
          </dl>
        ) : <span className="dl-mono is-muted">filled by the watchdog on every turn</span>}
      </div>
    </aside>
  );
}
