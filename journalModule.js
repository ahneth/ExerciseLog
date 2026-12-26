import { QUICK_PRESETS, QUICK_TAGS } from './config.js';
import { formatAvg, formatShortMD, parseScoreInput, escapeHtml } from './utils.js';

const PAGE_SIZE = 100;

export function createJournalModule({ onEntryChange }) {
  let latestMetrics = null;
  let searchQuery = '';
  let muscleFilter = 'all';
  let visibleCount = PAGE_SIZE;
  let activeDate = null;

  const kpiTbody = document.getElementById('kpiTableBody');
  const kpiCollapsedSummary = document.getElementById('kpiCollapsedSummary');
  const tbody = document.getElementById('journalTableBody');
  const gridScroll = document.getElementById('journalGridScroll');
  const searchInput = document.getElementById('journalSearch');
  const muscleFiltersEl = document.getElementById('muscleFilters');
  const rowCountBadge = document.getElementById('rowCountBadge');
  const loadMoreWrap = document.getElementById('loadMoreWrap');
  const loadMoreBtn = document.getElementById('loadMoreBtn');
  const jumpTodayBtn = document.getElementById('jumpTodayBtn');
  const activeDateLabel = document.getElementById('activeDateLabel');
  const presetChipsEl = document.getElementById('presetChips');
  const tagChipsEl = document.getElementById('tagChips');

  function autoResizeTextarea(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(26, el.scrollHeight)}px`;
  }

  function resizeAllNoteAreas() {
    tbody.querySelectorAll('textarea.cell-notes-area').forEach(autoResizeTextarea);
  }

  function renderQuickChips() {
    presetChipsEl.innerHTML = QUICK_PRESETS.map((p, idx) =>
      `<button type="button" class="chip ${p.isRest ? 'chip-rest' : 'chip-preset'}" data-preset-idx="${idx}">${escapeHtml(p.label)}</button>`
    ).join('');

    tagChipsEl.innerHTML = QUICK_TAGS.map(tag =>
      `<button type="button" class="chip" data-tag="${escapeHtml(tag)}">+ ${escapeHtml(tag)}</button>`
    ).join('');
  }

  function setActiveDate(dateStr) {
    activeDate = dateStr;
    if (latestMetrics && dateStr === latestMetrics.today) {
      activeDateLabel.textContent = `Today (${dateStr})`;
    } else {
      activeDateLabel.textContent = dateStr || 'Today';
    }
    tbody.querySelectorAll('tr.is-selected').forEach(tr => tr.classList.remove('is-selected'));
    if (dateStr) {
      const targetTr = tbody.querySelector(`tr[data-date="${dateStr}"]`);
      if (targetTr) targetTr.classList.add('is-selected');
    }
  }

  function getFilteredRows() {
    if (!latestMetrics) return [];
    const q = searchQuery.trim().toLowerCase();
    return latestMetrics.timelineDesc.filter(row => {
      if (muscleFilter === 'legs' && !(row.legs > 0)) return false;
      if (muscleFilter === 'core' && !(row.core > 0)) return false;
      if (muscleFilter === 'arms' && !(row.arms > 0)) return false;
      if (muscleFilter === 'uppbdy' && !(row.uppbdy > 0)) return false;
      if (muscleFilter === 'rest' && row.total > 0) return false;
      if (q) {
        const hay = `${row.date} ${row.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderKpis(kpis) {
    if (kpiCollapsedSummary) {
      kpiCollapsedSummary.textContent = `7d: ${formatAvg(kpis.d7.total)} · 28d: ${formatAvg(kpis.d28.total)} · All: ${formatAvg(kpis.all.total)}`;
    }

    const rows = [
      { label: '7d Avg', data: kpis.d7, compare: kpis.all },
      { label: '28d Avg', data: kpis.d28, compare: kpis.all },
      { label: 'All Avg', data: kpis.all, compare: null }
    ];

    kpiTbody.innerHTML = rows.map(r => {
      let deltaHtml = '';
      if (r.compare && r.compare.total > 0) {
        const diff = r.data.total - r.compare.total;
        const cls = diff >= 0 ? 'up' : 'down';
        const sign = diff >= 0 ? '+' : '';
        deltaHtml = `<span class="kpi-delta ${cls}">${sign}${diff.toFixed(1)}</span>`;
      }
      return `
        <tr>
          <td class="kpi-row-label">${r.label}</td>
          <td class="col-num">${formatAvg(r.data.legs)}</td>
          <td class="col-num">${formatAvg(r.data.core)}</td>
          <td class="col-num">${formatAvg(r.data.arms)}</td>
          <td class="col-num">${formatAvg(r.data.uppbdy)}</td>
          <td class="col-num col-total">${formatAvg(r.data.total)}${deltaHtml}</td>
        </tr>
      `;
    }).join('');
  }

  function buildRowHtml(row) {
    const classes = [];
    if (row.isWeekend) classes.push('is-weekend');
    if (row.isToday) classes.push('is-today');
    if (row.date === activeDate) classes.push('is-selected');

    const totalClass = row.total > 0 ? 'cell-total' : 'cell-total is-zero';
    const shortMD = formatShortMD(row.date);

    return `
      <tr data-date="${row.date}" class="${classes.join(' ')}">
        <td>
          <div class="cell-date" data-select-date="${row.date}" title="${row.date}">
            <span class="date-full">${row.date}</span>
            <span class="date-short">${shortMD}</span>
            <span class="day-tag">${row.dayLetter}</span>
            ${row.isToday ? '<span class="today-star" title="Today">★</span>' : ''}
          </div>
        </td>
        <td><input type="text" inputmode="decimal" class="cell-input ${row.legs ? 'has-legs' : ''}" data-field="legs" value="${row.legs ?? ''}" aria-label="Legs ${row.date}" /></td>
        <td><input type="text" inputmode="decimal" class="cell-input ${row.core ? 'has-core' : ''}" data-field="core" value="${row.core ?? ''}" aria-label="Core ${row.date}" /></td>
        <td><input type="text" inputmode="decimal" class="cell-input ${row.arms ? 'has-arms' : ''}" data-field="arms" value="${row.arms ?? ''}" aria-label="Arms ${row.date}" /></td>
        <td><input type="text" inputmode="decimal" class="cell-input ${row.uppbdy ? 'has-uppbdy' : ''}" data-field="uppbdy" value="${row.uppbdy ?? ''}" aria-label="UppBdy ${row.date}" /></td>
        <td class="${totalClass}" data-total-cell>${row.total}</td>
        <td><textarea rows="1" class="cell-notes-area" data-field="notes" placeholder="walk, grips..." aria-label="Notes ${row.date}">${escapeHtml(row.notes)}</textarea></td>
      </tr>
    `;
  }

  function renderGrid() {
    const filtered = getFilteredRows();
    const slice = filtered.slice(0, visibleCount);
    rowCountBadge.textContent = `${filtered.length} rows`;

    const htmlParts = [];
    let lastYear = null;
    for (const row of slice) {
      const yr = row.date.slice(0, 4);
      if (yr !== lastYear) {
        if (lastYear !== null) {
          htmlParts.push(`<tr class="year-divider"><td colspan="7">${yr}</td></tr>`);
        }
        lastYear = yr;
      }
      htmlParts.push(buildRowHtml(row));
    }

    tbody.innerHTML = htmlParts.join('');
    requestAnimationFrame(resizeAllNoteAreas);

    if (filtered.length > visibleCount) {
      loadMoreWrap.classList.remove('hidden');
      loadMoreBtn.textContent = `Load older rows (${filtered.length - visibleCount} remaining)`;
    } else {
      loadMoreWrap.classList.add('hidden');
    }
  }

  function updateRowVisualsInPlace(tr, entry) {
    const total = (entry.legs || 0) + (entry.core || 0) + (entry.arms || 0) + (entry.uppbdy || 0);
    const totalCell = tr.querySelector('[data-total-cell]');
    if (totalCell) {
      totalCell.textContent = total;
      totalCell.className = total > 0 ? 'cell-total' : 'cell-total is-zero';
    }
    for (const f of ['legs', 'core', 'arms', 'uppbdy']) {
      const inp = tr.querySelector(`input[data-field="${f}"]`);
      if (inp) {
        inp.classList.toggle(`has-${f}`, Boolean(entry[f]));
      }
    }
  }

  function readRowFromDom(tr) {
    const date = tr.dataset.date;
    return {
      date,
      legs: parseScoreInput(tr.querySelector('input[data-field="legs"]').value),
      core: parseScoreInput(tr.querySelector('input[data-field="core"]').value),
      arms: parseScoreInput(tr.querySelector('input[data-field="arms"]').value),
      uppbdy: parseScoreInput(tr.querySelector('input[data-field="uppbdy"]').value),
      notes: tr.querySelector('[data-field="notes"]').value.trim()
    };
  }

  function findAdjacentDataRow(tr, dir) {
    let cur = dir > 0 ? tr.nextElementSibling : tr.previousElementSibling;
    while (cur && !cur.dataset.date) {
      cur = dir > 0 ? cur.nextElementSibling : cur.previousElementSibling;
    }
    return cur;
  }

  // Event delegation for inline editing
  tbody.addEventListener('focusin', (e) => {
    const tr = e.target.closest('tr[data-date]');
    if (tr) setActiveDate(tr.dataset.date);
  });

  tbody.addEventListener('click', (e) => {
    const dateEl = e.target.closest('[data-select-date]');
    if (dateEl) {
      setActiveDate(dateEl.dataset.selectDate);
    }
  });

  tbody.addEventListener('input', (e) => {
    const fieldEl = e.target.closest('[data-field]');
    if (!fieldEl) return;
    if (fieldEl.tagName === 'TEXTAREA') {
      autoResizeTextarea(fieldEl);
    }
    const tr = fieldEl.closest('tr[data-date]');
    if (!tr) return;
    const entry = readRowFromDom(tr);
    updateRowVisualsInPlace(tr, entry);
    onEntryChange(entry, { skipGridRerender: true });
  });

  // Excel-like keyboard navigation for numeric score cells
  tbody.addEventListener('keydown', (e) => {
    const input = e.target.closest('input[data-field]');
    if (!input) return;
    const field = input.dataset.field;
    const tr = input.closest('tr[data-date]');
    if (!tr) return;

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextTr = findAdjacentDataRow(tr, 1);
      const nextInp = nextTr?.querySelector(`input[data-field="${field}"]`);
      if (nextInp) {
        nextInp.focus();
        nextInp.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevTr = findAdjacentDataRow(tr, -1);
      const prevInp = prevTr?.querySelector(`input[data-field="${field}"]`);
      if (prevInp) {
        prevInp.focus();
        prevInp.select();
      }
    }
  });

  // Quick Presets
  presetChipsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset-idx]');
    if (!btn || !latestMetrics) return;
    const preset = QUICK_PRESETS[Number(btn.dataset.presetIdx)];
    const targetDate = activeDate || latestMetrics.today;
    onEntryChange({
      date: targetDate,
      legs: preset.legs,
      core: preset.core,
      arms: preset.arms,
      uppbdy: preset.uppbdy,
      notes: preset.notes
    }, { skipGridRerender: false });
  });

  // Quick Note Tags
  tagChipsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tag]');
    if (!btn || !latestMetrics) return;
    const tag = btn.dataset.tag;
    const targetDate = activeDate || latestMetrics.today;
    const existing = latestMetrics.timelineDesc.find(r => r.date === targetDate);
    if (!existing) return;

    const currentTags = existing.notes
      ? existing.notes.split(',').map(s => s.trim()).filter(Boolean)
      : [];
    const idx = currentTags.findIndex(t => t.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) {
      currentTags.splice(idx, 1);
    } else {
      currentTags.push(tag);
    }

    onEntryChange({
      date: targetDate,
      legs: existing.legs,
      core: existing.core,
      arms: existing.arms,
      uppbdy: existing.uppbdy,
      notes: currentTags.join(', ')
    }, { skipGridRerender: false });
  });

  // Search & Muscle Filter
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    visibleCount = PAGE_SIZE;
    renderGrid();
  });

  muscleFiltersEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill[data-filter]');
    if (!pill) return;
    muscleFiltersEl.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    muscleFilter = pill.dataset.filter;
    visibleCount = PAGE_SIZE;
    renderGrid();
  });

  // Progressive scroll loading
  loadMoreBtn.addEventListener('click', () => {
    visibleCount += PAGE_SIZE;
    renderGrid();
  });

  gridScroll.addEventListener('scroll', () => {
    if (gridScroll.scrollTop + gridScroll.clientHeight >= gridScroll.scrollHeight - 120) {
      const filtered = getFilteredRows();
      if (visibleCount < filtered.length) {
        visibleCount += PAGE_SIZE;
        renderGrid();
      }
    }
  });

  jumpTodayBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    muscleFilter = 'all';
    muscleFiltersEl.querySelectorAll('.pill').forEach(p => p.classList.toggle('active', p.dataset.filter === 'all'));
    visibleCount = PAGE_SIZE;
    renderGrid();
    gridScroll.scrollTop = 0;
    if (latestMetrics) setActiveDate(latestMetrics.today);
  });

  window.addEventListener('resize', () => {
    requestAnimationFrame(resizeAllNoteAreas);
  });

  renderQuickChips();

  return {
    update(metrics, { skipGridRerender = false } = {}) {
      latestMetrics = metrics;
      if (!activeDate) activeDate = metrics.today;
      renderKpis(metrics.kpis);
      if (!skipGridRerender) {
        renderGrid();
      }
      setActiveDate(activeDate);
    }
  };
}
