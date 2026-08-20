import type { Ruleset } from '../types';

/**
 * Ontario Fault Determination Rules, R.R.O. 1990, Reg. 668 (O. Reg. 276/90),
 * sections 6 through 19, encoded verbatim.
 *
 * Sections 1-5 and 20 are engine semantics rather than scenarios and live in
 * engine.ts:
 *   s.1     centre line definition (documented on VehicleFacts.overCentreLine)
 *   s.2(2)  diagrams are illustrative only
 *   s.3     excluded considerations (reflected in the absence of those fields)
 *   s.4     resolution when several rules apply
 *   s.5     fall back to ordinary rules of law
 *   s.15(4) inoperative signals are treated as an all-way stop (normalisation)
 *   s.20    a charged driver falls out of the rules
 *
 * This object is pure data. Swapping jurisdictions means swapping this file.
 */
export const REG_668: Ruleset = {
  id: 'on-reg-668',
  jurisdiction: 'Ontario, Canada',
  source: 'R.R.O. 1990, Reg. 668 — https://www.ontario.ca/laws/regulation/900668',
  rules: [
    // -----------------------------------------------------------------------
    // s.6 — same direction, same lane: rear-end collisions
    //
    // Chain reactions are excluded: s.9 is a dedicated section that governs
    // those pairs and would otherwise collide with s.6 through s.4(2).
    // -----------------------------------------------------------------------
    {
      id: 's6(2)',
      citation: 'Reg. 668, s.6(2)',
      text: 'A is struck from the rear by B while travelling in the same direction and lane, and A is stopped or in forward motion.',
      match: {
        configuration: { eq: 'same_direction_same_lane' },
        collisionType: { eq: 'rear_end' },
        rearVehicle: { eq: 'B' },
        'context.chainReaction': { neq: true },
        'vehicles.A.manoeuvre': { in: ['stopped', 'forward'] },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's6(3)',
      citation: 'Reg. 668, s.6(3)',
      text: 'A is struck from the rear by B while A is turning to enter a side road, private road or driveway.',
      match: {
        configuration: { eq: 'same_direction_same_lane' },
        collisionType: { eq: 'rear_end' },
        rearVehicle: { eq: 'B' },
        'context.chainReaction': { neq: true },
        'vehicles.A.manoeuvre': { in: ['turning_left', 'turning_right'] },
        'vehicles.A.turningInto': { in: ['side_road', 'private_road', 'driveway'] },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's6(4)',
      citation: 'Reg. 668, s.6(4)',
      text: 'A is struck from the rear by B while A is in forward motion entering a parking place on either side of the road.',
      match: {
        configuration: { eq: 'same_direction_same_lane' },
        collisionType: { eq: 'rear_end' },
        rearVehicle: { eq: 'B' },
        'context.chainReaction': { neq: true },
        'vehicles.A.manoeuvre': { eq: 'entering_parking_space' },
      },
      fault: { A: 0, B: 100 },
    },

    // -----------------------------------------------------------------------
    // s.7 — B joining the road from a parking place, private road or driveway
    // -----------------------------------------------------------------------
    {
      id: 's7(2)',
      citation: 'Reg. 668, s.7(2)',
      text: 'B is leaving a parking place and A is passing the parking place.',
      match: {
        configuration: { eq: 'vehicle_entering_road' },
        'vehicles.B.manoeuvre': { eq: 'leaving_parking_space' },
        'vehicles.A.manoeuvre': { in: ['forward', 'overtaking'] },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's7(3)',
      citation: 'Reg. 668, s.7(3)',
      text: 'B is entering the road from a private road or driveway, A is passing it, and there are no traffic signals or signs.',
      match: {
        configuration: { eq: 'vehicle_entering_road' },
        'vehicles.B.manoeuvre': { eq: 'entering_road_from_private_road' },
        'vehicles.A.manoeuvre': { in: ['forward', 'overtaking'] },
        'context.trafficControlPresent': { eq: false },
      },
      fault: { A: 0, B: 100 },
    },

    // -----------------------------------------------------------------------
    // s.8 — controlled access road
    // -----------------------------------------------------------------------
    {
      id: 's8',
      citation: 'Reg. 668, s.8',
      text: 'A collides with B on a controlled access road while B is entering the road from an entrance lane.',
      match: {
        configuration: { eq: 'controlled_access_road' },
        'vehicles.B.manoeuvre': { eq: 'entering_road_from_entrance_lane' },
      },
      fault: { A: 0, B: 100 },
    },

    // -----------------------------------------------------------------------
    // s.9 — chain reaction. s.9(2): each pair is assessed independently, so the
    // pairwise engine below is the regulation's own primitive.
    // -----------------------------------------------------------------------
    {
      id: 's9(3)(b)',
      citation: 'Reg. 668, s.9(3)(b), s.9(4)(b)',
      text: 'In a chain reaction, the rearmost vehicle of a pair — the one that was not itself struck from behind — is 100 per cent at fault for that collision.',
      match: {
        configuration: { eq: 'same_direction_same_lane' },
        collisionType: { eq: 'rear_end' },
        rearVehicle: { eq: 'B' },
        'context.chainReaction': { eq: true },
        'vehicles.B.struckFromBehindByAnother': { neq: true },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's9(3)(a)',
      citation: 'Reg. 668, s.9(3)(a)',
      text: 'Chain reaction with all vehicles in motion: as between the lead vehicle A and the following vehicle B, where B was itself struck from behind, B is 50 per cent at fault.',
      match: {
        configuration: { eq: 'same_direction_same_lane' },
        collisionType: { eq: 'rear_end' },
        rearVehicle: { eq: 'B' },
        'context.chainReaction': { eq: true },
        'vehicles.A.manoeuvre': { eq: 'forward' },
        'vehicles.B.manoeuvre': { eq: 'forward' },
        'vehicles.B.struckFromBehindByAnother': { eq: true },
      },
      fault: { A: 0, B: 50 },
    },
    {
      id: 's9(4)(a)',
      citation: 'Reg. 668, s.9(4)(a)',
      text: 'Chain reaction where only the rearmost vehicle was in motion: as between the two stopped vehicles A and B, neither driver is at fault.',
      match: {
        configuration: { eq: 'same_direction_same_lane' },
        collisionType: { eq: 'rear_end' },
        rearVehicle: { eq: 'B' },
        'context.chainReaction': { eq: true },
        'vehicles.A.manoeuvre': { eq: 'stopped' },
        'vehicles.B.manoeuvre': { eq: 'stopped' },
        'vehicles.B.struckFromBehindByAnother': { eq: true },
      },
      fault: { A: 0, B: 0 },
    },

    // -----------------------------------------------------------------------
    // s.10 — same direction, adjacent lanes
    // -----------------------------------------------------------------------
    {
      id: 's10(2)',
      citation: 'Reg. 668, s.10(2)',
      text: 'Sideswipe in adjacent lanes travelling the same direction where neither vehicle changed lanes and both were on or over the centre line.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        collisionType: { eq: 'sideswipe' },
        'vehicles.A.manoeuvre': { neq: 'changing_lanes' },
        'vehicles.B.manoeuvre': { neq: 'changing_lanes' },
        'vehicles.A.overCentreLine': { eq: true },
        'vehicles.B.overCentreLine': { eq: true },
      },
      fault: { A: 50, B: 50 },
    },
    {
      id: 's10(3)',
      citation: 'Reg. 668, s.10(3)',
      text: 'Sideswipe in adjacent lanes travelling the same direction where the position of the vehicles on the road cannot be determined.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        collisionType: { eq: 'sideswipe' },
      },
      requiresUnknown: 'lane_positions',
      fault: { A: 50, B: 50 },
    },
    {
      id: 's10(4)',
      citation: 'Reg. 668, s.10(4)',
      text: 'B is changing lanes when the incident occurs.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        'vehicles.B.manoeuvre': { eq: 'changing_lanes' },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's10(5)',
      citation: 'Reg. 668, s.10(5)',
      text: 'A is turning left at an intersection and B is overtaking A to pass it.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        'vehicles.A.manoeuvre': { eq: 'turning_left' },
        'vehicles.A.turningInto': { eq: 'intersection' },
        'vehicles.B.manoeuvre': { eq: 'overtaking' },
      },
      fault: { A: 25, B: 75 },
    },
    {
      id: 's10(6)',
      citation: 'Reg. 668, s.10(6)',
      text: 'A is turning left into a private road or driveway and B is overtaking A to pass it.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        'vehicles.A.manoeuvre': { eq: 'turning_left' },
        'vehicles.A.turningInto': { in: ['private_road', 'driveway'] },
        'vehicles.B.manoeuvre': { eq: 'overtaking' },
      },
      fault: { A: 50, B: 50 },
    },
    {
      id: 's10(7)',
      citation: 'Reg. 668, s.10(7)',
      text: 'A is turning left into a private road or driveway and B is passing one or more vehicles stopped behind A.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        'vehicles.A.manoeuvre': { eq: 'turning_left' },
        'vehicles.A.turningInto': { in: ['private_road', 'driveway'] },
        'vehicles.B.manoeuvre': { eq: 'passing_stopped_vehicles' },
      },
      fault: { A: 0, B: 100 },
    },

    // -----------------------------------------------------------------------
    // s.11 — pile-up
    // -----------------------------------------------------------------------
    {
      id: 's11(2)',
      citation: 'Reg. 668, s.11(2)',
      text: 'Pile-up involving three or more vehicles travelling the same direction in adjacent lanes: each pair is 50/50.',
      match: {
        configuration: { eq: 'same_direction_adjacent_lanes' },
        'context.pileUp': { eq: true },
      },
      fault: { A: 50, B: 50 },
    },

    // -----------------------------------------------------------------------
    // s.12 — opposite directions
    // -----------------------------------------------------------------------
    {
      id: 's12(2)',
      citation: 'Reg. 668, s.12(2)',
      text: 'Sideswipe between vehicles travelling in opposite directions where neither changed lanes and both were on or over the centre line.',
      match: {
        configuration: { eq: 'opposite_directions' },
        collisionType: { eq: 'sideswipe' },
        'vehicles.A.manoeuvre': { neq: 'changing_lanes' },
        'vehicles.B.manoeuvre': { neq: 'changing_lanes' },
        'vehicles.A.overCentreLine': { eq: true },
        'vehicles.B.overCentreLine': { eq: true },
      },
      fault: { A: 50, B: 50 },
    },
    {
      id: 's12(3)',
      citation: 'Reg. 668, s.12(3)',
      text: 'Sideswipe between vehicles travelling in opposite directions where the position of the vehicles on the road cannot be determined.',
      match: {
        configuration: { eq: 'opposite_directions' },
        collisionType: { eq: 'sideswipe' },
      },
      requiresUnknown: 'lane_positions',
      fault: { A: 50, B: 50 },
    },
    {
      id: 's12(4)',
      citation: 'Reg. 668, s.12(4)',
      text: 'B is over the centre line of the road when the incident occurs.',
      match: {
        configuration: { eq: 'opposite_directions' },
        'vehicles.B.overCentreLine': { eq: true },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's12(5)',
      citation: 'Reg. 668, s.12(5)',
      text: 'B turns left into the path of A.',
      match: {
        configuration: { eq: 'opposite_directions' },
        'vehicles.B.manoeuvre': { eq: 'turning_left' },
        'vehicles.B.turnedIntoPathOfOncoming': { eq: true },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's12(6)',
      citation: 'Reg. 668, s.12(6)',
      text: 'B is leaving a parking place or entering the road from a private road or driveway while A is overtaking to pass another vehicle.',
      match: {
        configuration: { eq: 'opposite_directions' },
        'vehicles.B.manoeuvre': { in: ['leaving_parking_space', 'entering_road_from_private_road'] },
        'vehicles.A.manoeuvre': { eq: 'overtaking' },
      },
      fault: { A: 0, B: 100 },
    },

    // -----------------------------------------------------------------------
    // s.13 — intersection with no signals or signs
    // -----------------------------------------------------------------------
    {
      id: 's13(2)',
      citation: 'Reg. 668, s.13(2)',
      text: 'At an uncontrolled intersection, A entered the intersection before B.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'none' },
        'intersection.enteredFirst': { eq: 'A' },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's13(3)',
      citation: 'Reg. 668, s.13(3)',
      text: 'At an uncontrolled intersection, both entered at the same time and A was to the right of B.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'none' },
        'intersection.enteredFirst': { eq: 'same_time' },
        'intersection.partyToTheRight': { eq: 'A' },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's13(4)',
      citation: 'Reg. 668, s.13(4)',
      text: 'At an uncontrolled intersection, it cannot be established which vehicle entered first.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'none' },
      },
      requiresUnknown: 'who_entered_first',
      fault: { A: 50, B: 50 },
    },

    // -----------------------------------------------------------------------
    // s.14 — intersection with traffic signs
    // -----------------------------------------------------------------------
    {
      id: 's14(2)',
      citation: 'Reg. 668, s.14(2)',
      text: 'B fails to obey a stop sign, yield sign or similar sign, flares or other signals on the ground.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { in: ['stop_sign', 'yield_sign', 'all_way_stop'] },
        'intersection.failedToObeySign': { eq: 'B' },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's14(3)',
      citation: 'Reg. 668, s.14(3)',
      text: 'Both drivers fail to obey a stop sign.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { in: ['stop_sign', 'all_way_stop'] },
        'intersection.failedToObeySign': { eq: 'both' },
      },
      fault: { A: 50, B: 50 },
    },
    {
      id: 's14(4)',
      citation: 'Reg. 668, s.14(4)',
      text: 'It cannot be established which driver failed to obey a stop sign.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { in: ['stop_sign', 'yield_sign', 'all_way_stop'] },
      },
      requiresUnknown: 'who_failed_to_obey_sign',
      fault: { A: 50, B: 50 },
    },
    {
      id: 's14(5)',
      citation: 'Reg. 668, s.14(5)',
      text: 'At an all-way stop, A arrives first and stops.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'all_way_stop' },
        'intersection.arrivedFirstAtAllWayStop': { eq: 'A' },
        'intersection.firstArrivalStopped': { eq: true },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's14(6)',
      citation: 'Reg. 668, s.14(6)',
      text: 'At an all-way stop, both arrive at the same time and stop, with A to the right of B.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'all_way_stop' },
        'intersection.arrivedFirstAtAllWayStop': { eq: 'same_time' },
        'intersection.bothStopped': { eq: true },
        'intersection.partyToTheRight': { eq: 'A' },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's14(7)',
      citation: 'Reg. 668, s.14(7)',
      text: 'It cannot be established which driver arrived at the all-way stop first.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'all_way_stop' },
      },
      requiresUnknown: 'who_arrived_first',
      fault: { A: 50, B: 50 },
    },

    // -----------------------------------------------------------------------
    // s.15 — intersection with traffic signals
    // (s.15(4), inoperative signals, is applied as a normalisation in engine.ts)
    // -----------------------------------------------------------------------
    {
      id: 's15(2)',
      citation: 'Reg. 668, s.15(2)',
      text: 'B fails to obey a traffic signal.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'traffic_signal' },
        'intersection.failedToObeySignal': { eq: 'B' },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's15(3)',
      citation: 'Reg. 668, s.15(3)',
      text: 'It cannot be established whether either driver failed to obey a traffic signal.',
      match: {
        configuration: { eq: 'intersection' },
        'intersection.control': { eq: 'traffic_signal' },
      },
      requiresUnknown: 'who_failed_to_obey_signal',
      fault: { A: 50, B: 50 },
    },

    // -----------------------------------------------------------------------
    // s.16 — parking lots
    // -----------------------------------------------------------------------
    {
      id: 's16(3)',
      citation: 'Reg. 668, s.16(3)',
      text: 'A is leaving a feeder lane and fails to yield the right of way to B on a thoroughfare.',
      match: {
        configuration: { eq: 'parking_lot' },
        'vehicles.A.manoeuvre': { eq: 'leaving_feeder_lane' },
        'parkingLot.bLocation': { eq: 'thoroughfare' },
        'parkingLot.failedToYield': { eq: 'A' },
      },
      fault: { A: 100, B: 0 },
    },
    {
      id: 's16(4)',
      citation: 'Reg. 668, s.16(4)',
      text: 'A is leaving a parking space and fails to yield the right of way to B on a feeder lane or thoroughfare.',
      match: {
        configuration: { eq: 'parking_lot' },
        'vehicles.A.manoeuvre': { eq: 'leaving_parking_space' },
        'parkingLot.bLocation': { in: ['feeder_lane', 'thoroughfare'] },
        'parkingLot.failedToYield': { eq: 'A' },
      },
      fault: { A: 100, B: 0 },
    },

    // -----------------------------------------------------------------------
    // s.17 — parked vehicles
    // -----------------------------------------------------------------------
    {
      id: 's17(1)',
      citation: 'Reg. 668, s.17(1)',
      text: 'A is parked when it is struck by B.',
      match: {
        configuration: { eq: 'stationary_vehicle_struck' },
        'vehicles.A.manoeuvre': { eq: 'parked' },
        // s.17(2) is the carve-out; see README "Interpretations".
        'vehicles.A.illegallyParked': { neq: true },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's17(1)-within-municipality',
      citation: 'Reg. 668, s.17(1)',
      text: 'A is parked when it is struck by B. A was parked unlawfully, but within a city, town or village, so the s.17(2) exception does not apply.',
      match: {
        configuration: { eq: 'stationary_vehicle_struck' },
        'vehicles.A.manoeuvre': { in: ['parked', 'stopped', 'standing'] },
        'vehicles.A.illegallyParked': { eq: true },
        'context.outsideCityTownOrVillage': { neq: true },
      },
      fault: { A: 0, B: 100 },
    },
    {
      id: 's17(2)',
      citation: 'Reg. 668, s.17(2)',
      text: 'A is illegally parked, stopped or standing when struck by B, and the incident occurs outside a city, town or village.',
      match: {
        configuration: { eq: 'stationary_vehicle_struck' },
        'vehicles.A.manoeuvre': { in: ['parked', 'stopped', 'standing'] },
        'vehicles.A.illegallyParked': { eq: true },
        'context.outsideCityTownOrVillage': { eq: true },
      },
      fault: { A: 100, B: 0 },
    },

    // -----------------------------------------------------------------------
    // s.18 — disobeying a direction or sign. Applies in any configuration.
    // -----------------------------------------------------------------------
    {
      id: 's18(a)',
      citation: 'Reg. 668, s.18(a)',
      text: "A fails to obey a police officer's direction.",
      match: { 'vehicles.A.disobeyed': { includes: 'police_direction' } },
      fault: { A: 100, B: 0 },
    },
    {
      id: 's18(b)',
      citation: 'Reg. 668, s.18(b)',
      text: 'A fails to obey a do not enter sign.',
      match: { 'vehicles.A.disobeyed': { includes: 'do_not_enter_sign' } },
      fault: { A: 100, B: 0 },
    },
    {
      id: 's18(c)',
      citation: 'Reg. 668, s.18(c)',
      text: 'A fails to obey a prohibited passing sign.',
      match: { 'vehicles.A.disobeyed': { includes: 'prohibited_passing_sign' } },
      fault: { A: 100, B: 0 },
    },
    {
      id: 's18(d)',
      citation: 'Reg. 668, s.18(d)',
      text: 'A fails to obey a prohibited turn sign.',
      match: { 'vehicles.A.disobeyed': { includes: 'prohibited_turn_sign' } },
      fault: { A: 100, B: 0 },
    },

    // -----------------------------------------------------------------------
    // s.19 — reversing, U-turns, doors. Applies in any configuration.
    // -----------------------------------------------------------------------
    {
      id: 's19(a)',
      citation: 'Reg. 668, s.19(a)',
      text: 'The incident occurs when A is backing up.',
      match: { 'vehicles.A.manoeuvre': { eq: 'backing_up' } },
      fault: { A: 100, B: 0 },
    },
    {
      id: 's19(b)',
      citation: 'Reg. 668, s.19(b)',
      text: 'The incident occurs when A is making a U-turn.',
      match: { 'vehicles.A.manoeuvre': { eq: 'u_turn' } },
      fault: { A: 100, B: 0 },
    },
    {
      id: 's19(c)',
      citation: 'Reg. 668, s.19(c)',
      text: 'The driver of, or a passenger in, A opens the vehicle door or leaves the door open.',
      match: { 'vehicles.A.doorOpenedOrLeftOpen': { eq: true } },
      fault: { A: 100, B: 0 },
    },
  ],
};
