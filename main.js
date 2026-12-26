import { THEME_KEY } from './config.js';
import {
  buildSeedPayload,
  tuplesToMap,
  mapToTuples,
  loadLocalState,
  saveLocalState,
  fetchStaticDataJson,
  serializeForExport,
  serializeToCsv
} from './storage.js';
import {
  loadGitHubConfig,
  saveGitHubConfig,
  hasWriteConfig,
  pullFromGitHub,
  pushToGitHub
} from './githubSync.js';
import { computeMetrics } from './metrics.js';
import { createJournalModule } from './journalModule.js';
import { createTrendsModule } from './trendsModule.js';
import { createDietModule } from './dietModule.js';
import { downloadTextFile, showToast, getTodayISO } from './utils.js';

const COLLAPSE_KEY = 'exercise_log_v1_collapsed';

const state = {
  startDate: '2024-04-30',
  updatedAt: null,
  journalMap: new Map(),
  diet: { lowCarb: [], fasting168: [] },
  activeTab: 'journal',
  ghConfig: loadGitHubConfig(),
  remoteSha: null,
  isDirty: false,
  isSyncing: false
};

let latestMetrics = null;
let autoSyncTimer = null;

// DOM elements
const saveIndicator = document.getElementById('saveIndicator');
const storageStats = document.getElementById('storageStats');
const quickSyncBtn = document.getElementById('quickSyncBtn');
const quickSyncLabel = document.getElementById('quickSyncLabel');
const dataDrawer = document.getElementById('dataDrawer');
const dataMenuBtn = document.getElementById('dataMenuBtn');
const closeDrawerBtn = document.getElementById('closeDrawerBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIcon = document.getElementById('themeIcon');

const ghOwnerInput = document.getElementById('ghOwnerInput');
const ghRepoInput = document.getElementById('ghRepoInput');
const ghBranchInput = document.getElementById('ghBranchInput');
const ghTokenInput = document.getElementById('ghTokenInput');
const ghAutoSyncCheck = document.getElementById('ghAutoSyncCheck');
const saveGhConfigBtn = document.getElementById('saveGhConfigBtn');
const pullGhBtn = document.getElementById('pullGhBtn');
const pushGhBtn = document.getElementById('pushGhBtn');

const exportJsonBtn = document.getElementById('exportJsonBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const importJsonInput = document.getElementById('importJsonInput');
const resetSeedBtn = document.getElementById('resetSeedBtn');

// Feature modules
const journalModule = createJournalModule({
  onEntryChange: (entry, opts) => {
    const hasData = entry.legs !== null || entry.core !== null || entry.arms !== null || entry.uppbdy !== null || (entry.notes || '').trim() !== '';
    if (hasData) {
      state.journalMap.set(entry.date, entry);
    } else {
      state.journalMap.delete(entry.date);
    }
    persistAndRefresh({ skipGridRerender: opts?.skipGridRerender });
  }
});

const trendsModule = createTrendsModule();

const dietModule = createDietModule({
  onDietChange: (diet) => {
    state.diet = diet;
    persistAndRefresh({ skipGridRerender: true });
  }
});

function buildPayload() {
  return {
    schemaVersion: 1,
    startDate: state.startDate,
    updatedAt: new Date().toISOString(),
    journal: mapToTuples(state.journalMap),
    diet: state.diet
  };
}

function hydrateState(payload) {
  state.startDate = payload.startDate || '2024-04-30';
  state.updatedAt = payload.updatedAt || null;
  state.journalMap = tuplesToMap(payload.journal);
  state.diet = payload.diet || { lowCarb: [], fasting168: [] };
}

function updateSyncBadges(statusText = null) {
  const loggedCount = state.journalMap.size;
  storageStats.textContent = `${loggedCount} logged days · Last updated ${state.updatedAt ? state.updatedAt.slice(0, 16).replace('T', ' ') : 'now'}`;

  if (statusText) {
    saveIndicator.textContent = statusText;
  } else if (!navigator.onLine) {
    saveIndicator.textContent = 'Offline';
  } else if (state.isSyncing) {
    saveIndicator.textContent = 'Syncing...';
  } else if (state.isDirty && hasWriteConfig(state.ghConfig)) {
    saveIndicator.textContent = 'Saving...';
  } else if (hasWriteConfig(state.ghConfig)) {
    saveIndicator.textContent = 'Synced ✓';
  } else {
    saveIndicator.textContent = 'Local';
  }

  quickSyncBtn.classList.toggle('is-dirty', state.isDirty);
  quickSyncBtn.classList.toggle('is-synced', !state.isDirty && hasWriteConfig(state.ghConfig));
  if (state.isSyncing) {
    quickSyncLabel.textContent = 'Syncing...';
  } else if (state.isDirty && hasWriteConfig(state.ghConfig)) {
    quickSyncLabel.textContent = 'Saving ●';
  } else if (hasWriteConfig(state.ghConfig)) {
    quickSyncLabel.textContent = 'Synced ✓';
  } else {
    quickSyncLabel.textContent = 'Sync';
  }
}

function refreshViews({ skipGridRerender = false } = {}) {
  latestMetrics = computeMetrics(state.journalMap, state.startDate);
  journalModule.update(latestMetrics, { skipGridRerender });
  trendsModule.update(latestMetrics, { isVisible: state.activeTab === 'trends' });
  dietModule.update(state.diet);
  updateSyncBadges();
}

function scheduleAutoSync() {
  if (!state.ghConfig.autoSync || !hasWriteConfig(state.ghConfig)) return;
  if (!navigator.onLine) {
    updateSyncBadges('Offline (queued)');
    return;
  }
  clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => handlePushToGitHub({ silent: true }), 1800);
}

function persistAndRefresh({ skipGridRerender = false } = {}) {
  const payload = buildPayload();
  state.updatedAt = payload.updatedAt;
  saveLocalState(payload);
  state.isDirty = true;
  refreshViews({ skipGridRerender });
  scheduleAutoSync();
}

async function handlePushToGitHub({ silent = false } = {}) {
  if (!hasWriteConfig(state.ghConfig)) {
    if (!silent) {
      dataDrawer.classList.remove('hidden');
      showToast('Enter GitHub Owner, Repo, and PAT once to enable automatic sync.');
    }
    return;
  }
  if (!navigator.onLine) {
    updateSyncBadges('Offline (queued)');
    return;
  }
  if (state.isSyncing) return;

  state.isSyncing = true;
  updateSyncBadges('Syncing...');
  try {
    const payload = buildPayload();
    const { sha } = await pushToGitHub(state.ghConfig, payload, state.remoteSha);
    state.remoteSha = sha;
    state.isDirty = false;
    state.updatedAt = payload.updatedAt;
    saveLocalState(payload);
    state.isSyncing = false;
    updateSyncBadges('Synced ✓');
    if (!silent) showToast('Synced data.json to GitHub.');
  } catch (err) {
    state.isSyncing = false;
    updateSyncBadges('Sync error');
    showToast(err.message || 'GitHub sync failed.', 4000);
  }
}

async function handlePullFromGitHub({ silent = false, onlyIfNewer = false } = {}) {
  if (!navigator.onLine) return;
  if (!silent) updateSyncBadges('Pulling...');
  try {
    if (state.ghConfig.owner && state.ghConfig.repo) {
      const { data, sha } = await pullFromGitHub(state.ghConfig);
      state.remoteSha = sha;
      const isNewer = !state.updatedAt || (data.updatedAt && data.updatedAt > state.updatedAt);
      if (!onlyIfNewer || (isNewer && !state.isDirty)) {
        hydrateState(data);
        saveLocalState(data);
        state.isDirty = false;
        refreshViews();
        if (!silent) showToast('Pulled latest data.json from GitHub.');
      }
      return;
    }
    const staticData = await fetchStaticDataJson();
    if (staticData) {
      const isNewer = !state.updatedAt || (staticData.updatedAt && staticData.updatedAt > state.updatedAt);
      if (!onlyIfNewer || (isNewer && !state.isDirty)) {
        hydrateState(staticData);
        saveLocalState(staticData);
        state.isDirty = false;
        refreshViews();
        if (!silent) showToast('Loaded data.json from GitHub Pages.');
      }
    } else if (!silent) {
      showToast('Could not fetch remote data.json.');
    }
  } catch (err) {
    if (!silent) {
      updateSyncBadges('Local');
      showToast(err.message || 'Pull failed.', 3500);
    }
  }
}

// Auto-pull when returning to tab on another device & auto-push queued offline edits when online
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (state.isDirty) {
      scheduleAutoSync();
    } else {
      handlePullFromGitHub({ silent: true, onlyIfNewer: true });
    }
  }
});

window.addEventListener('online', () => {
  if (state.isDirty) {
    handlePushToGitHub({ silent: true });
  } else {
    handlePullFromGitHub({ silent: true, onlyIfNewer: true });
  }
});

window.addEventListener('offline', () => {
  updateSyncBadges('Offline');
});

// Collapsible sections with localStorage persistence
function initCollapsibles() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}');
  } catch {
    saved = {};
  }

  document.querySelectorAll('.collapsible[data-collapse-id]').forEach(section => {
    const id = section.dataset.collapseId;
    const toggleBtn = section.querySelector('.collapse-head, .collapse-head-inline');
    if (!toggleBtn) return;

    const applyCollapsed = (collapsed) => {
      section.classList.toggle('is-collapsed', collapsed);
      toggleBtn.setAttribute('aria-expanded', String(!collapsed));
    };

    const defaultCollapsed = id === 'toolbar' && window.innerWidth <= 640;
    const initial = id in saved ? Boolean(saved[id]) : defaultCollapsed;
    applyCollapsed(initial);

    toggleBtn.addEventListener('click', () => {
      const next = !section.classList.contains('is-collapsed');
      applyCollapsed(next);
      saved[id] = next;
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(saved));
      } catch { /* ignore */ }
      if (!next && state.activeTab === 'trends') {
        trendsModule.renderIfReady();
      }
    });
  });
}

// Theme management (Light Notebook default)
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_KEY, theme);
  if (state.activeTab === 'trends') {
    trendsModule.renderIfReady();
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'dark' ? 'dark' : 'light');
}

// Tab switching
document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      const active = b.dataset.tab === tab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach(p => {
      p.classList.toggle('active', p.id === `panel-${tab}`);
    });
    if (tab === 'trends') {
      trendsModule.renderIfReady();
    }
  });
});

// Header & Drawer bindings
themeToggleBtn.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  applyTheme(cur === 'dark' ? 'light' : 'dark');
});

dataMenuBtn.addEventListener('click', () => {
  dataDrawer.classList.toggle('hidden');
});

closeDrawerBtn.addEventListener('click', () => {
  dataDrawer.classList.add('hidden');
});

quickSyncBtn.addEventListener('click', () => {
  if (!hasWriteConfig(state.ghConfig)) {
    dataDrawer.classList.remove('hidden');
    showToast('Add your GitHub Repo & PAT once to turn on Auto-Sync.');
  } else if (state.isDirty) {
    handlePushToGitHub();
  } else {
    handlePullFromGitHub();
  }
});

function populateGhConfigInputs() {
  ghOwnerInput.value = state.ghConfig.owner;
  ghRepoInput.value = state.ghConfig.repo;
  ghBranchInput.value = state.ghConfig.branch || 'main';
  ghTokenInput.value = state.ghConfig.token;
  ghAutoSyncCheck.checked = Boolean(state.ghConfig.autoSync);
}

saveGhConfigBtn.addEventListener('click', () => {
  state.ghConfig = saveGitHubConfig({
    owner: ghOwnerInput.value,
    repo: ghRepoInput.value,
    branch: ghBranchInput.value,
    token: ghTokenInput.value,
    autoSync: ghAutoSyncCheck.checked
  });
  updateSyncBadges();
  showToast('Auto-sync settings saved.');
  if (state.isDirty && state.ghConfig.autoSync && hasWriteConfig(state.ghConfig)) {
    handlePushToGitHub({ silent: true });
  } else if (hasWriteConfig(state.ghConfig)) {
    handlePullFromGitHub({ silent: false, onlyIfNewer: false });
  }
});

pullGhBtn.addEventListener('click', () => handlePullFromGitHub({ silent: false, onlyIfNewer: false }));
pushGhBtn.addEventListener('click', () => handlePushToGitHub({ silent: false }));

// Export / Import / Reset
exportJsonBtn.addEventListener('click', () => {
  const jsonStr = serializeForExport(state);
  downloadTextFile('data.json', jsonStr, 'application/json');
  showToast('Exported data.json');
});

exportCsvBtn.addEventListener('click', () => {
  if (!latestMetrics) return;
  const csvStr = serializeToCsv(latestMetrics.timelineDesc);
  downloadTextFile(`exercise_log_${getTodayISO()}.csv`, csvStr, 'text/csv;charset=utf-8');
  showToast('Exported CSV');
});

importJsonInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.journal)) {
      throw new Error('Invalid Exercise Log JSON format.');
    }
    hydrateState(parsed);
    saveLocalState(parsed);
    state.isDirty = true;
    refreshViews();
    scheduleAutoSync();
    showToast(`Imported ${parsed.journal.length} entries.`);
  } catch (err) {
    showToast(err.message || 'Import failed.', 3500);
  } finally {
    importJsonInput.value = '';
  }
});

resetSeedBtn.addEventListener('click', () => {
  if (!window.confirm('Reset local data back to the original kc_exercises.xlsx snapshot?')) return;
  const seed = buildSeedPayload();
  hydrateState(seed);
  saveLocalState(seed);
  state.isDirty = true;
  refreshViews();
  scheduleAutoSync();
  showToast('Restored Excel seed data.');
});

// Startup bootstrap
async function bootstrap() {
  initTheme();
  initCollapsibles();
  populateGhConfigInputs();

  const local = loadLocalState();
  if (local) {
    hydrateState(local);
    refreshViews();
  } else {
    const seed = buildSeedPayload();
    hydrateState(seed);
    saveLocalState(seed);
    refreshViews();
  }

  await handlePullFromGitHub({ silent: true, onlyIfNewer: Boolean(local) });
}

bootstrap();
