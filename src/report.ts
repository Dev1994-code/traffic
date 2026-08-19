import type { CrashFacts, Verdict } from './types';

/**
 * Plain-text rendering of a verdict. This is what the officer reads on screen
 * and what the PDF is built from — the reasoning must be legible to a driver
 * and defensible in a hearing, so every conclusion carries its citation.
 */
export function renderReport(facts: CrashFacts, verdict: Verdict, labels = { A: 'Vehicle A', B: 'Vehicle B' }): string {
  const lines: string[] = [];

  lines.push('FAULT DETERMINATION');
  lines.push(`Ruleset: ${verdict.rulesetId}`);
  lines.push('');
  lines.push(`Configuration: ${facts.configuration.replace(/_/g, ' ')}`);
  if (facts.collisionType) lines.push(`Collision type: ${facts.collisionType.replace(/_/g, ' ')}`);
  lines.push(`${labels.A}: ${facts.vehicles.A.manoeuvre.replace(/_/g, ' ')}`);
  lines.push(`${labels.B}: ${facts.vehicles.B.manoeuvre.replace(/_/g, ' ')}`);
  if (facts.unknowns?.length) {
    lines.push(`Undetermined at scene: ${facts.unknowns.join(', ')}`);
  }
  lines.push('');

  for (const party of ['A', 'B'] as const) {
    const v = verdict[party];
    const share = v.fault === null ? 'REFERRED — ordinary rules of law' : `${v.fault}% at fault`;
    lines.push(`${labels[party]}: ${share}`);
    lines.push(`  Basis: ${v.basis}`);
    if (v.citations.length) lines.push(`  Authority: ${v.citations.join('; ')}`);
    lines.push(`  ${v.explanation}`);
    lines.push('');
  }

  if (verdict.matchedRules.length) {
    lines.push('Rules considered:');
    for (const m of verdict.matchedRules) {
      const role = m.roleAPlayedBy === 'A' ? `${labels.A} as "A"` : `${labels.B} as "A"`;
      lines.push(`  - ${m.citation} (${role}) -> A ${m.fault.A}% / B ${m.fault.B}%`);
    }
    lines.push('');
  }

  if (verdict.warnings.length) {
    lines.push('REVIEW BEFORE SIGNING:');
    for (const w of verdict.warnings) lines.push(`  ! ${w}`);
    lines.push('');
  }

  lines.push('This determination is advisory. It applies a published rule table to the facts');
  lines.push('recorded by the attending officer and does not consider speed, driver attention,');
  lines.push('or any matter excluded by s.3 of the ruleset.');

  return lines.join('\n');
}
