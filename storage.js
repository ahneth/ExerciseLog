import { STORAGE_KEY, DATA_FILE_PATH } from './config.js';
import { SEED_START_DATE, SEED_JOURNAL_TUPLES, SEED_DIET } from './seedData.js';

export function buildSeedPayload() {
  return {
    schemaVersion: 1,
    startDate: SEED_START_DATE,
    updatedAt: new Date().toISOString(),
    journal: SEED_JOURNAL_TUPLES.map(t => [...t]),
    diet: {
      lowCarb: SEED_DIET.lowCarb.map(x => ({ ...x })),
      fasting168: SEED_DIET.fasting168.map(x => ({ ...x }))
    }
  };
}

export function tuplesToMap(tuples) {
  const map = new Map();
  for (const row of tuples || []) {
    if (!Array.isArray(row) || !row[0]) continue;
    map.set(row[0], {
      date: row[0],
      legs: row[1] ?? null,
      core: row[2] ?? null,
      arms: row[3] ?? null,
      uppbdy: row[4] ?? null,
      notes: row[5] ?? ''
    });
  }
  return map;
}

export function mapToTuples(journalMap) {
  const tuples = [];
  const dates = Array.from(journalMap.keys()).sort();
  for (const date of dates) {
    const e = journalMap.get(date);
    const hasScore = e.legs !== null || e.core !== null || e.arms !== null || e.uppbdy !== null;
    const notes = (e.notes || '').trim();
    if (hasScore || notes !== '') {
      tuples.push([date, e.legs ?? null, e.core ?? null, e.arms ?? null, e.uppbdy ?? null, notes]);
    }
  }
  return tuples;
}

export function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.journal)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalState(payload) {
  const toSave = {
    schemaVersion: 1,
    startDate: payload.startDate || SEED_START_DATE,
    updatedAt: payload.updatedAt || new Date().toISOString(),
    journal: payload.journal,
    diet: payload.diet || { lowCarb: [], fasting168: [] }
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  return toSave;
}

export async function fetchStaticDataJson() {
  try {
    const resp = await fetch(`./${DATA_FILE_PATH}?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return null;
    const parsed = await resp.json();
    if (!parsed || !Array.isArray(parsed.journal)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function serializeForExport(state) {
  return JSON.stringify(
    {
      schemaVersion: 1,
      startDate: state.startDate || SEED_START_DATE,
      updatedAt: new Date().toISOString(),
      journal: mapToTuples(state.journalMap),
      diet: state.diet
    },
    null,
    2
  );
}

export function serializeToCsv(timelineDesc) {
  const lines = ['Date,Legs,Core,Arms,UppBdy,Total,Notes'];
  for (const r of timelineDesc) {
    const escNotes = `"${String(r.notes || '').replace(/"/g, '""')}"`;
    lines.push([
      r.date,
      r.legs ?? '',
      r.core ?? '',
      r.arms ?? '',
      r.uppbdy ?? '',
      r.total,
      escNotes
    ].join(','));
  }
  return lines.join('\n');
}
