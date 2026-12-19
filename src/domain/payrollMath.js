import { parseLocalDate } from "../utils/dateUtils.js";

const MS_PER_DAY = 86400000;

/**
 * Return all bi-weekly payday Date instances falling within `month` (0-indexed) and `year`.
 */
export function getBiWeeklyPaydatesInMonth(anchorDateStr, month, year) {
  if (!anchorDateStr) return [];

  const startOfMonth = new Date(year, month, 1);
  startOfMonth.setHours(0, 0, 0, 0);
  const endOfMonth = new Date(year, month + 1, 0, 23, 59, 59, 999);

  const anchor = parseLocalDate(anchorDateStr);
  anchor.setHours(0, 0, 0, 0);
  if (Number.isNaN(anchor.getTime())) return [];

  const diffDays = Math.round((startOfMonth.getTime() - anchor.getTime()) / MS_PER_DAY);
  const firstStep = Math.ceil(diffDays / 14);

  const dates = [];
  let current = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + firstStep * 14);
  current.setHours(0, 0, 0, 0);

  while (current <= endOfMonth) {
    if (current >= startOfMonth) {
      dates.push(new Date(current));
    }
    current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 14);
    current.setHours(0, 0, 0, 0);
  }

  return dates;
}

/**
 * Compute expected monetary income across all configured streams for a month/year.
 */
export function getExpectedIncomeForMonth(incomeStreams = [], month, year) {
  let totalExpected = 0;

  incomeStreams.forEach((stream) => {
    const amount = parseFloat(stream.amount) || 0;

    if (stream.type === "semi-monthly") {
      const paydaysCount = Array.isArray(stream.dates) ? stream.dates.length : 0;
      totalExpected += paydaysCount * amount;
    } else if (stream.type === "bi-weekly") {
      const paydates = getBiWeeklyPaydatesInMonth(stream.anchorDate, month, year);
      totalExpected += paydates.length * amount;
    }
  });

  return totalExpected;
}

/**
 * Generate chronologically sorted individual paycheck events for a month/year.
 */
export function getPaydayDetailsForMonth(incomeStreams = [], month, year) {
  const details = [];
  const totalDays = new Date(year, month + 1, 0).getDate();

  incomeStreams.forEach((stream) => {
    const amount = parseFloat(stream.amount) || 0;

    if (stream.type === "semi-monthly") {
      const dates = Array.isArray(stream.dates) ? stream.dates : [];
      dates.forEach((d) => {
        const dayNum = parseInt(d, 10) || 15;
        const clampedDay = Math.min(Math.max(1, dayNum), totalDays);
        const paydayDate = new Date(year, month, clampedDay);
        details.push({
          id: `${stream.id}-${clampedDay}`,
          name: stream.name,
          amount,
          type: "semi-monthly",
          date: paydayDate,
          dayLabel: `${clampedDay}th`,
        });
      });
    } else if (stream.type === "bi-weekly") {
      const paydates = getBiWeeklyPaydatesInMonth(stream.anchorDate, month, year);
      paydates.forEach((paydayDate) => {
        details.push({
          id: `${stream.id}-${paydayDate.getTime()}`,
          name: stream.name,
          amount,
          type: "bi-weekly",
          date: paydayDate,
          dayLabel: paydayDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        });
      });
    }
  });

  details.sort((a, b) => a.date - b.date);
  return details;
}

/**
 * Return true if any bi-weekly stream yields 3+ paychecks in the target month/year.
 */
export function isThreePaycheckBonusMonth(incomeStreams = [], month, year) {
  return incomeStreams.some(
    (stream) =>
      stream.type === "bi-weekly" &&
      getBiWeeklyPaydatesInMonth(stream.anchorDate, month, year).length >= 3
  );
}
