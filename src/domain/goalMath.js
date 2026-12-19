import { parseLocalDate } from "../utils/dateUtils.js";

const MS_PER_DAY = 86400000;

/**
 * Calculate required contribution per interval (`daily`, `weekly`, `monthly`)
 * to reach `target` from `current` by `targetDate`.
 */
export function calculateGoalContribution({
  target,
  current = 0,
  targetDate,
  frequency = "monthly",
  today = new Date(),
}) {
  if (!targetDate || !target) return null;

  const parsedTargetDate = parseLocalDate(targetDate);
  if (Number.isNaN(parsedTargetDate.getTime())) return null;
  parsedTargetDate.setHours(0, 0, 0, 0);

  const todayNorm = new Date(today.getTime());
  todayNorm.setHours(0, 0, 0, 0);

  const targetNum = parseFloat(target) || 0;
  const currentNum = parseFloat(current) || 0;
  const needed = Math.max(0, targetNum - currentNum);

  const daysDiff = Math.ceil((parsedTargetDate.getTime() - todayNorm.getTime()) / MS_PER_DAY);

  if (frequency === "daily") {
    return needed / Math.max(1, daysDiff);
  }

  if (frequency === "weekly") {
    const weeksRemaining = Math.max(1, Math.ceil(Math.max(1, daysDiff) / 7));
    return needed / weeksRemaining;
  }

  const yearsDiff = parsedTargetDate.getFullYear() - todayNorm.getFullYear();
  const monthsDiff = yearsDiff * 12 + (parsedTargetDate.getMonth() - todayNorm.getMonth());
  const monthsRemaining = Math.max(1, monthsDiff);
  return needed / monthsRemaining;
}
