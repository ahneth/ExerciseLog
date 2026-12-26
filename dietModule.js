import { REFERENCE_PLANS } from './seedData.js';
import { getTodayISO, diffDaysISO, addDaysISO, escapeHtml } from './utils.js';

export function createDietModule({ onDietChange }) {
  let currentDiet = { lowCarb: [], fasting168: [] };

  const statusRowEl = document.getElementById('dietStatusRow');
  const lcTbody = document.getElementById('lowCarbTableBody');
  const fTbody = document.getElementById('fastingTableBody');
  const refContainer = document.getElementById('referencePlansContainer');
  const addLowCarbBtn = document.getElementById('addLowCarbBtn');
  const addFastingBtn = document.getElementById('addFastingBtn');

  function getCycleStatus(cycle, today) {
    if (today >= cycle.start && today <= cycle.end) {
      const dayNum = diffDaysISO(cycle.start, today) + 1;
      const total = diffDaysISO(cycle.start, cycle.end) + 1;
      return { type: 'active', label: `Day ${dayNum}/${total}`, cls: 'status-active' };
    }
    if (today < cycle.start) {
      const daysUntil = diffDaysISO(today, cycle.start);
      return { type: 'upcoming', label: `In ${daysUntil}d`, cls: 'status-upcoming' };
    }
    return { type: 'done', label: 'Done', cls: 'status-done' };
  }

  function renderStatusBanners() {
    const today = getTodayISO();
    const cards = [
      { title: 'Low Carb Protocol', list: currentDiet.lowCarb },
      { title: '16:8 Intermittent Fasting', list: currentDiet.fasting168 }
    ];

    statusRowEl.innerHTML = cards.map(c => {
      const sorted = [...c.list].sort((a, b) => a.start.localeCompare(b.start));
      const active = sorted.find(x => today >= x.start && today <= x.end);
      const upcoming = sorted.find(x => x.start > today);

      if (active) {
        const st = getCycleStatus(active, today);
        return `
          <div class="status-banner">
            <div>
              <strong>${c.title}</strong>
              <div class="muted">${active.start} → ${active.end}</div>
            </div>
            <span class="status-pill status-active">Active · ${st.label}</span>
          </div>
        `;
      }
      if (upcoming) {
        const st = getCycleStatus(upcoming, today);
        return `
          <div class="status-banner">
            <div>
              <strong>${c.title}</strong>
              <div class="muted">Next: ${upcoming.start} → ${upcoming.end}</div>
            </div>
            <span class="status-pill status-upcoming">Next ${st.label}</span>
          </div>
        `;
      }
      return `
        <div class="status-banner">
          <div>
            <strong>${c.title}</strong>
            <div class="muted">No upcoming cycle scheduled</div>
          </div>
          <span class="status-pill status-done">Idle</span>
        </div>
      `;
    }).join('');
  }

  function renderCycleTable(tbodyEl, list, key) {
    const today = getTodayISO();
    const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start));

    tbodyEl.innerHTML = sorted.map((c, idx) => {
      const days = diffDaysISO(c.start, c.end) + 1;
      const gap = idx > 0 ? diffDaysISO(sorted[idx - 1].end, c.start) : '—';
      const st = getCycleStatus(c, today);
      return `
        <tr data-diet-key="${key}" data-cycle-id="${escapeHtml(c.id)}">
          <td>${idx + 1}</td>
          <td><input type="date" class="date-inline" data-diet-field="start" value="${c.start}" /></td>
          <td><input type="date" class="date-inline" data-diet-field="end" value="${c.end}" /></td>
          <td class="col-num">${days > 0 ? days : '—'}</td>
          <td class="col-num">${gap}</td>
          <td><span class="status-pill ${st.cls}">${st.label}</span></td>
          <td><button class="btn btn-xs btn-ghost" data-delete-cycle title="Delete cycle">×</button></td>
        </tr>
      `;
    }).join('');
  }

  function renderReferencePlans() {
    const plans = [REFERENCE_PLANS.shredding, REFERENCE_PLANS.bulking];
    refContainer.innerHTML = plans.map(plan => `
      <article class="card">
        <div class="collapse-head-bar">
          <div>
            <h2 style="margin:0;font-family:var(--font-hand-title);font-size:19px;">${escapeHtml(plan.name)} Mode</h2>
            <p class="card-sub">Target 7d Avg: Total ${plan.targetAvg.total} (Legs ${plan.targetAvg.legs} · Core ${plan.targetAvg.core} · Arms ${plan.targetAvg.arms} · UppBody ${plan.targetAvg.uppbdy})</p>
          </div>
        </div>
        <div class="ref-rules">
          <div>
            <strong>Diet Rules</strong>
            <ul>${plan.dietRules.map(r => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
          </div>
          <div>
            <strong>Meals</strong>
            <ul>${Object.entries(plan.meals).map(([k, v]) => `<li><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</li>`).join('')}</ul>
          </div>
        </div>
        <div class="table-wrap">
          <table class="simple-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Workout</th>
                <th class="col-num">Legs</th>
                <th class="col-num">Core</th>
                <th class="col-num">Arms</th>
                <th class="col-num">UppBody</th>
                <th class="col-num">Tot</th>
              </tr>
            </thead>
            <tbody>
              ${plan.schedule.map(s => `
                <tr>
                  <td><strong>${s.day}</strong></td>
                  <td>${escapeHtml(s.workout)}</td>
                  <td class="col-num" style="color:var(--c-legs)">${s.legs ?? ''}</td>
                  <td class="col-num" style="color:var(--c-core)">${s.core ?? ''}</td>
                  <td class="col-num" style="color:var(--c-arms)">${s.arms ?? ''}</td>
                  <td class="col-num" style="color:var(--c-uppbdy)">${s.uppbdy ?? ''}</td>
                  <td class="col-num"><strong>${s.total}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </article>
    `).join('');
  }

  function handleTableEvents(tbodyEl) {
    tbodyEl.addEventListener('change', (e) => {
      const inp = e.target.closest('input[data-diet-field]');
      if (!inp) return;
      const tr = inp.closest('tr[data-cycle-id]');
      const key = tr.dataset.dietKey;
      const id = tr.dataset.cycleId;
      const item = currentDiet[key].find(x => x.id === id);
      if (item && inp.value) {
        item[inp.dataset.dietField] = inp.value;
        onDietChange(currentDiet);
      }
    });

    tbodyEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-delete-cycle]');
      if (!btn) return;
      const tr = btn.closest('tr[data-cycle-id]');
      const key = tr.dataset.dietKey;
      const id = tr.dataset.cycleId;
      currentDiet[key] = currentDiet[key].filter(x => x.id !== id);
      onDietChange(currentDiet);
    });
  }

  handleTableEvents(lcTbody);
  handleTableEvents(fTbody);

  addLowCarbBtn.addEventListener('click', () => {
    const start = getTodayISO();
    const end = addDaysISO(start, 99);
    currentDiet.lowCarb.push({ id: `lc-${Date.now()}`, start, end });
    onDietChange(currentDiet);
  });

  addFastingBtn.addEventListener('click', () => {
    const start = getTodayISO();
    const end = addDaysISO(start, 55);
    currentDiet.fasting168.push({ id: `f168-${Date.now()}`, start, end });
    onDietChange(currentDiet);
  });

  renderReferencePlans();

  return {
    update(diet) {
      currentDiet = diet || { lowCarb: [], fasting168: [] };
      renderStatusBanners();
      renderCycleTable(lcTbody, currentDiet.lowCarb, 'lowCarb');
      renderCycleTable(fTbody, currentDiet.fasting168, 'fasting168');
    }
  };
}
