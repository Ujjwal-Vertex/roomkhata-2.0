import { AttendanceStatus, SalarySettings } from '../types';

export const DEFAULT_SALARY_SETTINGS: SalarySettings = {
  standardHours: 8,
  standardDailyRatePaise: 70000, // ₹700 for 8 hours regular
  extendedHours: 12,
  extendedDailyRatePaise: 101600, // ₹1,016 for 12 hours (₹700 regular + 4h OT @ ₹79 = ₹316)
  otHourlyRatePaise: 7900, // ₹79 per hour OT
  thursdayOtHourlyRatePaise: 7900, // ₹79 per hour Thursday OT (customizable)
  referenceMonthlySalaryPaise: 2100000, // ₹21,000 (30 days × ₹700)
};

export interface DailySalaryCalculation {
  workingHours: number;
  regularHours: number;
  otHours: number;
  baseSalaryPaise: number;
  otSalaryPaise: number;
  totalSalaryPaise: number;
  isThursdayOTSpecial?: boolean;
  effectiveOtRatePaise?: number;
}

/**
 * Calculates exact daily pay according to Room Khata's Job Regular rules:
 * - Regular Shift (Normal Days): 8 Hours = ₹700 Base
 * - Overtime (OT): ₹79 per hour beyond 8 hours
 * - 12-Hour Shift (Normal Days): 8h Regular (₹700) + 4h OT (4 × ₹79 = ₹316) = ₹1,016 Total
 * - THURSDAY SPECIAL RULE (गुरुवार विशेष):
 *   Thursday is Weekly Off. If worked, all 8h or 12h (or custom) hours count 100% as OVERTIME (OT)
 *   Rate can be default ₹79/hr or customized by the user!
 * - If status is Absent (A), Leave (L), or Weekly Off (WO) with 0h: ₹0
 */
export function calculateDailySalary(
  status: AttendanceStatus,
  hours: number,
  settings: SalarySettings = DEFAULT_SALARY_SETTINGS,
  isThursday: boolean = false,
  customThursdayRatePaise?: number
): DailySalaryCalculation {
  const workingHours = Math.max(0, hours || 0);

  // If absent, leave, or weekly off with 0 hours
  if (status !== 'P' || workingHours === 0) {
    return {
      workingHours: 0,
      regularHours: 0,
      otHours: 0,
      baseSalaryPaise: 0,
      otSalaryPaise: 0,
      totalSalaryPaise: 0,
      isThursdayOTSpecial: false,
    };
  }

  const standardHours = settings.standardHours || 8;
  const standardDailyRate = settings.standardDailyRatePaise || 70000;
  const otRate = settings.otHourlyRatePaise || 7900; // ₹79 per hour default

  // Effective Thursday OT rate: custom rate if provided, or room settings, or default 7900 (₹79)
  const effectiveThursdayRate =
    customThursdayRatePaise !== undefined && customThursdayRatePaise > 0
      ? customThursdayRatePaise
      : settings.thursdayOtHourlyRatePaise || otRate || 7900;

  let regularHours = 0;
  let otHours = 0;
  let baseSalaryPaise = 0;
  let otSalaryPaise = 0;

  if (isThursday) {
    // ⚡ THURSDAY SPECIAL: All worked hours (8h, 12h, or custom) count as 100% OT @ Thursday rate
    regularHours = 0;
    otHours = workingHours;
    baseSalaryPaise = 0;
    otSalaryPaise = Math.round(workingHours * effectiveThursdayRate);
  } else {
    // Standard Days:
    if (workingHours <= standardHours) {
      // Up to 8 hours regular
      regularHours = workingHours;
      otHours = 0;
      baseSalaryPaise = standardDailyRate;
      otSalaryPaise = 0;
    } else {
      // More than 8 hours (e.g. 12 hours: 8h regular + 4h OT)
      regularHours = standardHours;
      otHours = Math.round((workingHours - standardHours) * 100) / 100;
      baseSalaryPaise = standardDailyRate;
      otSalaryPaise = Math.round(otHours * otRate);
    }
  }

  const totalSalaryPaise = baseSalaryPaise + otSalaryPaise;

  return {
    workingHours,
    regularHours,
    otHours,
    baseSalaryPaise,
    otSalaryPaise,
    totalSalaryPaise,
    isThursdayOTSpecial: isThursday,
    effectiveOtRatePaise: isThursday ? effectiveThursdayRate : otRate,
  };
}
