import { ExpenseParticipant } from '../types';

/**
 * Converts rupee string or number to integer paise (1 Rupee = 100 Paise)
 */
export function rupeesToPaise(rupees: number | string): number {
  if (typeof rupees === 'string') {
    const cleaned = rupees.replace(/[^0-9.-]/g, '');
    const num = parseFloat(cleaned);
    if (isNaN(num)) return 0;
    return Math.round(num * 100);
  }
  if (isNaN(rupees)) return 0;
  return Math.round(rupees * 100);
}

/**
 * Converts integer paise to float rupees
 */
export function paiseToRupees(paise: number): number {
  return (paise || 0) / 100;
}

/**
 * Formats integer paise into Indian Rupee display (e.g. ₹1,400 or ₹1,400.50)
 */
export function formatINR(paise: number, showPlusSign: boolean = false): string {
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const rupees = absPaise / 100;

  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: absPaise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  if (isNegative) {
    return `-₹${formatted}`;
  }
  if (showPlusSign && paise > 0) {
    return `+₹${formatted}`;
  }
  return `₹${formatted}`;
}

/**
 * Splits integer paise equally across participants without losing or adding any paise.
 * If remainder exists, it is deterministically distributed 1 paise at a time.
 */
export function splitPaiseEqually(
  totalPaise: number,
  participants: { uid: string; name: string }[]
): ExpenseParticipant[] {
  if (!participants || participants.length === 0) return [];
  const count = participants.length;
  const baseShare = Math.floor(totalPaise / count);
  let remainder = totalPaise % count;

  return participants.map((p) => {
    let share = baseShare;
    if (remainder > 0) {
      share += 1;
      remainder -= 1;
    }
    return {
      uid: p.uid,
      name: p.name,
      sharePaise: share,
    };
  });
}
