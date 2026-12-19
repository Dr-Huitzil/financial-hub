import { useMemo } from "react";
import { useApp } from "../context/useApp.js";
import {
  getExpectedIncomeForMonth,
  getPaydayDetailsForMonth,
  isThreePaycheckBonusMonth,
} from "../domain/payrollMath.js";

/**
 * Custom React hook to calculate paychecks and expected income for arbitrary months/years.
 */
export default function useIncomePredictor() {
  const { incomeStreams } = useApp();

  const getIncomeForMonth = useMemo(() => {
    return (month, year) => getExpectedIncomeForMonth(incomeStreams, month, year);
  }, [incomeStreams]);

  const getPaydayDetailsForMonthFn = useMemo(() => {
    return (month, year) => getPaydayDetailsForMonth(incomeStreams, month, year);
  }, [incomeStreams]);

  const checkIsBonusMonth = useMemo(() => {
    return (month, year) => isThreePaycheckBonusMonth(incomeStreams, month, year);
  }, [incomeStreams]);

  return {
    incomeStreams,
    getIncomeForMonth,
    getPaydayDetailsForMonth: getPaydayDetailsForMonthFn,
    checkIsBonusMonth,
  };
}
