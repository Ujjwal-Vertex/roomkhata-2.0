import { RoomMember, MemberBalanceSummary, Expense, Settlement } from '../types';
import { paiseToRupees, formatINR } from './currency';

export interface SmartSettleTransaction {
  id: string;
  fromUid: string;
  fromName: string;
  fromUpiId?: string;
  toUid: string;
  toName: string;
  toUpiId?: string;
  amountPaise: number;
  reason?: string;
}

export interface SmartSettleResult {
  isAllSettled: boolean;
  totalOutstandingPaise: number;
  transactions: SmartSettleTransaction[];
  rawTransactionsCount: number; // Bilateral pairwise debts count
  optimizedCount: number; // Minimum transactions count
  savedCount: number; // raw - optimized
  efficiencyPercent: number; // % reduction
  explanationHindi: string;
  explanationEnglish: string;
}

interface MemberNet {
  uid: string;
  name: string;
  upiId?: string;
  netPaise: number;
}

/**
 * Finds the maximum number of disjoint subsets that sum to zero,
 * guaranteeing the mathematical minimum number of transactions (N - S_max).
 */
function findOptimalZeroSumSubsets(members: MemberNet[]): MemberNet[][] {
  const n = members.length;
  if (n <= 1) return members.length > 0 ? [members] : [];

  // For small N (up to 12 members in room khata), use bitmask DP
  const totalSubsets = 1 << n;
  const subsetSums = new Int32Array(totalSubsets);

  for (let mask = 1; mask < totalSubsets; mask++) {
    // find lowest set bit
    const lsb = mask & -mask;
    const bitIndex = Math.log2(lsb);
    subsetSums[mask] = subsetSums[mask ^ lsb] + members[bitIndex].netPaise;
  }

  // dp[mask] = max number of disjoint zero-sum subsets within 'mask'
  // parent[mask] = which zero-sum submask was chosen
  const dp = new Int16Array(totalSubsets);
  const parent = new Int32Array(totalSubsets);

  for (let mask = 1; mask < totalSubsets; mask++) {
    // Inherit from removing lowest bit
    const lsb = mask & -mask;
    dp[mask] = dp[mask ^ lsb];
    parent[mask] = 0;

    // Check all submasks of mask that sum to 0
    if (subsetSums[mask] === 0) {
      dp[mask] = Math.max(dp[mask], 1);
      parent[mask] = mask;
    }

    // Try splitting mask into submask + (mask ^ submask)
    let submask = (mask - 1) & mask;
    while (submask > 0) {
      if (subsetSums[submask] === 0) {
        const candidate = dp[mask ^ submask] + 1;
        if (candidate > dp[mask]) {
          dp[mask] = candidate;
          parent[mask] = submask;
        }
      }
      submask = (submask - 1) & mask;
    }
  }

  // Reconstruct subsets
  const allSubsets: MemberNet[][] = [];
  let currentMask = (1 << n) - 1;

  while (currentMask > 0) {
    const chosenSubmask = parent[currentMask];
    if (chosenSubmask && subsetSums[chosenSubmask] === 0) {
      const group: MemberNet[] = [];
      for (let i = 0; i < n; i++) {
        if ((chosenSubmask & (1 << i)) !== 0) {
          group.push(members[i]);
        }
      }
      if (group.length > 0) {
        allSubsets.push(group);
      }
      currentMask ^= chosenSubmask;
    } else {
      // If remaining members cannot be partitioned into zero-sum, put remainder together
      const group: MemberNet[] = [];
      for (let i = 0; i < n; i++) {
        if ((currentMask & (1 << i)) !== 0) {
          group.push(members[i]);
        }
      }
      if (group.length > 0) {
        allSubsets.push(group);
      }
      break;
    }
  }

  return allSubsets;
}

/**
 * Settles a single zero-sum (or balanced) component using greedy largest debtor to largest creditor matching.
 * Produces exactly (M - 1) transactions for a group of M members.
 */
function settleComponent(component: MemberNet[]): SmartSettleTransaction[] {
  const creditors: { uid: string; name: string; upiId?: string; amount: number }[] = [];
  const debtors: { uid: string; name: string; upiId?: string; amount: number }[] = [];

  component.forEach((m) => {
    if (m.netPaise > 0) {
      creditors.push({ uid: m.uid, name: m.name, upiId: m.upiId, amount: m.netPaise });
    } else if (m.netPaise < 0) {
      debtors.push({ uid: m.uid, name: m.name, upiId: m.upiId, amount: Math.abs(m.netPaise) });
    }
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transactions: SmartSettleTransaction[] = [];
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const cred = creditors[cIdx];
    const deb = debtors[dIdx];
    const settleAmt = Math.min(cred.amount, deb.amount);

    if (settleAmt > 0) {
      transactions.push({
        id: `smart_${deb.uid}_${cred.uid}_${settleAmt}`,
        fromUid: deb.uid,
        fromName: deb.name,
        fromUpiId: deb.upiId,
        toUid: cred.uid,
        toName: cred.name,
        toUpiId: cred.upiId,
        amountPaise: settleAmt,
      });

      cred.amount -= settleAmt;
      deb.amount -= settleAmt;
    }

    if (cred.amount <= 0) cIdx++;
    if (deb.amount <= 0) dIdx++;
  }

  return transactions;
}

/**
 * Calculates raw pairwise bilateral debts count (what users would do naively without smart settle)
 */
function calculateRawPairwiseCount(
  members: RoomMember[],
  expenses: Expense[],
  settlements: Settlement[]
): number {
  const pairMap = new Map<string, number>();

  expenses.forEach((exp) => {
    const payer = exp.paidByUid;
    exp.splitDetails.forEach((part) => {
      if (part.uid !== payer && part.sharePaise > 0) {
        const key = `${part.uid}->${payer}`;
        pairMap.set(key, (pairMap.get(key) || 0) + part.sharePaise);
      }
    });
  });

  settlements.forEach((set) => {
    const key = `${set.fromUid}->${set.toUid}`;
    pairMap.set(key, (pairMap.get(key) || 0) - set.amountPaise);
  });

  // Count net non-zero pairs
  let rawCount = 0;
  const processed = new Set<string>();

  members.forEach((m1) => {
    members.forEach((m2) => {
      if (m1.uid === m2.uid) return;
      const key1 = `${m1.uid}->${m2.uid}`;
      const key2 = `${m2.uid}->${m1.uid}`;
      const pairId = [m1.uid, m2.uid].sort().join(':');
      if (processed.has(pairId)) return;
      processed.add(pairId);

      const net = (pairMap.get(key1) || 0) - (pairMap.get(key2) || 0);
      if (Math.abs(net) >= 100) {
        // >= ₹1
        rawCount++;
      }
    });
  });

  return rawCount;
}

/**
 * Main Smart Settle Recommendation Engine
 * Calculates the absolute minimum number of transactions required to settle all room balances.
 */
export function calculateSmartSettle(
  members: RoomMember[],
  memberBalances: MemberBalanceSummary[],
  expenses: Expense[] = [],
  settlements: Settlement[] = []
): SmartSettleResult {
  const memberMap = new Map<string, RoomMember>();
  members.forEach((m) => memberMap.set(m.uid, m));

  // Extract non-zero balance members
  const activeMembers: MemberNet[] = [];
  let totalOutstandingPaise = 0;

  memberBalances.forEach((mb) => {
    // Ignore fractional paise under ₹1
    if (Math.abs(mb.netBalancePaise) >= 100) {
      const roomMember = memberMap.get(mb.uid);
      activeMembers.push({
        uid: mb.uid,
        name: mb.name,
        upiId: roomMember?.upiId,
        netPaise: mb.netBalancePaise,
      });

      if (mb.netBalancePaise > 0) {
        totalOutstandingPaise += mb.netBalancePaise;
      }
    }
  });

  if (activeMembers.length === 0 || totalOutstandingPaise <= 0) {
    return {
      isAllSettled: true,
      totalOutstandingPaise: 0,
      transactions: [],
      rawTransactionsCount: 0,
      optimizedCount: 0,
      savedCount: 0,
      efficiencyPercent: 0,
      explanationHindi: 'कमरे का सारा हिसाब चुकता है! कोई बकाया नहीं है।',
      explanationEnglish: 'All room balances are completely settled! No payments needed.',
    };
  }

  // Find optimal zero-sum subset partition
  const subsets = findOptimalZeroSumSubsets(activeMembers);

  // Settle each subset with minimal transactions
  const transactions: SmartSettleTransaction[] = [];
  subsets.forEach((subset) => {
    const subTransactions = settleComponent(subset);
    transactions.push(...subTransactions);
  });

  const rawCount = Math.max(
    transactions.length,
    calculateRawPairwiseCount(members, expenses, settlements)
  );
  const optimizedCount = transactions.length;
  const savedCount = Math.max(0, rawCount - optimizedCount);
  const efficiencyPercent =
    rawCount > 0 ? Math.round((savedCount / rawCount) * 100) : 0;

  const explanationHindi =
    optimizedCount === 1
      ? `सिर्फ 1 सीधा पेमेंट करके कमरे का पूरा खाता बराबर हो जाएगा!`
      : `आपस में उलझे पेमेंट्स के बजाय, सिर्फ ${optimizedCount} आसान ट्रांसफर में सभी का खाता ₹0 हो जाएगा!`;

  const explanationEnglish =
    optimizedCount === 1
      ? `Clear all room debts with just 1 direct payment!`
      : `Clear all room debts with only ${optimizedCount} minimum transfers!`;

  return {
    isAllSettled: false,
    totalOutstandingPaise,
    transactions,
    rawTransactionsCount: rawCount,
    optimizedCount,
    savedCount,
    efficiencyPercent,
    explanationHindi,
    explanationEnglish,
  };
}
