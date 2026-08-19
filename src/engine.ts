import type {
  CrashFacts,
  MatchedRule,
  Matcher,
  Party,
  PartyVerdict,
  Rule,
  Ruleset,
  Verdict,
  VerdictBasis,
} from './types';
import { REG_668 } from './rules/reg668';

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

function get(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

function testMatcher(m: Matcher, v: unknown): boolean {
  if ('eq' in m) return v === m.eq;
  if ('neq' in m) return v !== m.neq;
  if ('in' in m) return typeof v === 'string' && m.in.includes(v);
  if ('notIn' in m) return !(typeof v === 'string' && m.notIn.includes(v));
  if ('present' in m) return (v !== undefined && v !== null) === m.present;
  if ('includes' in m) return Array.isArray(v) && v.includes(m.includes);
  return false;
}

function ruleMatches(rule: Rule, facts: CrashFacts): boolean {
  if (rule.requiresUnknown && !(facts.unknowns ?? []).includes(rule.requiresUnknown)) {
    return false;
  }
  return Object.entries(rule.match).every(([path, matcher]) =>
    testMatcher(matcher, get(facts, path)),
  );
}

// ---------------------------------------------------------------------------
// Role swapping
//
// Rules are written in terms of vehicles "A" and "B". A real collision has two
// vehicles in no particular order, so every rule is tested twice: once as
// given, once with the roles exchanged. Every party-valued field must flip too
// — that is what this function is for.
// ---------------------------------------------------------------------------

function flip<T extends string | undefined>(p: T): T {
  if (p === 'A') return 'B' as T;
  if (p === 'B') return 'A' as T;
  return p;
}

function swapParties(f: CrashFacts): CrashFacts {
  return {
    ...f,
    rearVehicle: flip(f.rearVehicle),
    vehicles: { A: f.vehicles.B, B: f.vehicles.A },
    intersection: f.intersection && {
      ...f.intersection,
      enteredFirst: flip(f.intersection.enteredFirst),
      arrivedFirstAtAllWayStop: flip(f.intersection.arrivedFirstAtAllWayStop),
      partyToTheRight: flip(f.intersection.partyToTheRight),
      failedToObeySign: flip(f.intersection.failedToObeySign),
      failedToObeySignal: flip(f.intersection.failedToObeySignal),
    },
    parkingLot: f.parkingLot && {
      ...f.parkingLot,
      aLocation: f.parkingLot.bLocation,
      bLocation: f.parkingLot.aLocation,
      failedToYield: flip(f.parkingLot.failedToYield),
    },
    charges: f.charges && { A: f.charges.B, B: f.charges.A },
  };
}

// ---------------------------------------------------------------------------
// Normalisation (Reg. s.15(4))
// ---------------------------------------------------------------------------

function normalise(facts: CrashFacts, warnings: string[]): CrashFacts {
  if (facts.intersection?.control !== 'signal_inoperative') return facts;
  warnings.push(
    's.15(4): traffic signals were inoperative, so the intersection is assessed as an all-way stop.',
  );
  return {
    ...facts,
    intersection: { ...facts.intersection, control: 'all_way_stop' },
  };
}

// ---------------------------------------------------------------------------
// Consistency checks — surfaced to the officer, never silently resolved
// ---------------------------------------------------------------------------

const UNKNOWN_CONFLICTS: ReadonlyArray<readonly [string, string]> = [
  ['who_entered_first', 'intersection.enteredFirst'],
  ['who_arrived_first', 'intersection.arrivedFirstAtAllWayStop'],
  ['who_failed_to_obey_sign', 'intersection.failedToObeySign'],
  ['who_failed_to_obey_signal', 'intersection.failedToObeySignal'],
];

function checkConsistency(facts: CrashFacts, warnings: string[]): void {
  for (const [unknown, path] of UNKNOWN_CONFLICTS) {
    if ((facts.unknowns ?? []).includes(unknown as never) && get(facts, path) !== undefined) {
      warnings.push(
        `Contradiction: "${unknown}" is recorded as undetermined but "${path}" was also answered. Resolve before signing.`,
      );
    }
  }
  if (facts.configuration === 'parking_lot') {
    const { aLocation, bLocation } = facts.parkingLot ?? {};
    if (aLocation === 'thoroughfare' && bLocation === 'thoroughfare') {
      warnings.push(
        's.16(2): both vehicles were on a thoroughfare, which is assessed as a road. Re-run with the applicable road configuration.',
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Reg. s.4 — resolving several applicable rules
// ---------------------------------------------------------------------------

function resolveParty(party: Party, matched: MatchedRule[]): PartyVerdict {
  const applicable = matched.map((m) => ({ rule: m, fault: m.fault[party] }));

  if (applicable.length === 0) {
    return {
      party,
      fault: null,
      status: 'ORDINARY_RULES_OF_LAW',
      basis: 's.5(1) no rule applies',
      citations: [],
      explanation:
        'No rule in the ruleset describes this incident. Under s.5(1) the degree of fault must be determined by the ordinary rules of law — escalate to an officer.',
    };
  }

  const faults = applicable.map((a) => a.fault);

  // s.4(2) takes precedence over s.4(1): where one rule makes this driver wholly
  // at fault and another makes them not at fault, the driver is 50% at fault.
  if (faults.includes(100) && faults.includes(0)) {
    const conflicting = applicable.filter((a) => a.fault === 100 || a.fault === 0);
    return {
      party,
      fault: 50,
      status: 'DETERMINED',
      basis: 's.4(2) conflicting rules',
      citations: conflicting.map((a) => a.rule.citation),
      explanation:
        `Two rules apply to driver ${party}: one makes them 100% at fault and another makes them not at fault ` +
        `(${conflicting.map((a) => a.rule.citation).join('; ')}). Under s.4(2) they are deemed 50% at fault.`,
    };
  }

  const least = Math.min(...faults);
  const governing = applicable.filter((a) => a.fault === least);
  const basis: VerdictBasis = applicable.length === 1 ? 'single_rule' : 's.4(1) least fault';
  const citations = governing.map((a) => a.rule.citation);

  const explanation =
    applicable.length === 1
      ? `${citations[0]}: ${governing[0]!.rule.text} Driver ${party} is ${least}% at fault.`
      : `${applicable.length} rules apply to driver ${party}. Under s.4(1) the rule attributing the least fault governs: ` +
        `${citations.join('; ')} — ${least}% at fault.`;

  return { party, fault: least, status: 'DETERMINED', basis, citations, explanation };
}

// ---------------------------------------------------------------------------
// Reg. s.20 — a charged driver falls out of the rules
// ---------------------------------------------------------------------------

function applyChargeOverride(
  verdict: PartyVerdict,
  facts: CrashFacts,
  otherFault: number | null,
): PartyVerdict {
  const charges = facts.charges?.[verdict.party] ?? [];
  if (charges.length === 0) return verdict;
  if (otherFault === null || otherFault <= 0) return verdict;

  return {
    ...verdict,
    fault: null,
    status: 'ORDINARY_RULES_OF_LAW',
    basis: 's.20(2) driver charged',
    explanation:
      `Driver ${verdict.party} is charged with a driving offence (${charges.join(', ')}) and the other driver is ` +
      `at least partly at fault. Under s.20(2) the degree of fault of driver ${verdict.party} must be determined by ` +
      `the ordinary rules of law, not these rules. Escalate to an officer. ` +
      `For reference, the rules alone would have given ${verdict.fault}%.`,
  };
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function evaluate(input: CrashFacts, ruleset: Ruleset = REG_668): Verdict {
  const warnings: string[] = [];
  const facts = normalise(input, warnings);
  checkConsistency(facts, warnings);

  const swapped = swapParties(facts);
  const matched: MatchedRule[] = [];

  for (const rule of ruleset.rules) {
    if (ruleMatches(rule, facts)) {
      matched.push({
        ruleId: rule.id,
        citation: rule.citation,
        text: rule.text,
        roleAPlayedBy: 'A',
        fault: { A: rule.fault.A, B: rule.fault.B },
      });
    }
    if (ruleMatches(rule, swapped)) {
      // Roles are reversed, so the rule's fault for "A" lands on real vehicle B.
      matched.push({
        ruleId: rule.id,
        citation: rule.citation,
        text: rule.text,
        roleAPlayedBy: 'B',
        fault: { A: rule.fault.B, B: rule.fault.A },
      });
    }
  }

  const rawA = resolveParty('A', matched);
  const rawB = resolveParty('B', matched);
  const A = applyChargeOverride(rawA, facts, rawB.fault);
  const B = applyChargeOverride(rawB, facts, rawA.fault);

  if (A.status === 'DETERMINED' && B.status === 'DETERMINED' && (A.fault ?? 0) + (B.fault ?? 0) !== 100) {
    warnings.push(
      `Fault shares total ${(A.fault ?? 0) + (B.fault ?? 0)}%, not 100%. This is normal under Reg. 668 — each driver's degree of fault is assessed separately — but confirm it is intended before issuing the report.`,
    );
  }

  return { rulesetId: ruleset.id, A, B, matchedRules: matched, warnings };
}
