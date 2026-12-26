import { GH_CONFIG_KEY, DATA_FILE_PATH, detectGitHubPagesRepo } from './config.js';

export function loadGitHubConfig() {
  const detected = detectGitHubPagesRepo();
  try {
    const saved = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || '{}');
    return {
      owner: saved.owner || detected.owner || '',
      repo: saved.repo || detected.repo || '',
      branch: saved.branch || detected.branch || 'main',
      token: saved.token || '',
      autoSync: saved.autoSync !== undefined ? Boolean(saved.autoSync) : true
    };
  } catch {
    return { ...detected, token: '', autoSync: true };
  }
}

export function saveGitHubConfig(cfg) {
  const clean = {
    owner: (cfg.owner || '').trim(),
    repo: (cfg.repo || '').trim(),
    branch: (cfg.branch || 'main').trim() || 'main',
    token: (cfg.token || '').trim(),
    autoSync: cfg.autoSync !== undefined ? Boolean(cfg.autoSync) : true
  };
  localStorage.setItem(GH_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function hasWriteConfig(cfg) {
  return Boolean(cfg.owner && cfg.repo && cfg.token);
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function pullFromGitHub(cfg) {
  if (!cfg.owner || !cfg.repo) {
    throw new Error('Set GitHub Owner and Repo Name first.');
  }
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${DATA_FILE_PATH}?ref=${encodeURIComponent(cfg.branch || 'main')}&t=${Date.now()}`;
  const headers = { Accept: 'application/vnd.github+json' };
  if (cfg.token) {
    headers.Authorization = `Bearer ${cfg.token}`;
  }
  const resp = await fetch(url, { headers, cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`GitHub Pull failed (${resp.status})`);
  }
  const json = await resp.json();
  const decoded = base64ToUtf8(json.content || '');
  const data = JSON.parse(decoded);
  return { data, sha: json.sha };
}

export async function pushToGitHub(cfg, payloadObject, knownSha = null) {
  if (!hasWriteConfig(cfg)) {
    throw new Error('GitHub Owner, Repo, and Fine-Grained PAT are required to sync.');
  }
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${DATA_FILE_PATH}`;
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${cfg.token}`,
    'Content-Type': 'application/json'
  };

  let sha = knownSha;
  const fetchLatestSha = async () => {
    const checkResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(cfg.branch || 'main')}&t=${Date.now()}`, {
      headers,
      cache: 'no-store'
    });
    if (checkResp.ok) {
      const meta = await checkResp.json();
      return meta.sha;
    }
    if (checkResp.status === 404) return null;
    throw new Error(`Could not check remote data.json (${checkResp.status})`);
  };

  if (!sha) {
    sha = await fetchLatestSha();
  }

  const doPut = async (currentSha) => {
    const body = {
      message: `Auto-sync Exercise Log (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`,
      content: utf8ToBase64(JSON.stringify(payloadObject)),
      branch: cfg.branch || 'main'
    };
    if (currentSha) body.sha = currentSha;
    return fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body)
    });
  };

  let putResp = await doPut(sha);

  // If 409 SHA conflict (another device pushed recently), refresh SHA and retry once
  if (putResp.status === 409) {
    sha = await fetchLatestSha();
    putResp = await doPut(sha);
  }

  if (!putResp.ok) {
    const errText = await putResp.text().catch(() => '');
    throw new Error(`GitHub Sync failed (${putResp.status}): ${errText.slice(0, 120)}`);
  }

  const result = await putResp.json();
  return { sha: result.content?.sha || null };
}
