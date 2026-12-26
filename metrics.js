import { getTodayISO, addDaysISO, diffDaysISO, getWeekdayLetter, isWeekendISO } from './utils.js';

/**
 * Builds continuous daily timeline from startDate through today (inclusive),
 * computes exact 7d moving averages, and returns both chronological (asc)
 * and antichronological (desc) arrays plus KPI summary windows (7d, 28d, All).
 */
export function computeMetrics(journalMap, startDate = '2024-04-30') {
  const today = getTodayISO();
  let effectiveStart = startDate;

  // Expand start date earlier if user has older custom entries
  for (const d of journalMap.keys()) {
    if (d < effectiveStart) effectiveStart = d;
  }

  const totalDays = Math.max(1, diffDaysISO(effectiveStart, today) + 1);
  const timelineAsc = [];

  for (let i = 0; i < totalDays; i++) {
    const date = addDaysISO(effectiveStart, i);
    const entry = journalMap.get(date);
    const legs = entry?.legs ?? null;
    const core = entry?.core ?? null;
    const arms = entry?.arms ?? null;
    const uppbdy = entry?.uppbdy ?? null;
    const notes = entry?.notes ?? '';
    const total = (legs || 0) + (core || 0) + (arms || 0) + (uppbdy || 0);

    timelineAsc.push({
      date,
      dayLetter: getWeekdayLetter(date),
      isWeekend: isWeekendISO(date),
      isToday: date === today,
      legs,
      core,
      arms,
      uppbdy,
      total,
      notes,
      ma7: null
    });
  }

  // Rolling 7-day moving averages (matches Journal!J16:N1037 starting at index 6)
  let sumL = 0, sumC = 0, sumA = 0, sumU = 0;
  for (let i = 0; i < timelineAsc.length; i++) {
    const cur = timelineAsc[i];
    sumL += cur.legs || 0;
    sumC += cur.core || 0;
    sumA += cur.arms || 0;
    sumU += cur.uppbdy || 0;

    if (i >= 7) {
      const old = timelineAsc[i - 7];
      sumL -= old.legs || 0;
      sumC -= old.core || 0;
      sumA -= old.arms || 0;
      sumU -= old.uppbdy || 0;
    }

    if (i >= 6) {
      const l = sumL / 7;
      const c = sumC / 7;
      const a = sumA / 7;
      const u = sumU / 7;
      cur.ma7 = { legs: l, core: c, arms: a, uppbdy: u, total: l + c + a + u };
    }
  }

  const avgWindow = (windowDays) => {
    const slice = windowDays ? timelineAsc.slice(-windowDays) : timelineAsc;
    const denom = windowDays || timelineAsc.length;
    let l = 0, c = 0, a = 0, u = 0;
    for (const r of slice) {
      l += r.legs || 0;
      c += r.core || 0;
      a += r.arms || 0;
      u += r.uppbdy || 0;
    }
    return {
      legs: l / denom,
      core: c / denom,
      arms: a / denom,
      uppbdy: u / denom,
      total: (l + c + a + u) / denom
    };
  };

  const kpis = {
    all: avgWindow(null),
    d28: avgWindow(28),
    d7: avgWindow(7)
  };

  const timelineDesc = [...timelineAsc].reverse();

  return {
    today,
    startDate: effectiveStart,
    totalDays,
    timelineAsc,
    timelineDesc,
    kpis
  };
}
