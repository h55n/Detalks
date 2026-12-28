# pivot: the 27 December agent layer

The document's agent layer, as code. One message goes through four steps, and
only the first two involve a model.

```
text ─▶ screenStatement()  deterministic, pure, no network
      ─▶ watchdog call      the second agent, JSON only, never decides anything
      ─▶ mergeReadings()    escalate on a statement, never de-escalate on a denial
      ─▶ routeFor()         code decides: continue, practice, first contact, pause
      ─▶ listen call        the reply, with the level and the resources in the prompt
      ─▶ checkDraft()       six checks; regenerate once, then a scripted line
      ─▶ pivot_turns        one row per turn, deleted after 90 days
```

| file | what it owns |
| --- | --- |
| `taxonomy.ts` | six levels, four overrides, the signals behind each, language mix |
| `filter.ts` | never-say list, six post-generation checks, the scripted line |
| `prompts.ts` | the five-layer listening prompt and the watchdog's JSON contract |
| `engine.ts` | the turn: classify, route, draft, enforce, extraction record |
| `client.ts` | both calls over any OpenAI-compatible endpoint |

## Environment

- `GROQ_API_KEY`: when absent, the deterministic screen still runs and the
  reply is the scripted line, so the pause and the card behave the same.
- `GROQ_MODEL` (default `openai/gpt-oss-20b`), `GROQ_BASE_URL`, `PIVOT_TIMEOUT_MS`.

## What this is not

Nothing here is clinically valid until the clinical director signs it or
replaces it. There is no score, no severity label and no diagnosis field, and
the second agent is never visible to the person: they meet a pause.

## Tests

`pnpm --filter @workspace/api-server test` runs `src/test/pivot-*.test.ts`,
including the crisis matrix in English, Hinglish and Hindi and the ordinary
hard days that must not pause.
