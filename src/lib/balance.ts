import { Expense, ExpensePayer, Settlement, RoomMember, MemberBalanceSummary, DebtRelation } from '../types';

export interface RoomFinancialSummary {
  totalExpensePaise: number;
  totalSettledPaise: number;
  totalPendingPaise: number;
  memberBalances: MemberBalanceSummary[];
  debtRelations: DebtRelation[]; // 100% Direct, Bilateral 1-on-1 debts
  mySummary: {
    totalPaidPaise: number;
    totalSharePaise: number;
    netBalancePaise: number;
    statusText: string;
  };
}

/**
 * Safely extracts split details for any expense, falling back to splitBetween
 * or room members if splitDetails was omitted or empty in Firestore.
 */
export function getSafeSplitDetails(
  exp: Expense,
  members?: RoomMember[]
): Array<{ uid: string; name: string; sharePaise: number }> {
  if (Array.isArray(exp.splitDetails) && exp.splitDetails.length > 0) {
    return exp.splitDetails;
  }
  const uids =
    Array.isArray(exp.splitBetween) && exp.splitBetween.length > 0
      ? exp.splitBetween
      : members && members.length > 0
      ? members.map((m) => m.uid)
      : exp.paidByUid
      ? [exp.paidByUid]
      : [];
  const count = uids.length;
  if (count === 0) return [];
  const base = Math.floor(exp.amountPaise / count);
  const rem = exp.amountPaise % count;
  return uids.map((uid, idx) => {
    const memberName =
      members?.find((m) => m.uid === uid)?.name ||
      (uid === exp.paidByUid ? exp.paidByName : 'Member');
    return {
      uid,
      name: memberName,
      sharePaise: base + (idx < rem ? 1 : 0),
    };
  });
}

/**
 * Safely extracts payers for any expense, supporting both multi-payer expenses
 * and legacy single-payer records seamlessly.
 */
export function getSafePayers(exp: Expense): ExpensePayer[] {
  if (Array.isArray(exp.payers) && exp.payers.length > 0) {
    const valid = exp.payers.filter((p) => p && p.uid && p.paidPaise > 0);
    if (valid.length > 0) return valid;
  }
  if (!exp.paidByUid) return [];
  return [
    {
      uid: exp.paidByUid,
      name: exp.paidByName || 'Member',
      paidPaise: exp.amountPaise,
    },
  ];
}

function getPaidForOtherPaise(
  exp: Expense,
  payerUid: string,
  otherUid: string,
  details: Array<{ uid: string; name: string; sharePaise: number }>
): number {
  const otherPart = details.find((p) => p.uid === otherUid);
  if (!otherPart || otherPart.sharePaise <= 0) return 0;

  const payers = getSafePayers(exp);
  if (payers.length === 1) {
    return payers[0].uid === payerUid ? otherPart.sharePaise : 0;
  }

  const payerEntry = payers.find((p) => p.uid === payerUid);
  if (!payerEntry || payerEntry.paidPaise <= 0) return 0;

  const poolTotal = payers.reduce((sum, p) => sum + p.paidPaise, 0) || exp.amountPaise;
  if (poolTotal <= 0) return 0;
  return Math.round((otherPart.sharePaise * payerEntry.paidPaise) / poolTotal);
}

/**
 * Calculates 100% direct 1-on-1 bilateral debt relations between all roommates.
 * If Person A paid for Person B, Person B owes Person A directly.
 * Supports single-payer and multi-payer shared expenses accurately.
 */
export function calculateDirectPairwiseDebts(
  members: RoomMember[],
  expenses: Expense[],
  settlements: Settlement[]
): DebtRelation[] {
  const memberMap = new Map<string, RoomMember>();
  members.forEach((m) => memberMap.set(m.uid, m));

  const debts: DebtRelation[] = [];

  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const m1 = members[i];
      const m2 = members[j];

      let m1PaidForM2 = 0;
      let m2PaidForM1 = 0;
      let m2SettledToM1 = 0;
      let m1SettledToM2 = 0;

      expenses.forEach((exp) => {
        const details = getSafeSplitDetails(exp, members);
        m1PaidForM2 += getPaidForOtherPaise(exp, m1.uid, m2.uid, details);
        m2PaidForM1 += getPaidForOtherPaise(exp, m2.uid, m1.uid, details);
      });

      settlements.forEach((set) => {
        if (set.fromUid === m2.uid && set.toUid === m1.uid) {
          m2SettledToM1 += set.amountPaise;
        }
        if (set.fromUid === m1.uid && set.toUid === m2.uid) {
          m1SettledToM2 += set.amountPaise;
        }
      });

      // Net amount m2 owes m1:
      // (What m1 spent on m2 - settlements m2 paid to m1) - (What m2 spent on m1 - settlements m1 paid to m2)
      const netM2OwesM1 = (m1PaidForM2 - m2SettledToM1) - (m2PaidForM1 - m1SettledToM2);

      // Only record non-zero dues (>= ₹0.50 / 50 paise)
      if (netM2OwesM1 >= 50) {
        debts.push({
          fromUid: m2.uid,
          fromName: m2.name,
          toUid: m1.uid,
          toName: m1.name,
          amountPaise: Math.round(netM2OwesM1),
        });
      } else if (netM2OwesM1 <= -50) {
        debts.push({
          fromUid: m1.uid,
          fromName: m1.name,
          toUid: m2.uid,
          toName: m2.name,
          amountPaise: Math.round(Math.abs(netM2OwesM1)),
        });
      }
    }
  }

  // Sort descending by highest amount first
  debts.sort((a, b) => b.amountPaise - a.amountPaise);
  return debts;
}

/**
 * Returns itemized list of shared expenses and settlements between two members
 * so users can see exactly WHY a debt exists!
 */
export interface PairwiseItemBreakdown {
  id: string;
  type: 'expense' | 'settlement';
  title: string;
  date: string;
  payerUid: string;
  payerName: string;
  totalPaise: number;
  effectOnNetPaise: number; // positive = other owes me more, negative = other owes me less
}

export function getPairwiseItemizedBreakdown(
  myUid: string,
  otherUid: string,
  expenses: Expense[],
  settlements: Settlement[]
): PairwiseItemBreakdown[] {
  const items: PairwiseItemBreakdown[] = [];

  // 1. Shared Expenses (supports both single and multi-payer expenses)
  expenses.forEach((exp) => {
    const details = getSafeSplitDetails(exp);
    const myCredit = getPaidForOtherPaise(exp, myUid, otherUid, details);
    const otherCredit = getPaidForOtherPaise(exp, otherUid, myUid, details);
    const netEffect = myCredit - otherCredit;
    if (netEffect !== 0) {
      items.push({
        id: exp.id,
        type: 'expense',
        title: exp.title,
        date: exp.date,
        payerUid: netEffect > 0 ? myUid : otherUid,
        payerName: exp.paidByName,
        totalPaise: exp.amountPaise,
        effectOnNetPaise: netEffect,
      });
    }
  });

  // 2. Direct Settlements
  settlements.forEach((set) => {
    // Other paid me
    if (set.fromUid === otherUid && set.toUid === myUid) {
      items.push({
        id: set.id,
        type: 'settlement',
        title: `Payment: ${set.fromName} ➔ ${set.toName}`,
        date: set.date,
        payerUid: set.fromUid,
        payerName: set.fromName,
        totalPaise: set.amountPaise,
        effectOnNetPaise: -set.amountPaise, // reduces what other owes me
      });
    }
    // I paid other
    if (set.fromUid === myUid && set.toUid === otherUid) {
      items.push({
        id: set.id,
        type: 'settlement',
        title: `Payment: ${set.fromName} ➔ ${set.toName}`,
        date: set.date,
        payerUid: set.fromUid,
        payerName: set.fromName,
        totalPaise: set.amountPaise,
        effectOnNetPaise: set.amountPaise, // reduces what I owe other
      });
    }
  });

  // Sort newest first
  items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return items;
}

/**
 * Calculates member balances and direct 1-on-1 debt relations
 * based strictly on expenses and settlement history.
 */
export function calculateRoomBalances(
  members: RoomMember[],
  expenses: Expense[],
  settlements: Settlement[],
  currentUid?: string
): RoomFinancialSummary {
  const memberMap = new Map<string, RoomMember>();
  members.forEach((m) => memberMap.set(m.uid, m));

  // Initialize summary for each member
  const balanceMap = new Map<
    string,
    {
      uid: string;
      name: string;
      role: 'admin' | 'member';
      totalPaidPaise: number;
      totalSharePaise: number;
      settlementsSentPaise: number;
      settlementsReceivedPaise: number;
      netBalancePaise: number;
    }
  >();

  members.forEach((m) => {
    balanceMap.set(m.uid, {
      uid: m.uid,
      name: m.name,
      role: m.role,
      totalPaidPaise: 0,
      totalSharePaise: 0,
      settlementsSentPaise: 0,
      settlementsReceivedPaise: 0,
      netBalancePaise: 0,
    });
  });

  let totalExpensePaise = 0;

  // Process Expenses
  expenses.forEach((exp) => {
    totalExpensePaise += exp.amountPaise;

    // Credit single or multiple payers
    const payers = getSafePayers(exp);
    payers.forEach((p) => {
      const payer = balanceMap.get(p.uid);
      if (payer) {
        payer.totalPaidPaise += p.paidPaise;
      }
    });

    // Debit participants
    const details = getSafeSplitDetails(exp, members);
    details.forEach((part) => {
      const participant = balanceMap.get(part.uid);
      if (participant) {
        participant.totalSharePaise += part.sharePaise;
      }
    });
  });

  let totalSettledPaise = 0;

  // Process Settlements
  settlements.forEach((set) => {
    totalSettledPaise += set.amountPaise;

    const sender = balanceMap.get(set.fromUid);
    if (sender) {
      sender.settlementsSentPaise += set.amountPaise;
    }

    const receiver = balanceMap.get(set.toUid);
    if (receiver) {
      receiver.settlementsReceivedPaise += set.amountPaise;
    }
  });

  // Calculate Net Balance:
  // Net = Amount Paid - Member Share - Settlements Received + Settlements Sent
  const memberBalances: MemberBalanceSummary[] = [];

  balanceMap.forEach((entry) => {
    const net =
      entry.totalPaidPaise -
      entry.totalSharePaise -
      entry.settlementsReceivedPaise +
      entry.settlementsSentPaise;

    entry.netBalancePaise = net;
    memberBalances.push({ ...entry });
  });

  // Calculate total pending amount (sum of positive balances)
  let totalPendingPaise = 0;
  memberBalances.forEach((m) => {
    if (m.netBalancePaise > 0) {
      totalPendingPaise += m.netBalancePaise;
    }
  });

  // Compute 100% Direct Pairwise Debts (No Greedy Triangles!)
  const debtRelations = calculateDirectPairwiseDebts(members, expenses, settlements);

  // Current user's summary
  const myEntry = currentUid ? balanceMap.get(currentUid) : undefined;
  let statusText = 'All settled';
  if (myEntry) {
    if (myEntry.netBalancePaise > 0) {
      statusText = `You should receive ₹${(myEntry.netBalancePaise / 100).toLocaleString('en-IN')}`;
    } else if (myEntry.netBalancePaise < 0) {
      statusText = `You need to pay ₹${(Math.abs(myEntry.netBalancePaise) / 100).toLocaleString('en-IN')}`;
    }
  }

  return {
    totalExpensePaise,
    totalSettledPaise,
    totalPendingPaise,
    memberBalances,
    debtRelations,
    mySummary: {
      totalPaidPaise: myEntry ? myEntry.totalPaidPaise : 0,
      totalSharePaise: myEntry ? myEntry.totalSharePaise : 0,
      netBalancePaise: myEntry ? myEntry.netBalancePaise : 0,
      statusText,
    },
  };
}

export interface PairwiseRelation {
  otherUid: string;
  otherName: string;
  otherUpiId?: string;
  paidForOtherPaise: number;
  otherPaidForMePaise: number;
  settlementsSentPaise: number;
  settlementsReceivedPaise: number;
  netPaise: number; // >0: other owes me, <0: I owe other, 0: settled
  status: 'to_receive' | 'to_pay' | 'settled';
}

export interface MemberConsoleData {
  member: RoomMember;
  balanceSummary: MemberBalanceSummary;
  debtsToPay: DebtRelation[];
  debtsToReceive: DebtRelation[];
  totalToPayPaise: number;
  totalToReceivePaise: number;
  pairwise: PairwiseRelation[];
  statusTextHindi: string;
  statusTextEnglish: string;
}

/**
 * Calculates bilateral 1-on-1 relations and debt breakdown for a single member
 * so each member's personal console shows exactly who they owe, who owes them,
 * and the transparent direct pairwise calculation with every roommate.
 */
export function getMemberConsoleData(
  memberUid: string,
  members: RoomMember[],
  expenses: Expense[],
  settlements: Settlement[],
  allDebtRelations: DebtRelation[]
): MemberConsoleData | null {
  const member = members.find((m) => m.uid === memberUid);
  if (!member) return null;

  // Find balance summary
  const summaryCalc = calculateRoomBalances(members, expenses, settlements, memberUid);
  const balanceSummary = summaryCalc.memberBalances.find((m) => m.uid === memberUid) || {
    uid: member.uid,
    name: member.name,
    role: member.role,
    totalPaidPaise: 0,
    totalSharePaise: 0,
    settlementsSentPaise: 0,
    settlementsReceivedPaise: 0,
    netBalancePaise: 0,
  };

  // Direct bilateral debts for this member
  const debtsToPay = allDebtRelations.filter((d) => d.fromUid === memberUid);
  const debtsToReceive = allDebtRelations.filter((d) => d.toUid === memberUid);

  const totalToPayPaise = debtsToPay.reduce((acc, curr) => acc + curr.amountPaise, 0);
  const totalToReceivePaise = debtsToReceive.reduce((acc, curr) => acc + curr.amountPaise, 0);

  // Pairwise 1-on-1 calculations with every other member
  const pairwise: PairwiseRelation[] = [];

  members.forEach((other) => {
    if (other.uid === memberUid) return;

    let paidForOtherPaise = 0;
    let otherPaidForMePaise = 0;
    let settlementsSentPaise = 0;
    let settlementsReceivedPaise = 0;

    // Check all expenses (single or multi-payer)
    expenses.forEach((exp) => {
      const details = getSafeSplitDetails(exp, members);
      paidForOtherPaise += getPaidForOtherPaise(exp, memberUid, other.uid, details);
      otherPaidForMePaise += getPaidForOtherPaise(exp, other.uid, memberUid, details);
    });

    // Check all settlements
    settlements.forEach((set) => {
      if (set.fromUid === memberUid && set.toUid === other.uid) {
        settlementsSentPaise += set.amountPaise;
      }
      if (set.fromUid === other.uid && set.toUid === memberUid) {
        settlementsReceivedPaise += set.amountPaise;
      }
    });

    // Net pairwise
    const myTotalOut = paidForOtherPaise + settlementsSentPaise;
    const otherTotalOut = otherPaidForMePaise + settlementsReceivedPaise;
    const netPaise = myTotalOut - otherTotalOut;

    let status: 'to_receive' | 'to_pay' | 'settled' = 'settled';
    if (netPaise >= 50) status = 'to_receive';
    else if (netPaise <= -50) status = 'to_pay';

    pairwise.push({
      otherUid: other.uid,
      otherName: other.name,
      otherUpiId: other.upiId,
      paidForOtherPaise,
      otherPaidForMePaise,
      settlementsSentPaise,
      settlementsReceivedPaise,
      netPaise,
      status,
    });
  });

  // Sort pairwise: to_pay first, then to_receive, then settled
  pairwise.sort((a, b) => {
    if (a.status === 'to_pay' && b.status !== 'to_pay') return -1;
    if (b.status === 'to_pay' && a.status !== 'to_pay') return 1;
    if (a.status === 'to_receive' && b.status !== 'to_receive') return -1;
    if (b.status === 'to_receive' && a.status !== 'to_receive') return 1;
    return Math.abs(b.netPaise) - Math.abs(a.netPaise);
  });

  // Status texts in pure clean English
  let statusTextHindi = 'All balances settled';
  let statusTextEnglish = 'All settled';
  const net = balanceSummary.netBalancePaise;

  if (net > 0) {
    const amtStr = (net / 100).toLocaleString('en-IN');
    statusTextHindi = `${member.name} will receive ₹${amtStr} from room`;
    statusTextEnglish = `${member.name} will receive ₹${amtStr}`;
  } else if (net < 0) {
    const amtStr = (Math.abs(net) / 100).toLocaleString('en-IN');
    statusTextHindi = `${member.name} needs to pay ₹${amtStr} to room`;
    statusTextEnglish = `${member.name} needs to pay ₹${amtStr}`;
  }

  return {
    member,
    balanceSummary,
    debtsToPay,
    debtsToReceive,
    totalToPayPaise,
    totalToReceivePaise,
    pairwise,
    statusTextHindi,
    statusTextEnglish,
  };
}
