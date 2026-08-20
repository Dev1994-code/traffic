import { evaluate } from './engine';
import { renderReport } from './report';
import type { CrashFacts } from './types';

/**
 * Three scenarios an officer would actually meet at a roadside, run end to end.
 * `npm run demo`
 */
const SCENARIOS: Array<{ title: string; labels: { A: string; B: string }; facts: CrashFacts }> = [
  {
    title: 'Rear-end at a queue',
    labels: { A: 'Toyota Vitz (2 AA 418 CD)', B: 'Isuzu truck (3 AA 077 BK)' },
    facts: {
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      vehicles: { A: { manoeuvre: 'stopped' }, B: { manoeuvre: 'forward' } },
    },
  },
  {
    title: 'Left turn against an overtaking vehicle',
    labels: { A: 'Corolla (2 AA 512 GH)', B: 'Minibus (1 AA 233 MK)' },
    facts: {
      configuration: 'same_direction_adjacent_lanes',
      vehicles: {
        A: { manoeuvre: 'turning_left', turningInto: 'intersection' },
        B: { manoeuvre: 'overtaking' },
      },
    },
  },
  {
    title: 'Uncontrolled junction, no witnesses, entry order not established',
    labels: { A: 'Hilux (3 OR 190 TS)', B: 'Bajaj (1 AA 604 QP)' },
    facts: {
      configuration: 'intersection',
      intersection: { control: 'none' },
      unknowns: ['who_entered_first'],
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    },
  },
];

for (const { title, labels, facts } of SCENARIOS) {
  console.log('='.repeat(72));
  console.log(title.toUpperCase());
  console.log('='.repeat(72));
  console.log(renderReport(facts, evaluate(facts), labels));
  console.log('');
}
