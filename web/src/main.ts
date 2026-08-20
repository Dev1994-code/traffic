import { evaluate, renderReport } from '../../src/index';
import type { CrashFacts, Verdict } from '../../src/types';
import {
  GROUPS,
  buildFacts,
  scenarioById,
  scenariosFor,
  visibleFollowUps,
  type Group,
  type Scenario,
} from './scenarios';

type Step = 'group' | 'grid' | 'followups' | 'assign' | 'photos' | 'verdict';

interface PhotoSlot {
  id: string;
  label: string;
  dataUrl?: string;
}

interface State {
  step: Step;
  group?: Group;
  scenarioId?: string;
  answers: Record<string, string>;
  plates: { A: string; B: string };
  photos: PhotoSlot[];
  position?: { lat: number; lon: number; accuracy: number };
  startedAt: string;
  override?: { A: number; B: number; reason: string };
}

const PHOTO_SLOTS = (): PhotoSlot[] => [
  { id: 'a-front', label: 'Blue vehicle — front' },
  { id: 'a-rear', label: 'Blue vehicle — rear' },
  { id: 'b-front', label: 'Red vehicle — front' },
  { id: 'b-rear', label: 'Red vehicle — rear' },
  { id: 'scene-wide', label: 'Wide scene' },
  { id: 'markings', label: 'Road markings' },
];

const state: State = {
  step: 'group',
  answers: {},
  plates: { A: '', B: '' },
  photos: PHOTO_SLOTS(),
  startedAt: new Date().toISOString(),
};

const app = document.getElementById('app')!;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
let pendingSlot: string | null = null;

// The scene may have no signal, so location is captured opportunistically and
// its absence is shown on the report rather than blocking the officer.
navigator.geolocation?.getCurrentPosition(
  (p) => {
    state.position = {
      lat: p.coords.latitude,
      lon: p.coords.longitude,
      accuracy: p.coords.accuracy,
    };
  },
  () => {},
  { enableHighAccuracy: true, timeout: 8000 },
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function scenario(): Scenario {
  const s = scenarioById(state.scenarioId!);
  if (!s) throw new Error(`unknown scenario ${state.scenarioId}`);
  return s;
}

function facts(): CrashFacts {
  return buildFacts(scenario(), state.answers);
}

function plate(p: 'A' | 'B'): string {
  return state.plates[p].trim() || (p === 'A' ? 'Blue vehicle' : 'Red vehicle');
}

function allAnswered(): boolean {
  return visibleFollowUps(scenario(), state.answers).every((f) => state.answers[f.id] !== undefined);
}

const STEP_ORDER: Step[] = ['group', 'grid', 'followups', 'assign', 'photos', 'verdict'];

function go(step: Step) {
  state.step = step;
  render();
  window.scrollTo(0, 0);
}

function back() {
  const i = STEP_ORDER.indexOf(state.step);
  if (i <= 0) return;
  let target = STEP_ORDER[i - 1]!;
  // Skip the follow-up screen for scenarios that ask nothing.
  if (target === 'followups' && visibleFollowUps(scenario(), state.answers).length === 0) {
    target = 'grid';
  }
  go(target);
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function chrome(title: string, body: string, footer = ''): string {
  const idx = STEP_ORDER.indexOf(state.step);
  return `
    <header class="bar">
      ${state.step !== 'group' ? `<button class="icon" data-action="back" aria-label="Back">←</button>` : '<span class="icon"></span>'}
      <h1>${esc(title)}</h1>
      <button class="icon" data-action="restart" aria-label="Start over">⟲</button>
    </header>
    <div class="progress" role="progressbar" aria-valuenow="${idx + 1}" aria-valuemax="${STEP_ORDER.length}">
      ${STEP_ORDER.map((_, i) => `<span class="${i <= idx ? 'on' : ''}"></span>`).join('')}
    </div>
    <main>${body}</main>
    ${footer ? `<footer class="bar footer">${footer}</footer>` : ''}
  `;
}

function groupScreen(): string {
  return chrome(
    'Where did it happen?',
    `<div class="stack">
      ${GROUPS.map(
        (g) => `<button class="big-choice" data-action="pick-group" data-group="${g.id}">
          <span class="big-choice-title">${esc(g.title)}</span>
          <span class="big-choice-hint">${esc(g.hint)}</span>
        </button>`,
      ).join('')}
    </div>`,
  );
}

function gridScreen(): string {
  const items = scenariosFor(state.group!);
  return chrome(
    'What happened?',
    `<p class="lede">Tap the picture that matches the scene. Show it to both drivers.</p>
     <div class="grid">
      ${items
        .map(
          (s) => `<button class="tile" data-action="pick-scenario" data-scenario="${s.id}">
            ${s.draw()}
            <span class="tile-title">${esc(s.title)}</span>
          </button>`,
        )
        .join('')}
     </div>`,
  );
}

function followUpsScreen(): string {
  const s = scenario();
  const visible = visibleFollowUps(s, state.answers);
  return chrome(
    s.title,
    `<div class="hero">${s.draw()}</div>
     ${visible
       .map(
         (f) => `<section class="question">
        <h2>${esc(f.question)}</h2>
        <div class="options">
          ${f.options
            .map(
              (o) => `<button
                class="option ${state.answers[f.id] === o.id ? 'sel' : ''} ${o.undetermined ? 'undetermined' : ''}"
                data-action="answer" data-followup="${f.id}" data-option="${o.id}">
                ${esc(o.label)}
              </button>`,
            )
            .join('')}
        </div>
      </section>`,
       )
       .join('')}`,
    `<button class="primary" data-action="to-assign" ${allAnswered() ? '' : 'disabled'}>Continue</button>`,
  );
}

export const UNREADABLE = 'Plate not readable';

/**
 * Deliberately unvalidated. Ethiopia is mid-transition between the regional
 * format ("2 AA 123 AB") and the 2025 national "ETH" plates, and diplomatic, UN,
 * AU, trailer and foreign vehicles all differ again. Any pattern strict enough to
 * be useful would reject a real vehicle at a real scene.
 */
function plateField(p: 'A' | 'B', colour: string, role: string): string {
  const unreadable = state.plates[p] === UNREADABLE;
  return `<div class="field ${colour}">
    <span class="swatch"></span>
    <span class="field-label">${colour === 'blue' ? 'Blue' : 'Red'} vehicle<em>${esc(role)}</em></span>
    <input data-plate="${p}" value="${esc(state.plates[p])}" placeholder="Plate number"
      autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false"
      ${unreadable ? 'disabled' : ''}>
    <button class="link ${unreadable ? 'on' : ''}" data-action="unreadable" data-party="${p}">
      ${unreadable ? '✓ Recorded as unreadable' : 'Plate missing or not readable'}
    </button>
  </div>`;
}

function assignScreen(): string {
  const s = scenario();
  return chrome(
    'Which vehicle is which?',
    `<div class="hero">${s.draw()}</div>
     <p class="lede">Match each vehicle in the picture to the one in front of you.
       Getting these the wrong way round reverses the determination.</p>
     <div class="assign">
      ${plateField('A', 'blue', s.roles.A)}
      ${plateField('B', 'red', s.roles.B)}
     </div>`,
    `<button class="primary" data-action="to-photos">Continue</button>`,
  );
}

function photosScreen(): string {
  const taken = state.photos.filter((p) => p.dataUrl).length;
  return chrome(
    'Photograph the scene',
    `<p class="lede">These photographs are the evidence record. The fault determination does not
      read them — it applies the rules to what you recorded.</p>
     <div class="photo-grid">
      ${state.photos
        .map(
          (p) => `<button class="photo ${p.dataUrl ? 'has' : ''}" data-action="capture" data-slot="${p.id}">
            ${p.dataUrl ? `<img src="${p.dataUrl}" alt="">` : `<span class="cam">📷</span>`}
            <span class="photo-label">${esc(p.label)}</span>
          </button>`,
        )
        .join('')}
     </div>
     <p class="meta">${taken} of ${state.photos.length} captured${
       state.position
         ? ` · ${state.position.lat.toFixed(5)}, ${state.position.lon.toFixed(5)} (±${Math.round(state.position.accuracy)} m)`
         : ' · location unavailable'
     }</p>`,
    `<button class="primary" data-action="to-verdict">Determine fault</button>`,
  );
}

function partyCard(p: 'A' | 'B', v: Verdict): string {
  const pv = v[p];
  const referred = pv.status === 'ORDINARY_RULES_OF_LAW';
  const share = referred ? 'Referred' : `${pv.fault}%`;
  return `<div class="party ${p === 'A' ? 'blue' : 'red'} ${referred ? 'referred' : ''}">
    <div class="party-head">
      <span class="swatch"></span>
      <span class="party-plate">${esc(plate(p))}</span>
      <span class="party-share">${share}</span>
    </div>
    ${referred ? '' : '<div class="party-sub">at fault</div>'}
    ${pv.citations.length ? `<div class="party-cite">${pv.citations.map(esc).join(' · ')}</div>` : ''}
    <p class="party-why">${esc(pv.explanation)}</p>
  </div>`;
}

function verdictScreen(): string {
  const f = facts();
  const v = evaluate(f);
  const s = scenario();

  return chrome(
    'Determination',
    `<div class="hero small">${s.draw()}</div>
     ${partyCard('A', v)}
     ${partyCard('B', v)}
     ${
       v.warnings.length
         ? `<section class="warnings">
             <h2>Review before signing</h2>
             <ul>${v.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
            </section>`
         : ''
     }
     <details class="detail">
       <summary>Rules considered (${v.matchedRules.length})</summary>
       <ul class="rules">
         ${v.matchedRules
           .map(
             (m) =>
               `<li><strong>${esc(m.citation)}</strong> — ${esc(m.text)}
                <em>${esc(plate(m.roleAPlayedBy))} was “A”.</em></li>`,
           )
           .join('') || '<li>No rule described this incident.</li>'}
       </ul>
     </details>
     <details class="detail">
       <summary>Full report text</summary>
       <pre>${esc(renderReport(f, v, { A: plate('A'), B: plate('B') }))}</pre>
     </details>
     <details class="detail" ${state.override ? 'open' : ''}>
       <summary>Officer override</summary>
       <p class="lede">The determination is advisory. Record a different split here, with a reason.</p>
       <div class="override">
         <label>${esc(plate('A'))} <input type="number" min="0" max="100" data-override="A" value="${state.override?.A ?? ''}"></label>
         <label>${esc(plate('B'))} <input type="number" min="0" max="100" data-override="B" value="${state.override?.B ?? ''}"></label>
       </div>
       <textarea data-override="reason" rows="3" placeholder="Reason for the override">${esc(state.override?.reason ?? '')}</textarea>
       <button class="secondary" data-action="save-override">Record override</button>
       ${state.override ? `<p class="override-note">Override recorded: ${state.override.A}% / ${state.override.B}%.</p>` : ''}
     </details>
     <p class="meta">Started ${esc(state.startedAt)} · ruleset ${esc(v.rulesetId)}</p>`,
    `<button class="primary" data-action="restart">Finish and start a new case</button>`,
  );
}

// ---------------------------------------------------------------------------
// Render + events
// ---------------------------------------------------------------------------

function render() {
  const screens: Record<Step, () => string> = {
    group: groupScreen,
    grid: gridScreen,
    followups: followUpsScreen,
    assign: assignScreen,
    photos: photosScreen,
    verdict: verdictScreen,
  };
  app.innerHTML = screens[state.step]();
}

app.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  const { action } = el.dataset;

  switch (action) {
    case 'back':
      return back();

    case 'restart':
      state.step = 'group';
      state.group = undefined;
      state.scenarioId = undefined;
      state.answers = {};
      state.plates = { A: '', B: '' };
      state.photos = PHOTO_SLOTS();
      state.override = undefined;
      state.startedAt = new Date().toISOString();
      return render();

    case 'pick-group':
      state.group = el.dataset.group as Group;
      return go('grid');

    case 'pick-scenario': {
      state.scenarioId = el.dataset.scenario!;
      state.answers = {};
      return go(visibleFollowUps(scenario(), {}).length ? 'followups' : 'assign');
    }

    case 'answer': {
      const fu = el.dataset.followup!;
      state.answers[fu] = el.dataset.option!;
      // A changed answer can retract a conditional question; drop stale replies.
      const live = new Set(visibleFollowUps(scenario(), state.answers).map((f) => f.id));
      for (const k of Object.keys(state.answers)) if (!live.has(k)) delete state.answers[k];
      return render();
    }

    case 'unreadable': {
      const p = el.dataset.party as 'A' | 'B';
      state.plates[p] = state.plates[p] === UNREADABLE ? '' : UNREADABLE;
      return render();
    }

    case 'to-assign':
      return go('assign');

    case 'to-photos':
      return go('photos');

    case 'to-verdict':
      return go('verdict');

    case 'capture':
      pendingSlot = el.dataset.slot!;
      return fileInput.click();

    case 'save-override': {
      const num = (p: string) =>
        Number((app.querySelector(`[data-override="${p}"]`) as HTMLInputElement).value);
      const reason = (app.querySelector('[data-override="reason"]') as HTMLTextAreaElement).value;
      state.override = { A: num('A'), B: num('B'), reason };
      return render();
    }
  }
});

app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset.plate) state.plates[el.dataset.plate as 'A' | 'B'] = el.value;
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (!file || !pendingSlot) return;
  const slot = state.photos.find((p) => p.id === pendingSlot);
  const reader = new FileReader();
  reader.onload = () => {
    if (slot) slot.dataUrl = String(reader.result);
    pendingSlot = null;
    fileInput.value = '';
    render();
  };
  reader.readAsDataURL(file);
});

render();
