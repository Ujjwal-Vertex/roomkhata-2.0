import { RoomMember, ExpenseCategory } from '../types';

export interface ParsedVoiceExpense {
  title: string;
  amountRupees: string;
  category: ExpenseCategory;
  payerUid?: string;
  payerName?: string;
}

/**
 * Intelligent voice text parser for Hindi & English expense statements.
 * Example inputs:
 * - "Raju ne 450 rupaye ka aaloo pyaz liya"
 * - "Amit 1200 gas cylinder"
 * - "Doodh 60 rupaye"
 * - "Dinner 850 paid by Sonu"
 * - "Room rent 8000"
 */
export function parseVoiceExpense(
  transcript: string,
  members: RoomMember[]
): ParsedVoiceExpense {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();

  let detectedAmount = '';
  let detectedPayer: RoomMember | undefined = undefined;
  let detectedCategory: ExpenseCategory = 'Food';
  let detectedTitle = '';

  // 1. Amount Detection (Find numbers e.g. 450, 1200, 50.50, ₹300, 300rs, etc.)
  const amountMatch = clean.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|rupaye|rupees|ka|ki|ke)?/i);
  if (amountMatch && amountMatch[1]) {
    detectedAmount = amountMatch[1];
  }

  // 2. Payer Detection (Match against room members)
  for (const m of members) {
    const memberName = m.name.toLowerCase();
    if (lower.includes(memberName)) {
      detectedPayer = m;
      break;
    }
  }

  // 3. Category Detection
  if (
    lower.includes('gas') ||
    lower.includes('cylinder') ||
    lower.includes('silender') ||
    lower.includes('bharwaya')
  ) {
    detectedCategory = 'Gas';
  } else if (
    lower.includes('milk') ||
    lower.includes('doodh') ||
    lower.includes('chaach') ||
    lower.includes('dahi')
  ) {
    detectedCategory = 'Milk';
  } else if (
    lower.includes('bijli') ||
    lower.includes('electricity') ||
    lower.includes('meter')
  ) {
    detectedCategory = 'Electricity';
  } else if (lower.includes('paani') || lower.includes('water')) {
    detectedCategory = 'Water';
  } else if (lower.includes('rent') || lower.includes('kiraya')) {
    detectedCategory = 'Rent';
  } else if (
    lower.includes('wifi') ||
    lower.includes('internet') ||
    lower.includes('recharge')
  ) {
    detectedCategory = 'Internet';
  } else if (
    lower.includes('sabzi') ||
    lower.includes('aaloo') ||
    lower.includes('pyaz') ||
    lower.includes('tamatar') ||
    lower.includes('ration') ||
    lower.includes('aata') ||
    lower.includes('chawal') ||
    lower.includes('groceries')
  ) {
    detectedCategory = 'Groceries';
  } else if (
    lower.includes('khana') ||
    lower.includes('dinner') ||
    lower.includes('lunch') ||
    lower.includes('breakfast') ||
    lower.includes('hotel') ||
    lower.includes('food')
  ) {
    detectedCategory = 'Food';
  }

  // 4. Clean up Title
  let strippedTitle = clean;

  // Remove the amount from title
  if (amountMatch && amountMatch[0]) {
    strippedTitle = strippedTitle.replace(amountMatch[0], '');
  }

  // Remove common filler words: "ne", "ka", "ki", "ke", "rupaye", "rupees", "paid by", "liya", "khareeda"
  strippedTitle = strippedTitle
    .replace(/\b(?:ne|ka|ki|ke|ko|se|rupaye|rupees|rs|paid by|bought|liya|khareeda|kharcha|diya)\b/gi, ' ')
    .trim();

  // If detected payer name is in title, remove it so title is clean (e.g. "Raju" -> title becomes "Aaloo Pyaz")
  if (detectedPayer) {
    const reg = new RegExp(`\\b${detectedPayer.name}\\b`, 'gi');
    strippedTitle = strippedTitle.replace(reg, '').trim();
  }

  // Clean extra spaces
  strippedTitle = strippedTitle.replace(/\s+/g, ' ').trim();

  if (strippedTitle.length > 2) {
    // Capitalize first letter
    detectedTitle = strippedTitle.charAt(0).toUpperCase() + strippedTitle.slice(1);
  } else {
    // Fallback to Category name
    detectedTitle = `${detectedCategory} Expense`;
  }

  return {
    title: detectedTitle,
    amountRupees: detectedAmount,
    category: detectedCategory,
    payerUid: detectedPayer?.uid,
    payerName: detectedPayer?.name,
  };
}
