/** Sales period picked by month. Months are "YYYY-MM" strings: they sort like dates. */
export type Period = { start: string; end: string };

/** Below one year, too few sales and seasonal effects make a median price misleading. */
export const MIN_MONTHS = 12;

export function shiftMonth(month: string, offset: number): string {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
}

export function listMonths(start: string, end: string): string[] {
  const months: string[] = [];
  for (let month = start; month <= end; month = shiftMonth(month, 1)) months.push(month);
  return months;
}

/** Last 12 months: the period used for the score. */
export function latestPeriod(available: Period): Period {
  const start = shiftMonth(available.end, 1 - MIN_MONTHS);
  return { start: start > available.start ? start : available.start, end: available.end };
}

/** Move one end of the period; the other end follows when less than 12 months would remain. */
export function changeStart(period: Period, start: string): Period {
  const earliestEnd = shiftMonth(start, MIN_MONTHS - 1);
  return { start, end: period.end > earliestEnd ? period.end : earliestEnd };
}

export function changeEnd(period: Period, end: string): Period {
  const latestStart = shiftMonth(end, 1 - MIN_MONTHS);
  return { start: period.start < latestStart ? period.start : latestStart, end };
}

/** First and last day, as the API expects them. */
export function periodToDates({ start, end }: Period): { from: string; to: string } {
  const lastDay = new Date(`${shiftMonth(end, 1)}-01T00:00:00Z`);
  lastDay.setUTCDate(0);
  return { from: `${start}-01`, to: lastDay.toISOString().slice(0, 10) };
}
