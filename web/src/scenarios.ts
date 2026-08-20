import type { CrashFacts } from '../../src/types';
import {
  BLUE,
  EAST,
  NORTH,
  RED,
  SOUTH,
  WEST,
  car,
  hDivider,
  hRoad,
  impact,
  junction,
  parkingBays,
  scene,
  signal,
  stopSign,
  turnHint,
  vRoad,
} from './diagram';

export type Group = 'road' | 'junction' | 'parking';

export interface Option {
  id: string;
  label: string;
  /** Renders as the honest "I could not establish this" answer. */
  undetermined?: boolean;
  apply(f: CrashFacts): void;
}

export interface FollowUp {
  id: string;
  question: string;
  options: Option[];
  /** Only ask this once earlier answers make it relevant. */
  showIf?(answers: Record<string, string>): boolean;
}

export interface Scenario {
  id: string;
  group: Group;
  title: string;
  /** What each coloured vehicle represents. Shown when assigning plates. */
  roles: { A: string; B: string };
  draw(): string;
  base(): CrashFacts;
  followUps?: FollowUp[];
}

function mark(f: CrashFacts, u: NonNullable<CrashFacts['unknowns']>[number]): void {
  f.unknowns = [...(f.unknowns ?? []), u];
}

// Shared road geometry. East is rightwards; Ethiopia drives on the right, so
// eastbound traffic sits in the lower half of a two-way road.
const RY = 52;
const RH = 96;
const CENTRE = RY + RH / 2; // 100
const LANE_UP = 76;
const LANE_DOWN = 124;

const twoWay = () => [hRoad(RY, RH), hDivider(CENTRE, 'centre')];
const dualLane = () => [hRoad(RY, RH), hDivider(CENTRE, 'lane')];

export const SCENARIOS: Scenario[] = [
  // =========================================================================
  // ROAD
  // =========================================================================
  {
    id: 'rear-end',
    group: 'road',
    title: 'Struck from behind',
    roles: { A: 'The vehicle in front, that was hit', B: 'The vehicle behind, that struck it' },
    draw: () =>
      scene(
        ...twoWay(),
        car({ x: 160, y: LANE_DOWN, rot: EAST, color: BLUE }),
        car({ x: 84, y: LANE_DOWN, rot: EAST, color: RED, moving: true }),
        impact(122, LANE_DOWN),
      ),
    base: () => ({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      vehicles: { A: { manoeuvre: 'stopped' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'front-doing',
        question: 'What was the front vehicle doing?',
        options: [
          { id: 'stopped', label: 'Stopped in traffic', apply: (f) => (f.vehicles.A.manoeuvre = 'stopped') },
          { id: 'forward', label: 'Moving forward', apply: (f) => (f.vehicles.A.manoeuvre = 'forward') },
          {
            id: 'turning',
            label: 'Turning into a side road or driveway',
            apply: (f) => {
              f.vehicles.A.manoeuvre = 'turning_right';
              f.vehicles.A.turningInto = 'driveway';
            },
          },
          {
            id: 'parking',
            label: 'Pulling into a parking place',
            apply: (f) => (f.vehicles.A.manoeuvre = 'entering_parking_space'),
          },
        ],
      },
    ],
  },
  {
    id: 'chain-reaction',
    group: 'road',
    title: 'Chain reaction, three or more vehicles',
    roles: { A: 'The front vehicle of the pair you are recording', B: 'The vehicle behind it' },
    draw: () =>
      scene(
        ...twoWay(),
        car({ x: 192, y: LANE_DOWN, rot: EAST, color: BLUE }),
        car({ x: 122, y: LANE_DOWN, rot: EAST, color: RED }),
        car({ x: 48, y: LANE_DOWN, rot: EAST, muted: true, moving: true }),
        impact(157, LANE_DOWN),
        impact(85, LANE_DOWN),
      ),
    base: () => ({
      configuration: 'same_direction_same_lane',
      collisionType: 'rear_end',
      rearVehicle: 'B',
      context: { chainReaction: true },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'pair',
        question: 'Which two vehicles are you recording?',
        options: [
          {
            id: 'front-pair',
            label: 'A front pair — the rear one of these two was itself hit from behind',
            apply: (f) => (f.vehicles.B.struckFromBehindByAnother = true),
          },
          {
            id: 'rear-pair',
            label: 'The rearmost pair — the last vehicle started the chain',
            apply: (f) => (f.vehicles.B.struckFromBehindByAnother = false),
          },
        ],
      },
      {
        id: 'moving',
        question: 'Was traffic moving or stopped when it began?',
        showIf: (a) => a['pair'] === 'front-pair',
        options: [
          {
            id: 'all-moving',
            label: 'All vehicles were moving',
            apply: (f) => {
              f.vehicles.A.manoeuvre = 'forward';
              f.vehicles.B.manoeuvre = 'forward';
            },
          },
          {
            id: 'stopped',
            label: 'Traffic was stopped; only the last vehicle was moving',
            apply: (f) => {
              f.vehicles.A.manoeuvre = 'stopped';
              f.vehicles.B.manoeuvre = 'stopped';
            },
          },
        ],
      },
    ],
  },
  {
    id: 'lane-change',
    group: 'road',
    title: 'Lane change into another vehicle',
    roles: { A: 'The vehicle that stayed in its lane', B: 'The vehicle that changed lanes' },
    draw: () =>
      scene(
        ...dualLane(),
        turnHint('M 62 76 C 100 76 104 112 138 122', RED),
        car({ x: 156, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        car({ x: 98, y: 98, rot: EAST + 24, color: RED, moving: true }),
        impact(130, 114),
      ),
    base: () => ({
      configuration: 'same_direction_adjacent_lanes',
      collisionType: 'sideswipe',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'changing_lanes' } },
    }),
  },
  {
    id: 'sideswipe-same',
    group: 'road',
    title: 'Sideswipe, same direction, neither changed lanes',
    roles: { A: 'One vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        ...dualLane(),
        car({ x: 118, y: 90, rot: EAST, color: BLUE, moving: true }),
        car({ x: 96, y: 112, rot: EAST, color: RED, moving: true }),
        impact(112, 101),
      ),
    base: () => ({
      configuration: 'same_direction_adjacent_lanes',
      collisionType: 'sideswipe',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'positions',
        question: 'Where were the vehicles on the road?',
        options: [
          {
            id: 'both-over',
            label: 'Both were on or over the line between the lanes',
            apply: (f) => {
              f.vehicles.A.overCentreLine = true;
              f.vehicles.B.overCentreLine = true;
            },
          },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'lane_positions'),
          },
        ],
      },
    ],
  },
  {
    id: 'pile-up',
    group: 'road',
    title: 'Pile-up across several lanes',
    roles: { A: 'One vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        ...dualLane(),
        car({ x: 52, y: 86, rot: EAST + 14, muted: true }),
        car({ x: 100, y: 112, rot: EAST - 18, color: BLUE }),
        car({ x: 148, y: 88, rot: EAST + 24, color: RED }),
        car({ x: 196, y: 116, rot: EAST - 10, muted: true }),
        impact(124, 100),
      ),
    base: () => ({
      configuration: 'same_direction_adjacent_lanes',
      context: { pileUp: true },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
  },
  {
    id: 'overtake-left-turn',
    group: 'road',
    title: 'Overtaking a vehicle turning left at a junction',
    roles: { A: 'The vehicle turning left', B: 'The vehicle overtaking it' },
    draw: () =>
      scene(
        ...dualLane(),
        vRoad(126, 62),
        turnHint('M 134 124 C 134 100 144 76 158 46', BLUE),
        car({ x: 136, y: 118, rot: EAST - 45, color: BLUE }),
        car({ x: 92, y: LANE_UP, rot: EAST, color: RED, moving: true }),
        impact(124, 94),
      ),
    base: () => ({
      configuration: 'same_direction_adjacent_lanes',
      vehicles: {
        A: { manoeuvre: 'turning_left', turningInto: 'intersection' },
        B: { manoeuvre: 'overtaking' },
      },
    }),
  },
  {
    id: 'overtake-left-turn-driveway',
    group: 'road',
    title: 'Overtaking a vehicle turning into a driveway',
    roles: { A: 'The vehicle turning into the driveway', B: 'The vehicle overtaking it' },
    draw: () =>
      scene(
        ...twoWay(),
        `<rect x="132" y="0" width="48" height="52" fill="#9ca3af"/>`,
        turnHint('M 138 124 C 138 100 146 76 156 50', BLUE),
        car({ x: 138, y: 120, rot: EAST - 45, color: BLUE }),
        car({ x: 92, y: 76, rot: EAST, color: RED, moving: true }),
        impact(124, 92),
      ),
    base: () => ({
      configuration: 'same_direction_adjacent_lanes',
      vehicles: {
        A: { manoeuvre: 'turning_left', turningInto: 'driveway' },
        B: { manoeuvre: 'overtaking' },
      },
    }),
  },
  {
    id: 'passing-queue',
    group: 'road',
    title: 'Passing a stopped queue as a vehicle turns across',
    roles: { A: 'The vehicle turning across the queue', B: 'The vehicle passing the queue' },
    draw: () =>
      scene(
        ...twoWay(),
        `<rect x="150" y="0" width="52" height="52" fill="#9ca3af"/>`,
        turnHint('M 166 124 C 168 100 172 74 176 50', BLUE),
        car({ x: 168, y: 112, rot: EAST - 45, color: BLUE }),
        car({ x: 108, y: LANE_DOWN, rot: EAST, muted: true }),
        car({ x: 52, y: LANE_DOWN, rot: EAST, muted: true }),
        car({ x: 116, y: LANE_UP, rot: EAST, color: RED, moving: true }),
        impact(152, 90),
      ),
    base: () => ({
      configuration: 'same_direction_adjacent_lanes',
      vehicles: {
        A: { manoeuvre: 'turning_left', turningInto: 'driveway' },
        B: { manoeuvre: 'passing_stopped_vehicles' },
      },
    }),
  },
  {
    id: 'over-centre-line',
    group: 'road',
    title: 'Oncoming vehicle crossed the centre line',
    roles: { A: 'The vehicle that stayed in its lane', B: 'The vehicle that crossed the line' },
    draw: () =>
      scene(
        ...twoWay(),
        car({ x: 150, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        car({ x: 104, y: 106, rot: WEST - 16, color: RED, moving: true }),
        impact(128, 112),
      ),
    base: () => ({
      configuration: 'opposite_directions',
      collisionType: 'head_on',
      vehicles: {
        A: { manoeuvre: 'forward', overCentreLine: false },
        B: { manoeuvre: 'forward', overCentreLine: true },
      },
    }),
  },
  {
    id: 'sideswipe-opposite',
    group: 'road',
    title: 'Sideswipe with an oncoming vehicle',
    roles: { A: 'One vehicle', B: 'The oncoming vehicle' },
    draw: () =>
      scene(
        ...twoWay(),
        car({ x: 130, y: 110, rot: EAST, color: BLUE, moving: true }),
        car({ x: 100, y: 92, rot: WEST, color: RED, moving: true }),
        impact(116, 101),
      ),
    base: () => ({
      configuration: 'opposite_directions',
      collisionType: 'sideswipe',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'positions',
        question: 'Where were the vehicles on the road?',
        options: [
          {
            id: 'both-over',
            label: 'Both were on or over the centre line',
            apply: (f) => {
              f.vehicles.A.overCentreLine = true;
              f.vehicles.B.overCentreLine = true;
            },
          },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'lane_positions'),
          },
        ],
      },
    ],
  },
  {
    id: 'oncoming-left-turn',
    group: 'road',
    title: 'Oncoming vehicle turned left across your path',
    roles: { A: 'The vehicle going straight', B: 'The vehicle that turned across' },
    draw: () =>
      scene(
        junction(),
        turnHint('M 96 40 C 96 84 120 106 168 112', RED),
        car({ x: 122, y: 100, rot: SOUTH - 45, color: RED, moving: true }),
        car({ x: 144, y: 162, rot: NORTH, color: BLUE, moving: true }),
        impact(140, 126),
      ),
    base: () => ({
      configuration: 'opposite_directions',
      vehicles: {
        A: { manoeuvre: 'forward' },
        B: { manoeuvre: 'turning_left', turnedIntoPathOfOncoming: true },
      },
    }),
  },
  {
    id: 'pull-out-parking',
    group: 'road',
    title: 'Vehicle pulled out of a parking place',
    roles: { A: 'The vehicle already on the road', B: 'The vehicle pulling out' },
    draw: () =>
      scene(
        hRoad(RY, RH),
        parkingBays(28, RY - 36, 4),
        car({ x: 41, y: 33, rot: SOUTH, muted: true }),
        car({ x: 95, y: 48, rot: SOUTH - 28, color: RED, moving: true }),
        car({ x: 172, y: LANE_UP, rot: WEST, color: BLUE, moving: true }),
        impact(124, 68),
      ),
    base: () => ({
      configuration: 'vehicle_entering_road',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'leaving_parking_space' } },
    }),
  },
  {
    id: 'pull-out-driveway',
    group: 'road',
    title: 'Vehicle came out of a driveway or private road',
    roles: { A: 'The vehicle already on the road', B: 'The vehicle coming out' },
    draw: () =>
      scene(
        hRoad(RY, RH),
        `<rect x="74" y="0" width="52" height="52" fill="#9ca3af"/>`,
        car({ x: 100, y: 48, rot: SOUTH, color: RED, moving: true }),
        car({ x: 176, y: LANE_UP, rot: WEST, color: BLUE, moving: true }),
        impact(116, 68),
      ),
    base: () => ({
      configuration: 'vehicle_entering_road',
      vehicles: {
        A: { manoeuvre: 'forward' },
        B: { manoeuvre: 'entering_road_from_private_road' },
      },
    }),
    followUps: [
      {
        id: 'control',
        question: 'Were there traffic signs or signals at that point?',
        options: [
          {
            id: 'no',
            label: 'No signs or signals',
            apply: (f) => (f.context = { ...f.context, trafficControlPresent: false }),
          },
          {
            id: 'yes',
            label: 'There were signs or signals',
            apply: (f) => (f.context = { ...f.context, trafficControlPresent: true }),
          },
        ],
      },
    ],
  },
  {
    id: 'pull-out-vs-overtaker',
    group: 'road',
    title: 'Pulled out while an oncoming vehicle was overtaking',
    roles: { A: 'The overtaking vehicle', B: 'The vehicle pulling out' },
    draw: () =>
      scene(
        ...twoWay(),
        `<rect x="150" y="0" width="52" height="52" fill="#9ca3af"/>`,
        car({ x: 176, y: 48, rot: SOUTH, color: RED, moving: true }),
        car({ x: 108, y: LANE_UP, rot: EAST, color: BLUE, moving: true }),
        car({ x: 58, y: LANE_DOWN, rot: EAST, muted: true }),
        impact(164, 70),
      ),
    base: () => ({
      configuration: 'opposite_directions',
      vehicles: {
        A: { manoeuvre: 'overtaking' },
        B: { manoeuvre: 'entering_road_from_private_road' },
      },
    }),
  },
  {
    id: 'highway-merge',
    group: 'road',
    title: 'Vehicle joining a highway from an entrance lane',
    roles: { A: 'The vehicle already on the highway', B: 'The vehicle joining' },
    draw: () =>
      scene(
        hRoad(RY, RH),
        hDivider(CENTRE, 'lane'),
        `<path d="M 10 200 L 140 148 L 250 148 L 250 180 L 150 180 L 70 200 Z" fill="#9ca3af"/>`,
        car({ x: 112, y: 174, rot: EAST - 22, color: RED, moving: true }),
        car({ x: 176, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        impact(154, 146),
      ),
    base: () => ({
      configuration: 'controlled_access_road',
      vehicles: {
        A: { manoeuvre: 'forward' },
        B: { manoeuvre: 'entering_road_from_entrance_lane' },
      },
    }),
  },
  {
    id: 'parked-struck',
    group: 'road',
    title: 'Parked vehicle was struck',
    roles: { A: 'The parked vehicle', B: 'The moving vehicle' },
    draw: () =>
      scene(
        hRoad(RY, RH),
        parkingBays(54, RY - 36, 3),
        car({ x: 80, y: 33, rot: SOUTH, color: BLUE }),
        car({ x: 168, y: 74, rot: WEST - 18, color: RED, moving: true }),
        impact(104, 54),
      ),
    base: () => ({
      configuration: 'stationary_vehicle_struck',
      vehicles: { A: { manoeuvre: 'parked' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'legality',
        question: 'Was it lawfully parked, and where?',
        options: [
          { id: 'legal', label: 'Lawfully parked', apply: (f) => (f.vehicles.A.illegallyParked = false) },
          {
            id: 'illegal-town',
            label: 'Unlawfully parked, inside a city, town or village',
            apply: (f) => {
              f.vehicles.A.illegallyParked = true;
              f.context = { ...f.context, outsideCityTownOrVillage: false };
            },
          },
          {
            id: 'illegal-outside',
            label: 'Unlawfully parked, outside a city, town or village',
            apply: (f) => {
              f.vehicles.A.illegallyParked = true;
              f.context = { ...f.context, outsideCityTownOrVillage: true };
            },
          },
        ],
      },
    ],
  },
  {
    id: 'backing-up',
    group: 'road',
    title: 'Vehicle was reversing',
    roles: { A: 'The reversing vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        ...twoWay(),
        turnHint('M 108 112 L 74 112', BLUE),
        car({ x: 112, y: LANE_DOWN, rot: EAST, color: BLUE }),
        car({ x: 60, y: LANE_DOWN, rot: EAST, color: RED }),
        impact(86, LANE_DOWN),
      ),
    base: () => ({
      configuration: 'same_direction_same_lane',
      vehicles: { A: { manoeuvre: 'backing_up' }, B: { manoeuvre: 'stopped' } },
    }),
  },
  {
    id: 'u-turn',
    group: 'road',
    title: 'Vehicle was making a U-turn',
    roles: { A: 'The vehicle turning around', B: 'The other vehicle' },
    draw: () =>
      scene(
        ...twoWay(),
        turnHint('M 92 124 C 138 124 138 76 92 76', BLUE),
        car({ x: 128, y: 100, rot: NORTH, color: BLUE }),
        car({ x: 48, y: LANE_UP, rot: EAST, color: RED, moving: true }),
        impact(102, 80),
      ),
    base: () => ({
      configuration: 'opposite_directions',
      vehicles: { A: { manoeuvre: 'u_turn' }, B: { manoeuvre: 'forward' } },
    }),
  },
  {
    id: 'door',
    group: 'road',
    title: 'A door was opened into traffic',
    roles: { A: 'The stopped vehicle whose door opened', B: 'The passing vehicle' },
    draw: () =>
      scene(
        ...twoWay(),
        car({ x: 76, y: 134, rot: EAST, color: BLUE }),
        `<rect x="62" y="104" width="5" height="26" rx="2.5" fill="${BLUE}" transform="rotate(-32 64 128)"/>`,
        car({ x: 158, y: 104, rot: WEST, color: RED, moving: true }),
        impact(78, 108),
      ),
    base: () => ({
      configuration: 'same_direction_same_lane',
      vehicles: {
        A: { manoeuvre: 'stopped', doorOpenedOrLeftOpen: true },
        B: { manoeuvre: 'forward' },
      },
    }),
  },
  {
    id: 'disobeyed-sign',
    group: 'road',
    title: 'A sign or police direction was disobeyed',
    roles: { A: 'The vehicle that disobeyed', B: 'The other vehicle' },
    draw: () =>
      scene(
        ...twoWay(),
        `<circle cx="60" cy="40" r="15" fill="#dc2626"/><rect x="50" y="36" width="20" height="8" rx="2" fill="#fff"/>`,
        car({ x: 92, y: 100, rot: EAST, color: BLUE, moving: true }),
        car({ x: 168, y: 100, rot: WEST, color: RED, moving: true }),
        impact(130, 100),
      ),
    base: () => ({
      configuration: 'opposite_directions',
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'which',
        question: 'What was disobeyed?',
        options: [
          { id: 'police', label: "A police officer's direction", apply: (f) => (f.vehicles.A.disobeyed = ['police_direction']) },
          { id: 'no-entry', label: 'A do not enter sign', apply: (f) => (f.vehicles.A.disobeyed = ['do_not_enter_sign']) },
          { id: 'no-pass', label: 'A no overtaking sign', apply: (f) => (f.vehicles.A.disobeyed = ['prohibited_passing_sign']) },
          { id: 'no-turn', label: 'A no turn sign', apply: (f) => (f.vehicles.A.disobeyed = ['prohibited_turn_sign']) },
        ],
      },
    ],
  },

  // =========================================================================
  // JUNCTION
  // =========================================================================
  {
    id: 'junction-uncontrolled',
    group: 'junction',
    title: 'Junction with no signs or signals',
    roles: { A: 'One vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        junction(),
        car({ x: 116, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        car({ x: 144, y: 158, rot: NORTH, color: RED, moving: true }),
        impact(140, 130),
      ),
    base: () => ({
      configuration: 'intersection',
      collisionType: 'right_angle',
      intersection: { control: 'none' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'first',
        question: 'Which vehicle entered the junction first?',
        options: [
          { id: 'A', label: 'The blue vehicle', apply: (f) => (f.intersection!.enteredFirst = 'A') },
          { id: 'B', label: 'The red vehicle', apply: (f) => (f.intersection!.enteredFirst = 'B') },
          { id: 'same', label: 'They entered together', apply: (f) => (f.intersection!.enteredFirst = 'same_time') },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'who_entered_first'),
          },
        ],
      },
      {
        id: 'right',
        question: 'Which vehicle was on the right of the other?',
        showIf: (a) => a['first'] === 'same',
        options: [
          { id: 'A', label: 'The blue vehicle', apply: (f) => (f.intersection!.partyToTheRight = 'A') },
          { id: 'B', label: 'The red vehicle', apply: (f) => (f.intersection!.partyToTheRight = 'B') },
        ],
      },
    ],
  },
  {
    id: 'junction-stop-sign',
    group: 'junction',
    title: 'Junction with a stop or yield sign',
    roles: { A: 'One vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        junction(),
        stopSign(184, 152),
        car({ x: 116, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        car({ x: 144, y: 158, rot: NORTH, color: RED, moving: true }),
        impact(140, 130),
      ),
    base: () => ({
      configuration: 'intersection',
      collisionType: 'right_angle',
      intersection: { control: 'stop_sign' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'failed',
        question: 'Which vehicle failed to obey the sign?',
        options: [
          { id: 'A', label: 'The blue vehicle', apply: (f) => (f.intersection!.failedToObeySign = 'A') },
          { id: 'B', label: 'The red vehicle', apply: (f) => (f.intersection!.failedToObeySign = 'B') },
          { id: 'both', label: 'Both did', apply: (f) => (f.intersection!.failedToObeySign = 'both') },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'who_failed_to_obey_sign'),
          },
        ],
      },
    ],
  },
  {
    id: 'junction-all-way-stop',
    group: 'junction',
    title: 'All-way stop',
    roles: { A: 'One vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        junction(),
        stopSign(184, 152),
        stopSign(54, 40),
        car({ x: 116, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        car({ x: 144, y: 158, rot: NORTH, color: RED, moving: true }),
        impact(140, 130),
      ),
    base: () => ({
      configuration: 'intersection',
      collisionType: 'right_angle',
      intersection: { control: 'all_way_stop' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'first',
        question: 'Which vehicle arrived and stopped first?',
        options: [
          {
            id: 'A',
            label: 'The blue vehicle',
            apply: (f) => {
              f.intersection!.arrivedFirstAtAllWayStop = 'A';
              f.intersection!.firstArrivalStopped = true;
            },
          },
          {
            id: 'B',
            label: 'The red vehicle',
            apply: (f) => {
              f.intersection!.arrivedFirstAtAllWayStop = 'B';
              f.intersection!.firstArrivalStopped = true;
            },
          },
          {
            id: 'same',
            label: 'Both arrived and stopped together',
            apply: (f) => {
              f.intersection!.arrivedFirstAtAllWayStop = 'same_time';
              f.intersection!.bothStopped = true;
            },
          },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'who_arrived_first'),
          },
        ],
      },
      {
        id: 'right',
        question: 'Which vehicle was on the right of the other?',
        showIf: (a) => a['first'] === 'same',
        options: [
          { id: 'A', label: 'The blue vehicle', apply: (f) => (f.intersection!.partyToTheRight = 'A') },
          { id: 'B', label: 'The red vehicle', apply: (f) => (f.intersection!.partyToTheRight = 'B') },
        ],
      },
    ],
  },
  {
    id: 'junction-signal',
    group: 'junction',
    title: 'Junction with traffic signals',
    roles: { A: 'One vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        junction(),
        signal(54, 40, 'green'),
        signal(186, 152, 'red'),
        car({ x: 116, y: LANE_DOWN, rot: EAST, color: BLUE, moving: true }),
        car({ x: 144, y: 158, rot: NORTH, color: RED, moving: true }),
        impact(140, 130),
      ),
    base: () => ({
      configuration: 'intersection',
      collisionType: 'right_angle',
      intersection: { control: 'traffic_signal' },
      vehicles: { A: { manoeuvre: 'forward' }, B: { manoeuvre: 'forward' } },
    }),
    followUps: [
      {
        id: 'working',
        question: 'Were the signals working?',
        options: [
          { id: 'yes', label: 'Yes, they were working', apply: () => {} },
          {
            id: 'no',
            label: 'No, they were out',
            apply: (f) => (f.intersection!.control = 'signal_inoperative'),
          },
        ],
      },
      {
        id: 'failed',
        question: 'Which vehicle failed to obey the signal?',
        showIf: (a) => a['working'] === 'yes',
        options: [
          { id: 'A', label: 'The blue vehicle', apply: (f) => (f.intersection!.failedToObeySignal = 'A') },
          { id: 'B', label: 'The red vehicle', apply: (f) => (f.intersection!.failedToObeySignal = 'B') },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'who_failed_to_obey_signal'),
          },
        ],
      },
      {
        id: 'arrived',
        question: 'With the signals out, which vehicle arrived and stopped first?',
        showIf: (a) => a['working'] === 'no',
        options: [
          {
            id: 'A',
            label: 'The blue vehicle',
            apply: (f) => {
              f.intersection!.arrivedFirstAtAllWayStop = 'A';
              f.intersection!.firstArrivalStopped = true;
            },
          },
          {
            id: 'B',
            label: 'The red vehicle',
            apply: (f) => {
              f.intersection!.arrivedFirstAtAllWayStop = 'B';
              f.intersection!.firstArrivalStopped = true;
            },
          },
          {
            id: 'unknown',
            label: 'Could not be determined',
            undetermined: true,
            apply: (f) => mark(f, 'who_arrived_first'),
          },
        ],
      },
    ],
  },

  // =========================================================================
  // PARKING LOT
  // =========================================================================
  {
    id: 'lot-leaving-space',
    group: 'parking',
    title: 'Pulling out of a parking space',
    roles: { A: 'The vehicle leaving the space', B: 'The vehicle on the lane' },
    draw: () =>
      scene(
        hRoad(110, 62),
        parkingBays(24, 74, 5),
        car({ x: 50, y: 90, rot: SOUTH, muted: true }),
        car({ x: 128, y: 96, rot: SOUTH, color: BLUE, moving: true }),
        car({ x: 194, y: 142, rot: WEST, color: RED, moving: true }),
        impact(134, 126),
      ),
    base: () => ({
      configuration: 'parking_lot',
      parkingLot: { aLocation: 'parking_space', bLocation: 'thoroughfare', failedToYield: 'A' },
      vehicles: { A: { manoeuvre: 'leaving_parking_space' }, B: { manoeuvre: 'forward' } },
    }),
  },
  {
    id: 'lot-feeder-lane',
    group: 'parking',
    title: 'Leaving a feeder lane onto the main lane',
    roles: { A: 'The vehicle leaving the feeder lane', B: 'The vehicle on the main lane' },
    draw: () =>
      scene(
        hRoad(110, 62),
        vRoad(96, 48),
        `<rect x="96" y="110" width="48" height="62" fill="#9ca3af"/>`,
        car({ x: 120, y: 92, rot: SOUTH, color: BLUE, moving: true }),
        car({ x: 196, y: 142, rot: WEST, color: RED, moving: true }),
        impact(130, 126),
      ),
    base: () => ({
      configuration: 'parking_lot',
      parkingLot: { aLocation: 'feeder_lane', bLocation: 'thoroughfare', failedToYield: 'A' },
      vehicles: { A: { manoeuvre: 'leaving_feeder_lane' }, B: { manoeuvre: 'forward' } },
    }),
  },
  {
    id: 'lot-backing',
    group: 'parking',
    title: 'Reversing in a parking lot',
    roles: { A: 'The reversing vehicle', B: 'The other vehicle' },
    draw: () =>
      scene(
        hRoad(110, 62),
        parkingBays(24, 74, 5),
        turnHint('M 104 112 L 104 138', BLUE),
        car({ x: 104, y: 92, rot: NORTH, color: BLUE }),
        car({ x: 168, y: 142, rot: WEST, color: RED, moving: true }),
        impact(110, 132),
      ),
    base: () => ({
      configuration: 'parking_lot',
      parkingLot: { aLocation: 'parking_space', bLocation: 'thoroughfare' },
      vehicles: { A: { manoeuvre: 'backing_up' }, B: { manoeuvre: 'forward' } },
    }),
  },
];

export const GROUPS: { id: Group; title: string; hint: string }[] = [
  { id: 'road', title: 'On a road', hint: 'Open road, no junction' },
  { id: 'junction', title: 'At a junction', hint: 'Crossroads or T-junction' },
  { id: 'parking', title: 'In a parking lot', hint: 'Bays, feeder lanes' },
];

export function scenariosFor(group: Group): Scenario[] {
  return SCENARIOS.filter((s) => s.group === group);
}

export function scenarioById(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

/** Follow-ups that are relevant given the answers so far. */
export function visibleFollowUps(s: Scenario, answers: Record<string, string>): FollowUp[] {
  return (s.followUps ?? []).filter((f) => !f.showIf || f.showIf(answers));
}

/** Build the fact object the engine consumes from a scenario plus its answers. */
export function buildFacts(s: Scenario, answers: Record<string, string>): CrashFacts {
  const facts = s.base();
  for (const followUp of visibleFollowUps(s, answers)) {
    const chosen = followUp.options.find((o) => o.id === answers[followUp.id]);
    chosen?.apply(facts);
  }
  return facts;
}
