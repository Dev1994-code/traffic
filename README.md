# crash-fault-engine

Deterministic collision fault-determination engine. Given the facts an officer can
establish at a roadside, it returns a fault percentage for each driver **with the
rule it relied on**.

This is layer 3 of the crash-investigation MVP. It contains no machine learning and
needs no training data — fault is a published rule table, not a prediction. The v0
ruleset is Ontario Reg. 668 because it is the only complete, free, machine-encodable
fault table in existence; the Ethiopian ruleset replaces it as a data file, not a
rewrite.

```bash
npm install
npm test      # 36 tests, one per section of the regulation plus the conflict rules
npm run demo  # three roadside scenarios rendered end to end
```

## The capture app

`web/` is the officer-facing PWA. Offline by design — the whole thing is 13 KB
gzipped and the rules evaluate on the device, because a roadside often has no
signal.

```bash
cd web && npm install && npm run dev
```

The flow is **where → which picture → follow-ups → who's who → photographs →
determination**.

Fact entry is a **picture grid**, not a form: 27 top-down collision diagrams,
tapped rather than described. This is how the European accident statement works
and how adjusters are trained. It is fast, it is language-independent (which
matters for Amharic, Oromo and Somali deployment), and the two drivers can see
the same picture and agree or object on the spot. Follow-up questions appear only
where the tapped picture is genuinely ambiguous — most tiles ask nothing at all.

Diagrams are drawn in code from SVG primitives in [web/src/diagram.ts](web/src/diagram.ts),
so the whole catalogue restyles at once and there are no image assets to ship.
Blue is always vehicle A, red is always vehicle B.

Two dev utilities, neither shipped in the bundle:

```bash
npx esbuild web/src/contact-sheet.ts --bundle --platform=node --outfile=/tmp/s.cjs && node /tmp/s.cjs > /tmp/s.svg
npx esbuild web/src/coverage.ts     --bundle --platform=node --outfile=/tmp/c.cjs && node /tmp/c.cjs
```

`contact-sheet` renders every diagram to one SVG for review. `coverage` walks
every tile through every reachable combination of its follow-up answers and
prints the verdict. Currently **55 of 56 paths reach a cited rule**; the one
referral is correct — s.7(3) only covers a driveway with no signs or signals, so
a signed driveway genuinely falls to s.5(1).

## Using it

```ts
import { evaluate, renderReport } from './src';

const facts = {
  configuration: 'same_direction_same_lane',
  collisionType: 'rear_end',
  rearVehicle: 'B',
  vehicles: { A: { manoeuvre: 'stopped' }, B: { manoeuvre: 'forward' } },
};

const verdict = evaluate(facts);
// verdict.A.fault === 0
// verdict.B.fault === 100
// verdict.B.citations === ['Reg. 668, s.6(2)']
console.log(renderReport(facts, verdict));
```

## The fact schema

Everything the 44 encoded rules need. Full definitions in [src/types.ts](src/types.ts).

| Field | Purpose |
|---|---|
| `configuration` | Which group of rules applies — same lane, adjacent lanes, opposite directions, intersection, parking lot, controlled access road, vehicle joining the road, parked vehicle struck |
| `collisionType` | `rear_end`, `sideswipe`, `right_angle`, `head_on`, `other` |
| `rearVehicle` | For a rear-end: which vehicle was following |
| `vehicles.A` / `.B` | Manoeuvre, turn target, over the centre line, illegally parked, door opened, signs disobeyed |
| `intersection` | Control type, who entered/arrived first, who was on the right, who disobeyed |
| `parkingLot` | Where each vehicle was, who failed to yield |
| `context` | Chain reaction, pile-up, outside a city/town/village, traffic control present |
| `unknowns` | Facts the officer could **not** establish |
| `charges` | Driving offences laid, per driver |

### `unknowns` is the important one

Sections 10(3), 12(3), 13(4), 14(4), 14(7) and 15(3) all say, in effect, "if it
cannot be established who did X, both drivers are 50% at fault." So recording an
honest *"I could not determine this"* produces a **valid, citable verdict** rather
than forcing the officer to guess. The UI must make "undetermined" as easy to tap as
any other answer — that is a legal feature, not a fallback.

If the officer marks something undetermined *and* answers it, the engine raises a
contradiction warning instead of silently picking one.

## What the engine does beyond lookup

- **Role swapping** — rules are written as "A" and "B"; every rule is tested both
  ways round, with all party-valued fields flipped.
- **s.4(1)** — where several rules apply to a driver, the one attributing the least
  fault governs.
- **s.4(2)** — where one rule makes a driver wholly at fault and another makes them
  not at fault, they are deemed 50% at fault. This takes precedence over s.4(1).
- **s.5(1)** — no rule matches ⇒ status `ORDINARY_RULES_OF_LAW`, fault `null`.
  The engine never guesses.
- **s.15(4)** — inoperative signals are normalised to an all-way stop, and flagged.
- **s.20(2)** — a driver charged with impaired driving, excess blood alcohol, an
  indictable offence, refusing a breath sample, or speeding 16+ km/h over falls out
  of the rules entirely *if the other driver is wholly or partly at fault*.

Fault shares **need not total 100%.** Under Reg. 668 each driver's degree of fault is
assessed separately, and ss.9(4) and 17 produce 0/0 and 100/0 outcomes. The engine
warns when the total is not 100 rather than normalising it away.

## Interpretations

One place the encoding departs from a literal reading, deliberately:

- **s.17(1) is restricted to lawfully parked vehicles.** Read literally, s.17(1)
  ("A is parked when struck by B ⇒ B 100%") also covers the illegally-parked case of
  s.17(2), and s.4 would then reduce s.17(2) to a dead letter. s.17(2) is treated as
  a carve-out, which is how insurers apply it.

## Known gaps

- **s.16(2)** — where both vehicles are on a parking-lot thoroughfare, the regulation
  says to assess it as a road. The engine emits a warning telling the caller to re-run
  with the applicable road configuration; it does not do this automatically.
- **s.7(3)** requires `context.trafficControlPresent === false` to be recorded
  explicitly. Leaving it unset means the rule does not fire. This fails closed on
  purpose — the officer must affirmatively state there were no signs or signals.
- Three-or-more-vehicle collisions are handled pairwise, which is what s.9(2)
  directs. The caller is responsible for enumerating the pairs.
- Pedestrians and cyclists are out of scope for v0.

## Porting to Ethiopian law

`src/rules/reg668.ts` is pure data — no functions, no imports beyond a type. It
serialises to JSON unchanged. To port:

1. Keep [src/engine.ts](src/engine.ts) as is if the target law has equivalents of
   ss.4 and 5 (most codified fault schemes do). Otherwise adjust `resolveParty`.
2. Write `src/rules/et-<reg>.ts` against the same `Ruleset` type, citing
   Proclamation 1274/2022 and Road Transport Traffic Control CoM Reg. 557/2016 EC.
3. Pass it as the second argument: `evaluate(facts, ET_RULES)`.

Extend `Configuration` / `Manoeuvre` only where the Ethiopian rules genuinely need a
distinction Ontario's do not.

## Source

Ontario Fault Determination Rules, R.R.O. 1990, Reg. 668 (O. Reg. 276/90) —
<https://www.ontario.ca/laws/regulation/900668>

The determination this engine produces is **advisory**. It applies a rule table to
officer-recorded facts. It does not observe speed, driver attention, signal state at
the moment of entry, or anything else excluded by s.3.
