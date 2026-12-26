import { MUSCLE_GROUPS } from './config.js';
import { formatShortMD, formatAvg } from './utils.js';

export function createTrendsModule() {
  const charts = {};
  const windows = {
    history: 15,
    maLine: 90,
    maStacked: 90
  };
  // endOffset: 0 means anchored at latest day (today); positive N shifts window N days earlier
  const endOffsets = {
    history: 0,
    maLine: 0,
    maStacked: 0
  };

  let latestMetrics = null;
  const kpiStripEl = document.getElementById('trendsKpiStrip');

  function getThemeColors() {
    const isLight = document.documentElement.getAttribute('data-theme') !== 'dark';
    return {
      text: isLight ? '#6b6157' : '#b5aa9c',
      grid: isLight ? 'rgba(130, 110, 82, 0.14)' : 'rgba(242, 236, 225, 0.10)',
      totalLine: isLight ? '#2b2623' : '#f2ece1',
      font: "'Patrick Hand', sans-serif"
    };
  }

  function renderKpiCards(kpis) {
    const items = [
      { title: '7-Day Avg', data: kpis.d7 },
      { title: '28-Day Avg', data: kpis.d28 },
      { title: 'All-Time Avg', data: kpis.all }
    ];

    kpiStripEl.innerHTML = items.map(item => `
      <div class="kpi-mini-card">
        <div class="kpi-mini-head">
          <span class="kpi-mini-title">${item.title}</span>
          <span class="kpi-mini-total">${formatAvg(item.data.total)}</span>
        </div>
        <div class="kpi-mini-splits">
          <span><small>Legs</small><strong style="color:var(--c-legs)">${formatAvg(item.data.legs)}</strong></span>
          <span><small>Core</small><strong style="color:var(--c-core)">${formatAvg(item.data.core)}</strong></span>
          <span><small>Arms</small><strong style="color:var(--c-arms)">${formatAvg(item.data.arms)}</strong></span>
          <span><small>UppBody</small><strong style="color:var(--c-uppbdy)">${formatAvg(item.data.uppbdy)}</strong></span>
        </div>
      </div>
    `).join('');
  }

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  function getSeriesSource(chartKey) {
    if (!latestMetrics) return [];
    const asc = latestMetrics.timelineAsc;
    return chartKey === 'history' ? asc : asc.filter(r => r.ma7 !== null);
  }

  function getSliceAndUpdatePanUI(chartKey) {
    const full = getSeriesSource(chartKey);
    const win = windows[chartKey];
    const barEl = document.getElementById(`panBar-${chartKey}`);
    const sliderEl = document.getElementById(`panSlider-${chartKey}`);
    const labelEl = document.getElementById(`panLabel-${chartKey}`);
    const boxEl = document.querySelector(`[data-pan-chart="${chartKey}"]`);

    if (win === 'all' || full.length <= win) {
      endOffsets[chartKey] = 0;
      if (barEl) barEl.classList.add('hidden');
      if (boxEl) boxEl.classList.remove('is-pannable');
      return full;
    }

    const maxOffset = Math.max(0, full.length - win);
    endOffsets[chartKey] = Math.min(Math.max(0, endOffsets[chartKey]), maxOffset);
    const endIdx = full.length - endOffsets[chartKey];
    const startIdx = Math.max(0, endIdx - win);
    const slice = full.slice(startIdx, endIdx);

    if (barEl) barEl.classList.remove('hidden');
    if (boxEl) boxEl.classList.add('is-pannable');
    if (sliderEl) {
      sliderEl.min = '0';
      sliderEl.max = String(maxOffset);
      // Slider right = newest (offset 0), slider left = oldest (offset maxOffset)
      sliderEl.value = String(maxOffset - endOffsets[chartKey]);
    }
    if (labelEl && slice.length) {
      labelEl.textContent = `${slice[0].date} → ${slice[slice.length - 1].date}`;
    }

    return slice;
  }

  function baseOptions(tc, { stacked = false, tooltipNotesMap = null, animate = true } = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: animate ? { duration: 160 } : false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: tc.text,
            boxWidth: 10,
            boxHeight: 10,
            padding: 10,
            font: { family: tc.font, size: 12 }
          }
        },
        tooltip: {
          titleFont: { family: tc.font, size: 13 },
          bodyFont: { family: tc.font, size: 13 },
          callbacks: {
            afterBody(items) {
              if (!tooltipNotesMap || !items.length) return '';
              const idx = items[0].dataIndex;
              const note = tooltipNotesMap[idx];
              return note ? `\nNotes: ${note}` : '';
            }
          }
        }
      },
      scales: {
        x: {
          stacked,
          ticks: { color: tc.text, maxRotation: 0, autoSkip: true, maxTicksLimit: 9, font: { family: tc.font, size: 12 } },
          grid: { display: false }
        },
        y: {
          stacked,
          beginAtZero: true,
          ticks: { color: tc.text, font: { family: tc.font, size: 12 } },
          grid: { color: tc.grid }
        }
      }
    };
  }

  function renderChart(chartKey, { animate = true } = {}) {
    if (!latestMetrics || typeof window.Chart === 'undefined') return;
    const tc = getThemeColors();
    const slice = getSliceAndUpdatePanUI(chartKey);
    const isAll = windows[chartKey] === 'all';

    if (chartKey === 'history') {
      destroyChart('history');
      charts.history = new window.Chart(document.getElementById('chart15dHistory'), {
        type: 'bar',
        data: {
          labels: slice.map(r => formatShortMD(r.date)),
          datasets: MUSCLE_GROUPS.map(g => ({
            label: g.label,
            data: slice.map(r => r[g.key] || 0),
            backgroundColor: g.color,
            borderRadius: 2
          }))
        },
        options: baseOptions(tc, {
          stacked: true,
          tooltipNotesMap: slice.map(r => r.notes),
          animate
        })
      });
      return;
    }

    if (chartKey === 'maLine') {
      destroyChart('maLine');
      charts.maLine = new window.Chart(document.getElementById('chart7dLine'), {
        type: 'line',
        data: {
          labels: slice.map(r => isAll ? r.date.slice(0, 7) : formatShortMD(r.date)),
          datasets: [
            ...MUSCLE_GROUPS.map(g => ({
              label: g.label,
              data: slice.map(r => Number(r.ma7[g.key].toFixed(2))),
              borderColor: g.color,
              backgroundColor: g.color,
              borderWidth: 2,
              pointRadius: 0,
              tension: 0.25
            })),
            {
              label: 'Total',
              data: slice.map(r => Number(r.ma7.total.toFixed(2))),
              borderColor: tc.totalLine,
              backgroundColor: tc.totalLine,
              borderWidth: 2.5,
              borderDash: [5, 3],
              pointRadius: 0,
              tension: 0.25
            }
          ]
        },
        options: baseOptions(tc, { stacked: false, animate })
      });
      return;
    }

    if (chartKey === 'maStacked') {
      destroyChart('maStacked');
      // When "All" is selected (~970 days), stacked area is cleaner and sharper than 970 1px bars
      if (isAll) {
        charts.maStacked = new window.Chart(document.getElementById('chart7dStacked'), {
          type: 'line',
          data: {
            labels: slice.map(r => r.date.slice(0, 7)),
            datasets: MUSCLE_GROUPS.map(g => ({
              label: g.label,
              data: slice.map(r => Number(r.ma7[g.key].toFixed(2))),
              borderColor: g.color,
              backgroundColor: g.soft,
              fill: true,
              borderWidth: 1.3,
              pointRadius: 0,
              tension: 0.2
            }))
          },
          options: baseOptions(tc, { stacked: true, animate })
        });
      } else {
        charts.maStacked = new window.Chart(document.getElementById('chart7dStacked'), {
          type: 'bar',
          data: {
            labels: slice.map(r => formatShortMD(r.date)),
            datasets: MUSCLE_GROUPS.map(g => ({
              label: g.label,
              data: slice.map(r => Number(r.ma7[g.key].toFixed(2))),
              backgroundColor: g.color,
              barPercentage: 1.0,
              categoryPercentage: 0.92
            }))
          },
          options: baseOptions(tc, { stacked: true, animate })
        });
      }
    }
  }

  function renderAllCharts() {
    renderChart('history');
    renderChart('maLine');
    renderChart('maStacked');
  }

  function shiftPan(chartKey, deltaDays) {
    const win = windows[chartKey];
    if (win === 'all') return;
    const full = getSeriesSource(chartKey);
    const maxOffset = Math.max(0, full.length - win);
    const next = Math.min(Math.max(0, endOffsets[chartKey] + deltaDays), maxOffset);
    if (next !== endOffsets[chartKey]) {
      endOffsets[chartKey] = next;
      renderChart(chartKey, { animate: false });
    }
  }

  // Bind segmented timeframe buttons
  document.querySelectorAll('.seg-control').forEach(ctrl => {
    ctrl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const chartKey = ctrl.dataset.chart;
      ctrl.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const raw = btn.dataset.days;
      windows[chartKey] = raw === 'all' ? 'all' : Number(raw);
      endOffsets[chartKey] = 0; // Reset to latest (today) on window change
      renderChart(chartKey, { animate: true });
    });
  });

  // Bind horizontal scrollbar sliders
  ['history', 'maLine', 'maStacked'].forEach(chartKey => {
    const sliderEl = document.getElementById(`panSlider-${chartKey}`);
    if (sliderEl) {
      sliderEl.addEventListener('input', () => {
        const maxOffset = Number(sliderEl.max) || 0;
        endOffsets[chartKey] = maxOffset - Number(sliderEl.value);
        renderChart(chartKey, { animate: false });
      });
    }

    // Bind direct touch swipe, mouse drag, and horizontal wheel on chart box
    const boxEl = document.querySelector(`[data-pan-chart="${chartKey}"]`);
    if (!boxEl) return;

    let dragStartX = null;
    let dragStartOffset = 0;

    const getDaysPerPixel = () => {
      const win = windows[chartKey];
      if (win === 'all') return 0;
      const w = Math.max(200, boxEl.clientWidth - 40);
      return win / w;
    };

    boxEl.addEventListener('touchstart', (e) => {
      if (windows[chartKey] === 'all' || e.touches.length !== 1) return;
      dragStartX = e.touches[0].clientX;
      dragStartOffset = endOffsets[chartKey];
    }, { passive: true });

    boxEl.addEventListener('touchmove', (e) => {
      if (dragStartX === null || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - dragStartX;
      // Swiping finger right reveals earlier history (increases endOffset)
      const deltaDays = Math.round(dx * getDaysPerPixel());
      const full = getSeriesSource(chartKey);
      const maxOffset = Math.max(0, full.length - windows[chartKey]);
      const next = Math.min(Math.max(0, dragStartOffset + deltaDays), maxOffset);
      if (next !== endOffsets[chartKey]) {
        endOffsets[chartKey] = next;
        renderChart(chartKey, { animate: false });
      }
    }, { passive: true });

    boxEl.addEventListener('touchend', () => {
      dragStartX = null;
    });

    boxEl.addEventListener('mousedown', (e) => {
      if (windows[chartKey] === 'all') return;
      dragStartX = e.clientX;
      dragStartOffset = endOffsets[chartKey];
      boxEl.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (dragStartX === null) return;
      const dx = e.clientX - dragStartX;
      const deltaDays = Math.round(dx * getDaysPerPixel());
      const full = getSeriesSource(chartKey);
      const maxOffset = Math.max(0, full.length - windows[chartKey]);
      const next = Math.min(Math.max(0, dragStartOffset + deltaDays), maxOffset);
      if (next !== endOffsets[chartKey]) {
        endOffsets[chartKey] = next;
        renderChart(chartKey, { animate: false });
      }
    });

    window.addEventListener('mouseup', () => {
      if (dragStartX !== null) {
        dragStartX = null;
        boxEl.classList.remove('is-dragging');
      }
    });

    boxEl.addEventListener('wheel', (e) => {
      if (windows[chartKey] === 'all') return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 4) {
        e.preventDefault();
        const step = Math.max(1, Math.round(windows[chartKey] / 12));
        // Scroll left (deltaX < 0) goes back in time (offset increases)
        shiftPan(chartKey, e.deltaX < 0 ? step : -step);
      }
    }, { passive: false });
  });

  return {
    update(metrics, { isVisible = false } = {}) {
      latestMetrics = metrics;
      renderKpiCards(metrics.kpis);
      if (isVisible) {
        renderAllCharts();
      }
    },
    renderIfReady() {
      renderAllCharts();
    }
  };
}
