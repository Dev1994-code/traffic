/**
 * The fact schema an officer must establish at the scene.
 *
 * Deliberately small. Ontario Reg. 668 s.3 excludes weather, road conditions,
 * visibility, pedestrian actions, and the point of contact on the vehicle from
 * fault determination — so none of those appear here. Everything below is a
 * fact that can be established from rest positions, road furniture, and short
 * driver statements.
 */

export type Party = 'A' | 'B';

/** Party-valued answers that also permit "both" / "neither" / "same time". */
export type PartyAnswer = Party | 'both' | 'neither' | 'same_time';

export type Configuration =
  /** Both travelling the same way, one behind the other. Reg. ss.6-9. */
  | 'same_direction_same_lane'
  /** Both travelling the same way, side by side. Reg. ss.10-11. */
  | 'same_direction_adjacent_lanes'
  /** Travelling towards each other. Reg. s.12. */
  | 'opposite_directions'
  /** Collision within an intersection. Reg. ss.13-15. */
  | 'intersection'
  /** Within a parking lot. Reg. s.16. */
  | 'parking_lot'
  /** Highway / expressway with entrance lanes. Reg. s.8. */
  | 'controlled_access_road'
  /** One vehicle joining the road from a parking place, private road or driveway. Reg. s.7. */
  | 'vehicle_entering_road'
  /** One vehicle was parked/stopped and was struck. Reg. s.17. */
  | 'stationary_vehicle_struck';

export type Manoeuvre =
  | 'stopped'
  | 'standing'
  | 'parked'
  | 'forward'
  | 'turning_left'
  | 'turning_right'
  | 'changing_lanes'
  | 'overtaking'
  | 'passing_stopped_vehicles'
  | 'backing_up'
  | 'u_turn'
  | 'entering_parking_space'
  | 'leaving_parking_space'
  | 'leaving_feeder_lane'
  | 'entering_road_from_private_road'
  | 'entering_road_from_entrance_lane';

/** What the vehicle was turning into, when `manoeuvre` is a turn. */
export type TurnTarget =
  | 'intersection'
  | 'side_road'
  | 'private_road'
  | 'driveway'
  | 'parking_place';

/** Reg. s.18 — signs and directions whose breach puts the breaching driver 100% at fault. */
export type Disobeyed =
  | 'police_direction'
  | 'do_not_enter_sign'
  | 'prohibited_passing_sign'
  | 'prohibited_turn_sign';

/** Reg. s.20(1) — charges that push the case out of the rules entirely. */
export type DrivingOffence =
  | 'impaired_by_alcohol_or_drug'
  | 'over_legal_blood_alcohol_limit'
  | 'indictable_offence'
  | 'refused_breath_sample'
  | 'speeding_16kmh_or_more_over';

/**
 * Facts the officer could NOT establish. The regulation has explicit rules for
 * several of these (ss.10(3), 12(3), 13(4), 14(4), 14(7), 15(3)), so recording
 * an honest "unknown" produces a valid verdict rather than a guess.
 */
export type Unknown =
  | 'lane_positions'
  | 'who_entered_first'
  | 'who_arrived_first'
  | 'who_failed_to_obey_sign'
  | 'who_failed_to_obey_signal';

export type IntersectionControl =
  | 'none'
  | 'stop_sign'
  | 'yield_sign'
  | 'all_way_stop'
  | 'traffic_signal'
  | 'signal_inoperative';

export type ParkingLotLocation = 'thoroughfare' | 'feeder_lane' | 'parking_space';

export interface VehicleFacts {
  manoeuvre: Manoeuvre;
  turningInto?: TurnTarget;
  /** On or over the centre line as defined in Reg. s.1. */
  overCentreLine?: boolean;
  /** Reg. s.17(2). */
  illegallyParked?: boolean;
  /** Reg. s.12(5) — turned across the path of oncoming traffic. */
  turnedIntoPathOfOncoming?: boolean;
  /** Reg. s.19(c). */
  doorOpenedOrLeftOpen?: boolean;
  /** Reg. s.9 — this vehicle was itself struck from behind by a further vehicle. */
  struckFromBehindByAnother?: boolean;
  disobeyed?: Disobeyed[];
}

export interface IntersectionFacts {
  control: IntersectionControl;
  enteredFirst?: PartyAnswer;
  arrivedFirstAtAllWayStop?: PartyAnswer;
  /** Which vehicle was to the right of the other while in the intersection. */
  partyToTheRight?: Party;
  failedToObeySign?: PartyAnswer;
  failedToObeySignal?: PartyAnswer;
  /** Reg. s.14(5) — the first-arriving vehicle actually came to a stop. */
  firstArrivalStopped?: boolean;
  /** Reg. s.14(6) — both vehicles arrived together and both stopped. */
  bothStopped?: boolean;
}

export interface ParkingLotFacts {
  aLocation: ParkingLotLocation;
  bLocation: ParkingLotLocation;
  failedToYield?: Party;
}

export interface ContextFacts {
  /** Reg. s.9 — three or more vehicles, same direction, same lane. */
  chainReaction?: boolean;
  /** Reg. s.11 — three or more vehicles, same direction, adjacent lanes. */
  pileUp?: boolean;
  /** Reg. s.17(2) applies only outside a city, town or village. */
  outsideCityTownOrVillage?: boolean;
  /** Reg. s.7(3) applies only where there are no traffic signals or signs. */
  trafficControlPresent?: boolean;
}

export interface CrashFacts {
  configuration: Configuration;
  collisionType?: 'rear_end' | 'sideswipe' | 'right_angle' | 'head_on' | 'other';
  /** For a rear-end collision: which vehicle was the following one. */
  rearVehicle?: Party;
  vehicles: { A: VehicleFacts; B: VehicleFacts };
  intersection?: IntersectionFacts;
  parkingLot?: ParkingLotFacts;
  context?: ContextFacts;
  unknowns?: Unknown[];
  charges?: { A?: DrivingOffence[]; B?: DrivingOffence[] };
}

// ---------------------------------------------------------------------------
// Ruleset
// ---------------------------------------------------------------------------

/**
 * A condition on a dotted path into CrashFacts. Pure data — the whole ruleset
 * serialises to JSON, so a different jurisdiction is a different file, not a
 * different build.
 */
export type Matcher =
  | { eq: string | number | boolean }
  | { in: readonly string[] }
  | { neq: string | number | boolean }
  | { notIn: readonly string[] }
  | { present: boolean }
  | { includes: string };

export interface Rule {
  /** Stable identifier, e.g. "s6(2)". */
  id: string;
  /** Human citation rendered into the report. */
  citation: string;
  /** The regulation's own words, lightly trimmed. */
  text: string;
  /** All conditions must hold. Paths are dotted, e.g. "vehicles.A.manoeuvre". */
  match: Record<string, Matcher>;
  /** Officer-recorded unknowns this rule requires. */
  requiresUnknown?: Unknown;
  /** Fault attributed to each role by this rule. */
  fault: { A: number; B: number };
}

export interface Ruleset {
  id: string;
  jurisdiction: string;
  source: string;
  rules: Rule[];
}

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

export interface MatchedRule {
  ruleId: string;
  citation: string;
  text: string;
  /** Which real vehicle played role "A" in the rule as written. */
  roleAPlayedBy: Party;
  /** Fault this rule attributes to the real vehicles. */
  fault: { A: number; B: number };
}

export type VerdictBasis =
  | 'single_rule'
  | 's.4(1) least fault'
  | 's.4(2) conflicting rules'
  | 's.5(1) no rule applies'
  | 's.20(2) driver charged';

export interface PartyVerdict {
  party: Party;
  /** Percentage, or null when the rules hand the case back to ordinary law. */
  fault: number | null;
  status: 'DETERMINED' | 'ORDINARY_RULES_OF_LAW';
  basis: VerdictBasis;
  citations: string[];
  explanation: string;
}

export interface Verdict {
  rulesetId: string;
  A: PartyVerdict;
  B: PartyVerdict;
  matchedRules: MatchedRule[];
  /** Things a human must look at. Never silently swallowed. */
  warnings: string[];
}
