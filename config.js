export const APP_VERSION = '1.0.0';
export const STORAGE_KEY = 'exercise_log_v1_state';
export const GH_CONFIG_KEY = 'exercise_log_v1_gh_config';
export const THEME_KEY = 'exercise_log_v1_theme';
export const DATA_FILE_PATH = 'data.json';

export const MUSCLE_GROUPS = [
  { key: 'legs', label: 'Legs', color: '#10b981', soft: 'rgba(16, 185, 129, 0.25)' },
  { key: 'core', label: 'Core', color: '#f59e0b', soft: 'rgba(245, 158, 11, 0.25)' },
  { key: 'arms', label: 'Arms', color: '#3b82f6', soft: 'rgba(59, 130, 246, 0.25)' },
  { key: 'uppbdy', label: 'UppBody', color: '#8b5cf6', soft: 'rgba(139, 92, 246, 0.25)' }
];

// Tailored to most frequent patterns in kc_exercises.xlsx
export const QUICK_PRESETS = [
  { label: 'Walk (3)', legs: 3, core: null, arms: null, uppbdy: null, notes: 'walk' },
  { label: 'Walk + Grips', legs: 2, core: null, arms: 2, uppbdy: null, notes: 'walk, grips' },
  { label: 'Walk + Abs/Twists', legs: 2, core: 6, arms: null, uppbdy: null, notes: 'walk, abs, twists' },
  { label: 'Walk + Dumbbells', legs: 2, core: null, arms: 8, uppbdy: 6, notes: 'walk, grips, dumbbells' },
  { label: 'Rest', legs: null, core: null, arms: null, uppbdy: null, notes: 'rest', isRest: true }
];

export const QUICK_TAGS = [
  'walk',
  'grips',
  'dumbbells',
  'abs',
  'twists',
  'pushups',
  'situps',
  'core',
  'squats',
  'calf raises',
  'rest',
  'rest (sick)'
];

export function detectGitHubPagesRepo() {
  const host = window.location.hostname || '';
  if (host.endsWith('.github.io')) {
    const owner = host.replace('.github.io', '');
    const parts = (window.location.pathname || '/').split('/').filter(Boolean);
    const repo = parts.length > 0 ? parts[0] : `${owner}.github.io`;
    return { owner, repo, branch: 'main' };
  }
  return { owner: '', repo: '', branch: 'main' };
}
