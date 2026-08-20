/**
 * Dev utility: walk every tile through every combination of its follow-up
 * answers and report the verdict.
 *
 * The point is to catch tiles whose facts do not reach a rule. A scenario that
 * falls through to s.5(1) is not necessarily a bug — the regulation genuinely
 * does not describe everything — but an unintended one means the tile is
 * mis-encoded, and an officer would meet a dead end at the roadside.
 *
 *   npx esbuild web/src/coverage.ts --bundle --platform=node --outfile=/tmp/cov.cjs
 *   node /tmp/cov.cjs
 */
import { evaluate } from '../../src/index';
import { SCENARIOS, buildFacts, visibleFollowUps, type Scenario } from './scenarios';

/** Every reachable set of answers for a scenario, honouring showIf chains. */
function answerSets(s: Scenario): Record<string, string>[] {
  let sets: Record<string, string>[] = [{}];
  for (let guard = 0; guard < 8; guard++) {
    const next: Record<string, string>[] = [];
    let grew = false;
    for (const set of sets) {
      const pending = visibleFollowUps(s, set).find((f) => set[f.id] === undefined);
      if (!pending) {
        next.push(set);
        continue;
      }
      grew = true;
      for (const opt of pending.options) next.push({ ...set, [pending.id]: opt.id });
    }
    sets = next;
    if (!grew) break;
  }
  return sets;
}

let referrals = 0;
let total = 0;

for (const s of SCENARIOS) {
  const lines: string[] = [];
  for (const answers of answerSets(s)) {
    const v = evaluate(buildFacts(s, answers));
    total++;
    const fmt = (p: 'A' | 'B') =>
      v[p].status === 'DETERMINED' ? `${v[p].fault}%` : 'REFERRED';
    const referred = v.A.status !== 'DETERMINED' || v.B.status !== 'DETERMINED';
    if (referred) referrals++;
    const key = Object.entries(answers).map(([k, x]) => `${k}=${x}`).join(' ') || '(no questions)';
    const cites = [...new Set([...v.A.citations, ...v.B.citations])].join(', ') || '—';
    lines.push(
      `    ${referred ? '!' : ' '} ${key.padEnd(46)} A ${fmt('A').padStart(8)}  B ${fmt('B').padStart(8)}   ${cites}`,
    );
  }
  console.log(`\n[${s.group}] ${s.title}`);
  console.log(lines.join('\n'));
}

console.log(`\n${total} paths, ${referrals} referred to ordinary rules of law.`);
