import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/engine';
import { renderReport } from '../src/report';
import type { CrashFacts } from '../src/types';

function faults(facts: CrashFacts): [number | null, number | null] {
  const v = evaluate(facts);
  return [v.A.fault, v.B.fault];
}

// --- s.6 rear-end ----------------------------------------------------------

test('s.6(2) rear-ended while stopped puts the following driver 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      vehicles: { A: { manoeuvre: 'stopped' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.6(2) applies with roles reversed when A is the following vehicle', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'A',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'stopped' } },
    }),
    [100, 0],
  );
});

test('s.6(3) rear-ended while turning into a driveway', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      vehicles: {
        A: { manoeuvre: 'turning_right', turningInto: 'driveway' },
        B: { manoeuvre: 'forward' },
      },
    }),
    [0, 100],
  );
});

// --- s.7, s.8 joining a road ----------------------------------------------

test('s.7(2) vehicle pulling out of a parking place is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'vehicle_entering_road',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'leaving_parking_space' } },
    }),
    [0, 100],
  );
});

test('s.8 vehicle entering a controlled access road from an entrance lane is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'controlled_access_road',
      vehicles: {
        A: { manoeuvre: 'forward' },
        B: { manoeuvre: 'entering_road_from_entrance_lane' },
      },
    }),
    [0, 100],
  );
});

// --- s.9 chain reaction ----------------------------------------------------

test('s.9(3)(a) a middle vehicle pushed into the car ahead is 50% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      context: { chainReaction: true },
      vehicles: {
        A: { manoeuvre: 'forward' },
        B: { manoeuvre: 'forward', struckFromBehindByAnother: true },
      },
    }),
    [0, 50],
  );
});

test('s.9(4)(a) when only the rearmost vehicle moved, the two stopped drivers are not at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      context: { chainReaction: true },
      vehicles: {
        A: { manoeuvre: 'stopped' },
        B: { manoeuvre: 'stopped', struckFromBehindByAnother: true },
      },
    }),
    [0, 0],
  );
});

test('s.9(3)(b) the vehicle that started the chain reaction is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      context: { chainReaction: true },
      vehicles: {
        A: { manoeuvre: 'stopped', struckFromBehindByAnother: true },
        B: { manoeuvre: 'forward' },
      },
    }),
    [0, 100],
  );
});

// --- s.10, s.11 adjacent lanes --------------------------------------------

test('s.10(4) lane change puts the changing driver 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_adjacent_lanes',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'changing_lanes' } },
    }),
    [0, 100],
  );
});

test('s.10(5) left turn at an intersection against an overtaking vehicle splits 25/75', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_adjacent_lanes',
      vehicles: {
        A: { manoeuvre: 'turning_left', turningInto: 'intersection' },
        B: { manoeuvre: 'overtaking' },
      },
    }),
    [25, 75],
  );
});

test('s.10(2) sideswipe with both vehicles over the centre line splits 50/50', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_adjacent_lanes',
      collisionType: 'sideswipe',
      vehicles: {
        A: { manoeuvre: 'forward', overCentreLine: true },
        B: { manoeuvre: 'forward', overCentreLine: true },
      },
    }),
    [50, 50],
  );
});

test('s.10(3) an honest "positions could not be determined" still yields a verdict', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_adjacent_lanes',
      collisionType: 'sideswipe',
      unknowns: ['lane_positions'],
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [50, 50],
  );
});

test('s.11(2) pile-up splits every pair 50/50', () => {
  assert.deepEqual(
    faults({
      configuration: 'same_direction_adjacent_lanes',
      context: { pileUp: true },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [50, 50],
  );
});

// --- s.12 opposite directions ---------------------------------------------

test('s.12(4) crossing the centre line is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'opposite_directions',
      vehicles: {
        A: { manoeuvre: 'forward', overCentreLine: false },
        B: { manoeuvre: 'forward', overCentreLine: true },
      },
    }),
    [0, 100],
  );
});

test('s.12(5) turning left across oncoming traffic is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'opposite_directions',
      vehicles: {
        A: { manoeuvre: 'forward' },
        B: { manoeuvre: 'turning_left', turnedIntoPathOfOncoming: true },
      },
    }),
    [0, 100],
  );
});

// --- s.13 uncontrolled intersection ---------------------------------------

test('s.13(2) the vehicle that entered the intersection second is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'none', enteredFirst: 'A' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.13(2) flips correctly when B entered first', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'none', enteredFirst: 'B' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [100, 0],
  );
});

test('s.13(3) simultaneous entry gives right of way to the vehicle on the right', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'none', enteredFirst: 'same_time', partyToTheRight: 'A' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.13(4) undetermined entry order splits 50/50', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'none' },
      unknowns: ['who_entered_first'],
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [50, 50],
  );
});

// --- s.14, s.15 controlled intersections ----------------------------------

test('s.14(2) running a stop sign is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'stop_sign', failedToObeySign: 'B' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.14(5) at an all-way stop, the driver who arrived and stopped first is not at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: {
        control: 'all_way_stop',
        arrivedFirstAtAllWayStop: 'A',
        firstArrivalStopped: true,
      },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.15(2) running a traffic signal is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'traffic_signal', failedToObeySignal: 'B' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.15(4) inoperative signals are assessed as an all-way stop, and this is flagged', () => {
  const verdict = evaluate({
    configuration: 'intersection',
    intersection: {
      control: 'signal_inoperative',
      arrivedFirstAtAllWayStop: 'A',
      firstArrivalStopped: true,
    },
    vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
  });
  assert.deepEqual([verdict.A.fault, verdict.B.fault], [0, 100]);
  assert.ok(verdict.warnings.some((w) => w.includes('s.15(4)')));
});

// --- s.16, s.17 parking ----------------------------------------------------

test('s.16(4) failing to yield when leaving a parking space is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'parking_lot',
      parkingLot: { aLocation: 'parking_space', bLocation: 'thoroughfare', failedToYield: 'A' },
      vehicles: { A: { manoeuvre: 'leaving_parking_space' }, B: { manoeuvre: 'forward' } },
    }),
    [100, 0],
  );
});

test('s.17(1) striking a lawfully parked vehicle is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'stationary_vehicle_struck',
      vehicles: { A: { manoeuvre: 'parked' }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

test('s.17(2) an illegally parked vehicle outside a town carries the whole fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'stationary_vehicle_struck',
      context: { outsideCityTownOrVillage: true },
      vehicles: { A: { manoeuvre: 'parked', illegallyParked: true }, B: { manoeuvre: 'forward' } },
    }),
    [100, 0],
  );
});

test('s.17(2) does not apply inside a town, so the striking driver stays 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'stationary_vehicle_struck',
      context: { outsideCityTownOrVillage: false },
      vehicles: { A: { manoeuvre: 'parked', illegallyParked: true }, B: { manoeuvre: 'forward' } },
    }),
    [0, 100],
  );
});

// --- s.18, s.19 configuration-independent rules ---------------------------

test('s.18(b) ignoring a do-not-enter sign is 100% at fault regardless of configuration', () => {
  assert.deepEqual(
    faults({
      configuration: 'intersection',
      intersection: { control: 'none' },
      vehicles: {
        A: { manoeuvre: 'forward', disobeyed: ['do_not_enter_sign'] },
        B: { manoeuvre: 'forward' },
      },
    }),
    [100, 0],
  );
});

test('s.19(a) backing up is 100% at fault', () => {
  assert.deepEqual(
    faults({
      configuration: 'parking_lot',
      parkingLot: { aLocation: 'feeder_lane', bLocation: 'feeder_lane' },
      vehicles: { A: { manoeuvre: 'backing_up' }, B: { manoeuvre: 'forward' } },
    }),
    [100, 0],
  );
});

// --- s.4 conflict resolution ----------------------------------------------

test('s.4(2) two rules pulling in opposite directions deem each driver 50% at fault', () => {
  const verdict = evaluate({
    configuration: 'same_direction_adjacent_lanes',
    vehicles: { A: { manoeuvre: 'backing_up' }, B: { manoeuvre: 'changing_lanes' } },
  });
  assert.deepEqual([verdict.A.fault, verdict.B.fault], [50, 50]);
  assert.equal(verdict.A.basis, 's.4(2) conflicting rules');
});

test('s.4(1) where rules do not conflict outright, the least-fault rule governs each driver', () => {
  const verdict = evaluate({
    configuration: 'same_direction_adjacent_lanes',
    context: { pileUp: true },
    vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'changing_lanes' } },
  });
  // s.11(2) gives 50/50, s.10(4) gives 0/100. Each driver takes the lesser.
  assert.deepEqual([verdict.A.fault, verdict.B.fault], [0, 50]);
  assert.equal(verdict.A.basis, 's.4(1) least fault');
  assert.equal(verdict.B.basis, 's.4(1) least fault');
});

// --- s.5, s.20 escape hatches ---------------------------------------------

test('s.5(1) an unmatched scenario is referred to ordinary rules of law, not guessed', () => {
  const verdict = evaluate({
    configuration: 'opposite_directions',
    vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
  });
  assert.equal(verdict.A.fault, null);
  assert.equal(verdict.A.status, 'ORDINARY_RULES_OF_LAW');
  assert.equal(verdict.B.status, 'ORDINARY_RULES_OF_LAW');
});

test('s.20(2) a charged driver falls out of the rules when the other driver is partly at fault', () => {
  const verdict = evaluate({
    configuration: 'same_direction_adjacent_lanes',
    charges: { A: ['speeding_16kmh_or_more_over'] },
    vehicles: {
      A: { manoeuvre: 'turning_left', turningInto: 'intersection' },
      B: { manoeuvre: 'overtaking' },
    },
  });
  assert.equal(verdict.A.status, 'ORDINARY_RULES_OF_LAW');
  assert.equal(verdict.A.basis, 's.20(2) driver charged');
  assert.equal(verdict.B.fault, 75);
});

test('s.20(2) does not fire when the other driver bears no fault', () => {
  const verdict = evaluate({
    configuration: 'same_direction_adjacent_lanes',
    charges: { B: ['impaired_by_alcohol_or_drug'] },
    vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'changing_lanes' } },
  });
  assert.equal(verdict.B.fault, 100);
  assert.equal(verdict.B.status, 'DETERMINED');
});

// --- consistency checks ----------------------------------------------------

test('contradicting an "undetermined" answer raises a warning rather than being ignored', () => {
  const verdict = evaluate({
    configuration: 'intersection',
    intersection: { control: 'none', enteredFirst: 'A' },
    unknowns: ['who_entered_first'],
    vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
  });
  assert.ok(verdict.warnings.some((w) => w.startsWith('Contradiction:')));
});

test('the report renders with citations and a limits disclaimer', () => {
  const facts: CrashFacts = {
    configuration: 'same_direction_same_lane',
    collisionType: 'rear_end',
    rearVehicle: 'B',
    vehicles: { A: { manoeuvre: 'stopped' }, B: { manoeuvre: 'forward' } },
  };
  const text = renderReport(facts, evaluate(facts));
  assert.match(text, /Reg\. 668, s\.6\(2\)/);
  assert.match(text, /100% at fault/);
  assert.match(text, /advisory/);
});
