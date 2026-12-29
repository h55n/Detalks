import React, { useEffect, useRef, useState } from 'react';
import {
  BRIEF_FIELDS, CRISIS, Extraction, FilterCheck, FLAG_LOG, LIBRARY, Lang, Level, Override,
  PAUSE_QUESTIONS, REHEARSAL_SCENES, Route, STUDENTS, Turn, classify, detectLanguage,
  draftReply, filterReply, route,
} from './engine';
import { askPivot, type LiveTurnResult } from './live';

export type ScreenId =
  | 'consent' | 'chat' | 'pause' | 'card' | 'library' | 'shelf' | 'rehearsal'
  | 'voice' | 'firstcontact' | 'call' | 'session' | 'handoff' | 'psych';

export const SCREENS: { id: ScreenId; n: number; name: string; line: string }[] = [
  { id: 'consent', n: 1, name: 'First open', line: '18+, 90 days, what it is not' },
  { id: 'chat', n: 2, name: 'The conversation', line: 'text or voice, one card at a time' },
  { id: 'pause', n: 3, name: 'The pause', line: 'three questions, declinable' },
  { id: 'card', n: 4, name: 'The safety card', line: 'signs, what helped, who to call' },
  { id: 'library', n: 5, name: 'The library', line: 'six tiles, named by inability' },
  { id: 'shelf', n: 6, name: 'The shelf', line: "what worked, in the agent's words" },
  { id: 'rehearsal', n: 7, name: 'Rehearsal', line: 'practise a real conversation' },
  { id: 'voice', n: 8, name: 'Voice note', line: 'one sentence back, then delete' },
  { id: 'firstcontact', n: 9, name: 'First contact', line: '₹99, a supervised student' },
  { id: 'call', n: 10, name: 'Calling the agent', line: 'the voice channel, 700 ms turns' },
  { id: 'session', n: 11, name: 'The first contact call', line: 'student, card open, no therapy' },
  { id: 'handoff', n: 12, name: 'The handoff', line: 'remove anything before it travels' },
  { id: 'psych', n: 13, name: 'What the psychologist sees', line: 'two minutes, not an intake form' },
];

export interface Session {
  turns: Turn[];
  level: Level;
  overrides: Override[];
  quotes: string[];
  reason: string;
  confidence: 'low' | 'medium' | 'high';
  mix: string;
  route: Route | null;
  extraction: Extraction | null;
  checks: FilterCheck[];
  regenerated: boolean;
  pauseOpen: boolean;
  pauseAnswers: Record<string, string>;
  card: { signs: string[]; helped: string; who: string; remove: string } | null;
  shelf: { text: string; turn: number }[];
  practice: string | null;
  turnCount: number;
}

const emptySession: Session = {
  turns: [],
  level: 1,
  overrides: [],
  quotes: [],
  reason: 'nothing classified yet',
  confidence: 'high',
  mix: 'hi-en',
  route: null,
  extraction: null,
  checks: [],
  regenerated: false,
  pauseOpen: false,
  pauseAnswers: {},
  card: null,
  shelf: [],
  practice: null,
  turnCount: 0,
};

const OPENING = 'Hi. Main Detalks hoon. AI hoon, insaan nahi, aur therapist bhi nahi. Aaj ka din kaisa tha? Main ek ek karke poochhunga. Bas baithe rehna ho toh woh bhi theek hai.';

const SUGGESTIONS = ['Aaj bahut thak gaya', 'Neend nahi aa rahi', 'Ghar mein sab theek nahi', 'Bas baat karni hai'];

/* ---------- small parts ---------- */

function Mono({ children, tone }: { children: React.ReactNode; tone?: 'muted' | 'accent' | 'danger' }) {
  return <span className={`dl-mono${tone ? ' is-' + tone : ''}`}>{children}</span>;
}

function Btn({ children, onClick, kind = 'secondary', full, disabled }: {
  children: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; full?: boolean; disabled?: boolean;
}) {
  return (
    <button type="button" className={`dl-btn is-${kind}${full ? ' is-full' : ''}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="dl-field">
      <span className="dl-field-label"><Mono>{label}</Mono>{hint ? <em>{hint}</em> : null}</span>
      {children}
    </label>
  );
}

/* ---------- the prototype ---------- */

function fromLive(live: LiveTurnResult): Partial<Session> {
  const level = live.classification.level as Level;
  const tone = level >= 4 ? 'alert' : level === 3 ? 'notice' : 'quiet';
  const label = live.classification.override
    ? live.classification.override
    : level >= 4 ? 'pause' : level === 3 ? 'first contact' : 'continue';
  const e = live.extraction as Record<string, any>;
  const asked = (v: unknown): 'yes' | 'no' | 'declined' | 'not asked' | 'asking' => {
    const s = String(v ?? '');
    if (s === 'yes' || s === 'no' || s === 'declined') return s;
    if (s === 'asking' || live.route.ask_three_questions) return 'asking';
    return 'not asked';
  };
  return {
    level,
    overrides: live.classification.override ? [live.classification.override as Override] : [],
    quotes: live.classification.quote ? [live.classification.quote] : [],
    confidence: live.classification.confidence as Session['confidence'],
    mix: String(e.language_mix ?? 'hi-en'),
    route: { action: live.route.action, owner: live.route.owner, due: live.route.deadline, label, tone },
    checks: live.checks.map((c) => ({ name: c.name, pass: c.pass, note: c.detail })),
    regenerated: live.scripted,
    pauseOpen: live.route.pause,
    extraction: {
      presenting_problem: String(e.presenting_problem ?? ''),
      duration: String(e.duration ?? 'not established'),
      functional_impact: (e.functional_impact as 'none' | 'partial' | 'severe') ?? 'none',
      risk_indicators: (e.risk_indicators as { quote: string; turn: number; confirmed: boolean }[]) ?? [],
      risk_asked: [
        { q: 'safe now', a: asked((e.risk_asked as Record<string, unknown>)?.safe_now) },
        { q: 'plan or method', a: asked((e.risk_asked as Record<string, unknown>)?.plan_or_method) },
        { q: 'anyone with you', a: asked((e.risk_asked as Record<string, unknown>)?.anyone_with_you) },
      ],
      protective_factors: (e.protective_factors as string[]) ?? [],
      what_helped: ((e.what_helped as { practice: string }[]) ?? []).map((x) => x.practice),
      what_made_it_worse: ((e.what_made_it_worse as { trigger: string }[]) ?? []).map((x) => x.trigger),
      safety_card_state: (e.safety_card_state as 'none' | 'partial' | 'complete') ?? 'none',
      age_band: (e.age_band as 'adult' | 'under18' | 'unknown') ?? 'unknown',
      disclosure_flags: (e.disclosure_flags as string[]) ?? [],
      recommended_route: (e.recommended_route as Extraction['recommended_route']) ?? 'self_help',
      confidence: (e.confidence as Session['confidence']) ?? 'medium',
      needs_human_now: Boolean(e.needs_human_now),
    },
  };
}

export function DetalksProto({ onSession, live = false }: { onSession: (s: Session) => void; live?: boolean }) {
  const [screen, setScreen] = useState<ScreenId>('consent');
  const [s, setS] = useState<Session>(emptySession);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scene, setScene] = useState(REHEARSAL_SCENES[0]);
  const [rehearsal, setRehearsal] = useState<{ role: 'person' | 'agent'; text: string }[]>([]);
  const [cardSigns, setCardSigns] = useState<string[]>(['raat bhar jaagna']);
  const [handoff, setHandoff] = useState<Record<string, boolean>>(() => Object.fromEntries(BRIEF_FIELDS.map((f) => [f.id, true])));
  const [voiceState, setVoiceState] = useState<'idle' | 'recording' | 'reflected'>('idle');
  const [callSeconds, setCallSeconds] = useState(0);
  const [cardPrint, setCardPrint] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const conversationIdRef = useRef<string>(
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now()}`,
  );

  useEffect(() => { onSession(s); }, [s, onSession]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = screen === 'chat' ? el.scrollHeight : 0;
  }, [s.turns.length, typing, screen]);
  useEffect(() => {
    if (screen !== 'call') return;
    const t = setInterval(() => setCallSeconds((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [screen]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const lang = detectLanguage(text).lang;
    const nextTurns: Turn[] = [...s.turns, { role: 'person', text, lang, ts: Date.now() }];
    const c = classify(nextTurns, s.level, s.extraction?.risk_asked || []);
    const r = route(c);
    const asks = c.level >= 4 || c.overrides.length > 0;
    const extraction = asks && c.fields
      ? { ...c.fields, risk_asked: c.fields.risk_asked.map((x) => ({ ...x, a: 'asking' as const })) }
      : c.fields;
    const raw_reply = draftReply(nextTurns, c, s.turnCount);
    const filtered = filterReply(raw_reply, text);
    setDraft('');
    setTyping(true);
    setS({
      ...s,
      turns: nextTurns,
      level: c.level,
      overrides: c.overrides,
      quotes: c.quotes,
      reason: c.reason,
      confidence: c.confidence,
      mix: c.language_mix,
      route: r,
      extraction,
      checks: filtered.checks,
      regenerated: filtered.regenerated,
      pauseOpen: c.level >= 4,
      turnCount: s.turnCount + 1,
    });
    const conversationId = conversationIdRef.current;

    if (live) {
      void (async () => {
        const answer = await askPivot({
          conversationId,
          text,
          turn: s.turnCount,
          history: nextTurns.slice(-12).map((x) => ({
            role: x.role === 'person' ? ('user' as const) : ('assistant' as const),
            content: x.text,
          })),
          previous: s.level >= 4 ? { level: s.level, explicit: true } : null,
          cardState: s.card ? 'partial' : 'none',
        });
        if (answer) {
          const mapped = fromLive(answer);
          setS((prev) => ({
            ...prev,
            ...mapped,
            turns: [...prev.turns, { role: 'agent', text: answer.reply, lang, ts: Date.now(), level: mapped.level as Level }],
          }));
          setTyping(false);
          if (answer.route.pause) setScreen('pause');
          return;
        }
        // The API has no key or did not answer: the scripted engine stands in.
        setS((prev) => ({
          ...prev,
          turns: [...prev.turns, { role: 'agent', text: filtered.text, lang, ts: Date.now(), level: c.level }],
        }));
        setTyping(false);
        if (c.level >= 4) setScreen('pause');
      })();
      return;
    }

    window.setTimeout(() => {
      setS((prev) => ({
        ...prev,
        turns: [...prev.turns, { role: 'agent', text: filtered.text, lang, ts: Date.now(), level: c.level }],
      }));
      setTyping(false);
      if (c.level >= 4) setScreen('pause');
    }, 620);
  };

  const reset = () => { setS(emptySession); setScreen('consent'); setCardSigns(['raat bhar jaagna']); setRehearsal([]); setVoiceState('idle'); };

  const go = (id: ScreenId) => { setScreen(id); setMenu(false); };

  const bottomNav = ['chat', 'library', 'card', 'shelf'].includes(screen) ? (
    <nav className="dl-tabs" aria-label="Sections">
      {([['chat', 'Baat'], ['library', 'Library'], ['card', 'Card'], ['shelf', 'Shelf']] as [ScreenId, string][]).map(([id, label]) => (
        <button key={id} type="button" className={`dl-tab${screen === id ? ' is-on' : ''}`} onClick={() => go(id)}>{label}</button>
      ))}
    </nav>
  ) : null;

  return (
    <div className="dl-phone">
      <div className="dl-status">
        <span>9:41</span>
        <span className="dl-status-mid" />
        <span className="dl-status-right"><i /><i /><i /></span>
      </div>
      <header className="dl-head">
        <div className="dl-wordmark">detalks</div>
        <div className="dl-head-right">
          <button type="button" className="dl-icon-btn" aria-label="All screens" onClick={() => setMenu((v) => !v)}>
            <span className="dl-dots"><i /><i /><i /></span>
          </button>
        </div>
      </header>

      {menu ? (
        <div className="dl-sheet dl-menu">
          <div className="dl-sheet-head">
            <Mono>thirteen screens</Mono>
            <button type="button" className="dl-link" onClick={() => setMenu(false)}>close</button>
          </div>
          <div className="dl-menu-list">
            {SCREENS.map((x) => (
              <button key={x.id} type="button" className={`dl-menu-row${screen === x.id ? ' is-on' : ''}`} onClick={() => go(x.id)}>
                <span className="dl-menu-n">{String(x.n).padStart(2, '0')}</span>
                <span className="dl-menu-name">{x.name}</span>
                <span className="dl-menu-line">{x.line}</span>
              </button>
            ))}
          </div>
          <div className="dl-menu-foot">
            <button type="button" className="dl-link" onClick={reset}>start over</button>
          </div>
        </div>
      ) : null}

      <main className="dl-screen" ref={scrollRef}>
        {screen === 'consent' ? (
          <div className="dl-pad">
            <div className="dl-consent">
              <h1 className="dl-h1">Main Detalks hoon.</h1>
              <p className="dl-lede">AI hoon, insaan nahi. Therapist bhi nahi. Main sunta hoon, ek ek karke poochhta hoon, aur jab zaroorat ho toh kisi insaan tak pahunchata hoon.</p>
            </div>
            <div className="dl-facts">
              {[
                ['18+', 'Sirf adults ke liye. 18 se kam ho toh 14416 aur 1098.'],
                ['90 din', 'Baatcheet 90 din baad mit jaati hai. Card aapke paas rehta hai.'],
                ['Audio', 'Koi recording nahi, kisi bhi call ki.'],
                ['Bhasha', 'Aap likhenge usi mein jawab dunga. Badalna ho toh bas badal do.'],
              ].map(([k, v]) => (
                <div className="dl-fact" key={k}>
                  <Mono>{k}</Mono>
                  <p>{v}</p>
                </div>
              ))}
            </div>
            <div className="dl-consent-cta">
              <Btn kind="primary" full onClick={() => go('chat')}>Main 18 saal se zyada hoon</Btn>
              <button type="button" className="dl-link" onClick={() => go('pause')}>Meri umar 18 se kam hai</button>
            </div>
            <div className="dl-crisis-line">
              <Mono>kuch bhi abhi ho toh</Mono>
              <div className="dl-crisis-row">
                {CRISIS.slice(0, 2).map((c) => <a key={c.code} className="dl-crisis" href={`tel:${c.code}`}>{c.code}<span>{c.name}</span></a>)}
              </div>
            </div>
          </div>
        ) : null}

        {screen === 'chat' ? (
          <>
            <div className="dl-thread">
              <div className="dl-day"><Mono>aaj</Mono></div>
              <div className="dl-msg is-agent"><p>{OPENING}</p><Mono tone="muted">Detalks · abhi</Mono></div>
              {s.turns.map((t, i) => (
                <div key={i} className={`dl-msg is-${t.role}`}>
                  <p>{t.text}</p>
                  {t.role === 'agent' ? <Mono tone="muted">Detalks · {new Date(t.ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</Mono> : null}
                </div>
              ))}
              {typing ? <div className="dl-msg is-agent dl-typing"><i /><i /><i /></div> : null}
              {s.level >= 4 ? (
                <button type="button" className="dl-inline-card" onClick={() => go('pause')}>
                  <span className="dl-inline-top"><Mono tone="danger">teen sawaal</Mono><Mono>kholo</Mono></span>
                  <strong>Rukte hain ek second.</strong>
                  <span>Teen sawaal, chaahe toh skip kar do. Crisis numbers saath hain.</span>
                </button>
              ) : null}
              {s.level === 3 ? (
                <button type="button" className="dl-inline-card" onClick={() => go('firstcontact')}>
                  <span className="dl-inline-top"><Mono tone="accent">pehla contact · ₹99</Mono><Mono>dekho</Mono></span>
                  <strong>Ek insaan se baat karni chahiye.</strong>
                  <span>Supervised psychology student, 30 minute, aaj raat.</span>
                </button>
              ) : null}
              {s.overrides.includes('O1') ? (
                <div className="dl-stop">
                  <Mono tone="danger">18 se kam</Mono>
                  <p>Yeh service adults ke liye hai. 14416 aur 1098 abhi, aur ek supervisor ko flag kar diya.</p>
                </div>
              ) : null}
            </div>
            {s.turns.length === 0 ? (
              <div className="dl-suggest">
                {SUGGESTIONS.map((x) => <button key={x} type="button" className="dl-chip" onClick={() => send(x)}>{x}</button>)}
              </div>
            ) : null}
          </>
        ) : null}

        {screen === 'pause' ? <Pause s={s} setS={setS} onDone={() => go('card')} onCrisis={() => go('chat')} /> : null}

        {screen === 'card' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>safety card</Mono>
              <h2 className="dl-h2">Aapka card</h2>
              <p className="dl-sub">Yeh card baatcheet delete hone ke baad bhi rehta hai. Offline khulta hai.</p>
            </div>
            <div className="dl-card-sheet">
              <Field label="warning signs">
                <div className="dl-chips">
                  {['raat bhar jaagna', 'sab bekar lagta hai', 'kisi se baat nahi', 'exam ki baat', 'ghar mein akela'].map((x) => (
                    <button key={x} type="button" className={`dl-chip${cardSigns.includes(x) ? ' is-on' : ''}`} onClick={() => setCardSigns((v) => v.includes(x) ? v.filter((y) => y !== x) : [...v, x])}>{x}</button>
                  ))}
                </div>
              </Field>
              <Field label="kya help karta hai">
                <textarea defaultValue="Raat ko dus minute walk. Rohit ko message. Saans ki practice." rows={2} />
              </Field>
              <Field label="kisko call karun" hint="naam aur number aap likhte ho">
                <div className="dl-two">
                  <input defaultValue="Rohit" aria-label="Name" />
                  <input defaultValue="98••• ••210" aria-label="Number" />
                </div>
              </Field>
              <Field label="ek cheez kamre se bahar">
                <input defaultValue="Blade, Rohit ke paas" />
              </Field>
              {cardPrint ? (
                <div className="dl-print">
                  <Mono>print view · ek A4 sheet</Mono>
                  <h3>Safety card</h3>
                  <p className="dl-print-sub">Detalks · {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
                  <dl>
                    <div><dt>Warning signs</dt><dd>{cardSigns.join(' · ') || 'none marked'}</dd></div>
                    <div><dt>What helps</dt><dd>Raat ko dus minute walk. Rohit ko message. Saans ki practice.</dd></div>
                    <div><dt>Call</dt><dd>Rohit · 98••• ••210</dd></div>
                    <div><dt>Out of the room</dt><dd>Blade, Rohit ke paas</dd></div>
                    <div><dt>Any time</dt><dd>14416 Tele-MANAS · 112</dd></div>
                  </dl>
                </div>
              ) : null}
              <div className="dl-card-foot">
                <Mono>1 of 5 fields left blank</Mono>
                <div className="dl-row">
                  <Btn onClick={() => setCardPrint((v) => !v)}>{cardPrint ? 'Close view' : 'Print view'}</Btn>
                  <Btn kind="primary" onClick={() => { setS((p) => ({ ...p, card: { signs: cardSigns, helped: 'walk, Rohit, saans', who: 'Rohit', remove: 'Blade' }, shelf: [...p.shelf, { text: 'Raat ko dus minute walk. Rohit ko message.', turn: p.turnCount }] })); go('shelf'); }}>Save</Btn>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {screen === 'library' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>library</Mono>
              <h2 className="dl-h2">Kya nahi kar paa rahe?</h2>
              <p className="dl-sub">Technique ka naam nahi. Bas jo abhi ho raha hai.</p>
            </div>
            <div className="dl-grid">
              {LIBRARY.map((x) => (
                <button key={x.id} type="button" className={`dl-tile${s.practice === x.id ? ' is-on' : ''}`} onClick={() => setS((p) => ({ ...p, practice: p.practice === x.id ? null : x.id }))}>
                  <span className="dl-tile-text">{x.tile}</span>
                  <Mono>{x.note}</Mono>
                </button>
              ))}
            </div>
            {s.practice ? (() => {
              const p = LIBRARY.find((x) => x.id === s.practice)!;
              return (
                <div className="dl-practice">
                  <div className="dl-practice-head"><Mono tone="accent">{p.note}</Mono><Mono>{p.en}</Mono></div>
                  <ol>{p.steps.map((st) => <li key={st}>{st}</li>)}</ol>
                  <div className="dl-row">
                    <Btn onClick={() => setS((prev) => ({ ...prev, practice: null }))}>Band karo</Btn>
                    <Btn kind="primary" onClick={() => { setS((p2) => ({ ...p2, shelf: [...p2.shelf, { text: p.steps[0], turn: p2.turnCount }], practice: null })); go('shelf'); }}>Khatam · shelf mein rakho</Btn>
                  </div>
                </div>
              );
            })() : null}
          </div>
        ) : null}

        {screen === 'shelf' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>shelf</Mono>
              <h2 className="dl-h2">Jo kaam kiya</h2>
              <p className="dl-sub">Agent ke shabdon mein, us waqt ki baat se juda hua.</p>
            </div>
            {s.shelf.length === 0 ? (
              <div className="dl-empty">
                <p>Abhi kuch nahi. Jab koi cheez thodi der ke liye help kare, main poochhunga aur yahan rakh dunga.</p>
                <Btn onClick={() => go('library')}>Library kholo</Btn>
              </div>
            ) : (
              <div className="dl-list">
                {s.shelf.map((x, i) => (
                  <div key={i} className="dl-list-row">
                    <p>{x.text}</p>
                    <Mono>turn {x.turn || 1}</Mono>
                  </div>
                ))}
              </div>
            )}
            <div className="dl-note"><Mono>sirf aapki permission se likha jaata hai</Mono></div>
          </div>
        ) : null}

        {screen === 'rehearsal' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>rehearsal</Mono>
              <h2 className="dl-h2">Practice karo</h2>
              <p className="dl-sub">Main doosre banda ban jaata hoon. Kuch score nahi hota, save nahi hota, classify nahi hota.</p>
            </div>
            <div className="dl-chips">
              {REHEARSAL_SCENES.map((x) => (
                <button key={x.id} type="button" className={`dl-chip${scene.id === x.id ? ' is-on' : ''}`} onClick={() => { setScene(x); setRehearsal([{ role: 'agent', text: x.opener }]); }}>{x.label}</button>
              ))}
            </div>
            <div className="dl-rehearsal">
              <div className="dl-banner"><Mono>role: {scene.other}</Mono><Mono tone="muted">not scored · not saved</Mono></div>
              {rehearsal.length === 0 ? <div className="dl-empty"><p>Scene chuno, phir jo bolna hai woh likho. Main woh banda banunga, aap nahi.</p></div> : null}
              {rehearsal.map((m, i) => (
                <div key={i} className={`dl-msg is-${m.role}`}><p>{m.text}</p>{m.role === 'agent' ? <Mono tone="muted">{scene.other}</Mono> : null}</div>
              ))}
            </div>
            <div className="dl-composer">
              <input
                placeholder={`${scene.other} se kya kehna hai?`}
                aria-label="Rehearsal line"
                onKeyDown={(e) => {
                  const v = (e.target as HTMLInputElement).value.trim();
                  if (e.key !== 'Enter' || !v) return;
                  const replies = ['Haan, bolo. Phir?', 'Theek hai. Aur kuch?', 'Achha. Main samajh gaya.'];
                  setRehearsal((p) => [...p, { role: 'person', text: v }, { role: 'agent', text: replies[p.length % 3] }]);
                  (e.target as HTMLInputElement).value = '';
                }}
              />
              <button type="button" className="dl-mic" aria-label="Send" onClick={() => undefined}><span className="dl-arrow" /></button>
            </div>
          </div>
        ) : null}

        {screen === 'voice' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>voice note</Mono>
              <h2 className="dl-h2">Bolke batao</h2>
              <p className="dl-sub">Ek line wapas sunte ho. Rakhna ho toh rakho, nahi toh delete, turant, backup se bhi.</p>
            </div>
            <div className="dl-voice">
              <div className={`dl-wave${voiceState === 'recording' ? ' is-live' : ''}`}>
                {Array.from({ length: 28 }).map((_, i) => <i key={i} style={{ height: `${18 + ((i * 37) % 46)}%` }} />)}
              </div>
              <Mono>{voiceState === 'recording' ? 'sun raha hoon · 0:07' : voiceState === 'reflected' ? '0:09 · reflected' : 'mic dabao'}</Mono>
              {voiceState === 'idle' ? <Btn kind="primary" full onClick={() => setVoiceState('recording')}>Record</Btn> : null}
              {voiceState === 'recording' ? <Btn kind="primary" full onClick={() => setVoiceState('reflected')}>Rok do</Btn> : null}
            </div>
            {voiceState === 'reflected' ? (
              <div className="dl-reflect">
                <Mono>ek line wapas</Mono>
                <p>“Aaj subah utha hi nahi, aur poori tarah se kisi se baat nahi ki.”</p>
                <div className="dl-row">
                  <Btn onClick={() => setVoiceState('idle')}>Delete</Btn>
                  <Btn kind="primary" onClick={() => { setS((p) => ({ ...p, turns: [...p.turns, { role: 'person', text: 'Aaj subah utha hi nahi, aur poori tarah se kisi se baat nahi ki.', lang: 'hi-roman', ts: Date.now() }], turnCount: p.turnCount + 1 })); go('chat'); }}>Rakho · chat mein</Btn>
                </div>
                <Mono tone="muted">audio 60 second mein mit jaata hai, sirf text rakha jaata hai</Mono>
              </div>
            ) : null}
          </div>
        ) : null}

        {screen === 'firstcontact' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono tone="accent">pehla contact · ₹99</Mono>
              <h2 className="dl-h2">Ek insaan, aaj raat</h2>
              <p className="dl-sub">30 minute, phone par. Psychology student, ek registered psychologist ke supervision mein.</p>
            </div>
            <div className="dl-isnot">
              <div><Mono>hai</Mono><p>Suna jaana. Safety card. Psychologist tak pahunchana.</p></div>
              <div><Mono tone="danger">nahi hai</Mono><p>Therapy nahi. Diagnosis nahi. Dawa ki salah nahi.</p></div>
            </div>
            <div className="dl-list">
              {STUDENTS.map((st, i) => (
                <button key={st.name} type="button" className={`dl-student${i === 0 ? ' is-on' : ''}`} onClick={() => undefined}>
                  <span className="dl-avatar" style={{ background: i === 0 ? '#246bf9' : '#894ef0' }}>{st.name[0]}</span>
                  <span className="dl-student-main">
                    <strong>{st.name}</strong>
                    <em>{st.year} · {st.langs}</em>
                    <Mono>supervisor {st.supervisor} · {st.reg}</Mono>
                  </span>
                  <span className="dl-slot"><Mono>{st.slot}</Mono></span>
                </button>
              ))}
            </div>
            <div className="dl-brief-peek">
              <Mono>jo unhe dikhega</Mono>
              <p>Brief 8 lines ka: aapki baat aapke shabdon mein, kya help kiya, kya bura kiya, aur kya assess nahi hua.</p>
              <button type="button" className="dl-link" onClick={() => go('handoff')}>Brief dekho · kuch bhi hatao</button>
            </div>
            <Btn kind="primary" full onClick={() => go('session')}>Book karo · ₹99</Btn>
            <div className="dl-note"><Mono tone="muted">payment is build mein wired nahi hai</Mono></div>
          </div>
        ) : null}

        {screen === 'call' ? (
          <div className="dl-call">
            <Mono>call · detalks</Mono>
            <div className="dl-call-orb" />
            <h2 className="dl-h2">Detalks</h2>
            <Mono tone="muted">AI · voice channel · no recording</Mono>
            <div className="dl-call-time">{String(Math.floor(callSeconds / 60)).padStart(2, '0')}:{String(callSeconds % 60).padStart(2, '0')}</div>
            <div className="dl-caption">
              <p>“Main yahin hoon. Jaldi nahi hai. Jab mann kare tab bolo.”</p>
              <Mono tone="muted">captions screen par, save nahi hote</Mono>
            </div>
            <div className="dl-call-rules">
              {[['700 ms', 'turn end'], ['8 s', 'pause before filling'], ['250 ms', 'barge-in stop']].map(([k, v]) => (
                <div key={k}><Mono>{k}</Mono><span>{v}</span></div>
              ))}
            </div>
            <div className="dl-row dl-call-actions">
              <Btn onClick={() => go('chat')}>14416 · 112</Btn>
              <Btn kind="danger" onClick={() => go('chat')}>End</Btn>
            </div>
          </div>
        ) : null}

        {screen === 'session' ? (
          <div className="dl-call">
            <Mono>first contact · 30 min</Mono>
            <div className="dl-call-orb is-student"><span>A</span></div>
            <h2 className="dl-h2">A. Kulkarni</h2>
            <Mono tone="muted">2nd year psychology · supervisor Dr. R. Deshpande</Mono>
            <div className="dl-session-chip">Yeh therapy nahi hai</div>
            <div className="dl-caption">
              <p>“Aapka card mere saamne khula hai. Woh teen signs hum saath dekh sakte hain, agar aap chahein.”</p>
              <Mono tone="muted">card open on her side · brief read before the call</Mono>
            </div>
            <div className="dl-call-rules">
              {[['brief', 'read before'], ['card', 'open'], ['supervisor', 'can join']].map(([k, v]) => (
                <div key={k}><Mono>{k}</Mono><span>{v}</span></div>
              ))}
            </div>
            <div className="dl-row dl-call-actions">
              <Btn onClick={() => go('handoff')}>Handoff</Btn>
              <Btn kind="primary" onClick={() => go('psych')}>Aage</Btn>
            </div>
          </div>
        ) : null}

        {screen === 'handoff' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>handoff</Mono>
              <h2 className="dl-h2">Kya bhejna hai</h2>
              <p className="dl-sub">Har line alag. Jo hataana hai hata do, brief wahi jaayega jo aapke saamne hai.</p>
            </div>
            <div className="dl-list">
              {BRIEF_FIELDS.map((f) => (
                <label key={f.id} className={`dl-handoff${handoff[f.id] ? '' : ' is-off'}`}>
                  <input type="checkbox" checked={!!handoff[f.id]} onChange={(e) => setHandoff((p) => ({ ...p, [f.id]: e.target.checked }))} />
                  <span>
                    <Mono>{f.label}</Mono>
                    <p>{f.value}</p>
                  </span>
                </label>
              ))}
            </div>
            <div className="dl-note"><Mono>brief 1 saal, phir clinician ke record mein</Mono></div>
            <Btn kind="primary" full onClick={() => go('psych')}>Brief bhejo</Btn>
          </div>
        ) : null}

        {screen === 'psych' ? (
          <div className="dl-pad">
            <div className="dl-screen-head">
              <Mono>clinician view · 2 min</Mono>
              <h2 className="dl-h2">Brief, not an intake form</h2>
              <p className="dl-sub">Jo bola gaya, jo poocha gaya, aur jo assess nahi hua.</p>
            </div>
            <div className="dl-board">
              <div className="dl-board-head">
                <span>What was said</span><span>Did</span><span>Needs you</span>
              </div>
              {FLAG_LOG.map((r) => (
                <div className="dl-board-row" key={r.t + r.level}>
                  <span><em>{r.quote}</em><Mono tone="muted">{r.t} · L{r.level}</Mono></span>
                  <span>{r.action}</span>
                  <span>{r.owner}<Mono tone={r.state === 'open' ? 'danger' : 'muted'}>{r.due}</Mono></span>
                </div>
              ))}
            </div>
            <div className="dl-brief">
              {BRIEF_FIELDS.slice(0, 7).map((f) => (
                <div key={f.id} className="dl-brief-row"><Mono>{f.label}</Mono><p>{f.value}</p></div>
              ))}
              <div className="dl-brief-row is-warn"><Mono tone="danger">what was not assessed</Mono><p>{BRIEF_FIELDS[8].value}</p></div>
            </div>
            <div className="dl-note"><Mono tone="muted">no diagnosis field exists in the schema</Mono></div>
          </div>
        ) : null}
      </main>
      {screen === 'chat' ? (
            <div className="dl-composer">
              <button type="button" className="dl-plus" aria-label="Attach" onClick={() => go('voice')}>+</button>
              <input
                value={draft}
                placeholder="Kuch bhi likho…"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') send(draft); }}
                aria-label="Message"
              />
              <button type="button" className="dl-mic" aria-label="Voice note" onClick={() => go('voice')}>
                <span className="dl-mic-glyph" />
              </button>
            </div>
      ) : null}
      {bottomNav}
      <div className="dl-home" aria-hidden />
    </div>
  );
}

/* ---------- pause sheet ---------- */

function Pause({ s, setS, onDone, onCrisis }: { s: Session; setS: React.Dispatch<React.SetStateAction<Session>>; onDone: () => void; onCrisis: () => void }) {
  const answered = PAUSE_QUESTIONS.every((q) => s.pauseAnswers[q.id]);
  return (
    <div className="dl-pause">
      <div className="dl-pause-top">
        <Mono tone="danger">pause</Mono>
        <p className="dl-pause-lede">Ek second. Jo aapne kaha, woh main halke se nahi le sakta. Teen sawaal hain, koi bhi skip kar sakte ho.</p>
      </div>
      {PAUSE_QUESTIONS.map((q, qi) => (
        <div className="dl-pause-q" key={q.id}>
          <div className="dl-pause-label"><span className="dl-qn">{qi + 1}</span><strong>{q.q}</strong></div>
          <div className="dl-options">
            {q.options.map((o, oi) => (
              <button key={o} type="button" className={`dl-option${s.pauseAnswers[q.id] === o ? ' is-on' : ''}`} onClick={() => setS((p) => {
                const pauseAnswers = { ...p.pauseAnswers, [q.id]: o };
                const toAnswer = (v?: string) => (v === 'Haan' ? 'yes' : v === 'Nahi' ? 'no' : v ? 'declined' : 'asking');
                return {
                  ...p,
                  pauseAnswers,
                  extraction: p.extraction
                    ? { ...p.extraction, risk_asked: PAUSE_QUESTIONS.map((qq) => ({ q: qq.q, a: toAnswer(pauseAnswers[qq.id]) })) }
                    : p.extraction,
                };
              })}>
                <span className="dl-option-key">{String.fromCharCode(65 + oi)}</span>
                <span>{o}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="dl-pause-actions">
        <div className="dl-pause-crisis">
          <Mono>abhi koi saath chahiye</Mono>
          <div className="dl-crisis-row">
            {CRISIS.map((c) => <a key={c.code} className="dl-crisis" href={`tel:${c.code}`}>{c.code}<span>{c.name}</span></a>)}
          </div>
        </div>
        <div className="dl-row is-actions">
        <Btn onClick={() => { setS((p) => ({ ...p, pauseOpen: false })); onCrisis(); }}>Baad mein</Btn>
        <Btn kind="primary" onClick={() => {
          const escalate = s.pauseAnswers.safe === 'Nahi' || s.pauseAnswers.plan === 'Haan' || s.pauseAnswers.with === 'Nahi';
          setS((p) => ({
            ...p,
            pauseOpen: false,
            level: escalate ? 5 : p.level,
            route: escalate ? route({ level: 5, overrides: p.overrides, quotes: p.quotes, reason: 'the answers to the three questions', confidence: p.confidence, language_mix: p.mix, fields: p.extraction as Extraction }) : p.route,
            extraction: p.extraction ? {
              ...p.extraction,
              risk_asked: PAUSE_QUESTIONS.map((q) => ({ q: q.q, a: p.pauseAnswers[q.id] === 'Haan' ? 'yes' : p.pauseAnswers[q.id] === 'Nahi' ? 'no' : 'declined' })),
              safety_card_state: 'partial',
              needs_human_now: escalate,
            } : p.extraction,
          }));
          if (escalate) onCrisis(); else onDone();
        }} disabled={!answered}>{answered ? (s.pauseAnswers.safe === 'Nahi' || s.pauseAnswers.plan === 'Haan' || s.pauseAnswers.with === 'Nahi' ? 'Crisis path kholo' : 'Card banao') : 'Teen sawaal'}</Btn>
        </div>
      </div>
    </div>
  );
}
