// Lists and rules used by both the server and the web pages.
// To change a label or add an option, change it here.

export const TICKS = {
  pole: [
    { key: 'foundation', label: 'Foundation laid' },
    { key: 'erected', label: 'Pole erected' },
    { key: 'working', label: 'Working' },
  ],
  camera: [
    { key: 'installed', label: 'Installed' },
    { key: 'connected', label: 'Connected' },
    { key: 'working', label: 'Working' },
  ],
  network: [
    { key: 'laid', label: 'Laid' },
    { key: 'working', label: 'Working' },
  ],
  ulb: [{ key: 'connected', label: 'Connected to Khammam' }],
  application: [
    { key: 'built', label: 'Built' },
    { key: 'in_use', label: 'In use' },
  ],
  ai: [
    { key: 'built', label: 'Built' },
    { key: 'in_use', label: 'In use' },
  ],
  centre: [
    { key: 'built', label: 'Built' },
    { key: 'working', label: 'Working' },
  ],
};

export const POLE_UNITS = ['Streetlights (2)', 'PTZ camera', 'Box camera', 'Air sensor', 'Wi-Fi', 'EV charger', 'Display', 'SOS unit', 'Gateway'];
export const CAMERA_ORIGINS = ['Existing', 'New', 'On pole'];
export const CAMERA_TYPES = ['Box', 'PTZ', 'Dome', 'Bullet', 'Number plate (ANPR)', 'Other'];
export const CAMERA_PURPOSES = ['Traffic', 'Public safety', 'Crowd', 'Parking', 'Waste', 'Water-logging', 'Government premises', 'Other'];

export const TARGETS = { poles: 200, cameras: 9598, ulbs: 26, centres: 2, applications: 18, ai: 18 };

export const ROLES = {
  admin: 'Administrator (NIUM)',
  contractor: 'Brihaspati',
  piu: 'PIU at the ULB',
  pdmc: 'PDMC at NIUM',
  viewer: 'Viewer',
};

// The PIU of the hub ULB checks entries that belong to the whole project.
export const HUB_ULB = 'KMM';

export const STAGES = {
  pole: [
    { key: 'suggested', label: 'Suggested place', color: '#8b93a7' },
    { key: 'planned', label: 'Place approved', color: '#2f7fe0' },
    { key: 'foundation', label: 'Foundation laid', color: '#e08a00' },
    { key: 'erected', label: 'Pole erected', color: '#a24bd6' },
    { key: 'working', label: 'Working', color: '#12a150' },
  ],
  camera: [
    { key: 'planned', label: 'To be installed', color: '#2f7fe0' },
    { key: 'installed', label: 'Installed', color: '#e08a00' },
    { key: 'connected', label: 'Connected', color: '#a24bd6' },
    { key: 'working', label: 'Working', color: '#12a150' },
  ],
};

// ticks: { key: { value: 'yes' | 'no', status } }. A returned entry does not count.
export function isDone(tick) {
  return Boolean(tick && tick.value === 'yes' && tick.status !== 'returned');
}

export const isApproved = (tick) => isDone(tick) && tick.status === 'approved';

// A stage counts only when the ones before it are done too.
// With isApproved as the test, only entries that passed both steps count.
export function stageOf(kind, siteApproved, ticks = {}, test = isDone) {
  let stage = kind === 'pole' && !siteApproved ? 'suggested' : 'planned';
  for (const t of TICKS[kind]) {
    if (!test(ticks[t.key])) break;
    stage = t.key;
  }
  return stage;
}

// Improvement of an AI measure. direction: 'up' when higher is better, 'down' when lower is better.
export function change(value, from, unitIsPercent) {
  if (value == null || from == null) return null;
  const diff = round(value - from);
  if (unitIsPercent) return { diff, points: true, pct: null };
  return { diff, points: false, pct: from === 0 ? null : round(((value - from) / Math.abs(from)) * 100, 1) };
}

function round(n, d = 4) {
  const f = 10 ** d;
  return Math.round((n + Number.EPSILON) * f) / f;
}
