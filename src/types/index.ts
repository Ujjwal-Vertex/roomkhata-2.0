export type RoomMemberRole = 'admin' | 'member';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  createdAt: string;
  currentRoomId?: string;
  phone?: string;
  photoURL?: string;
  proSubscription?: UserProGrant;
  proBudgetSettings?: ProBudgetSettings;
}

export interface RoomMember {
  uid: string;
  name: string;
  email: string;
  role: RoomMemberRole;
  joinedAt: string;
  upiId?: string;
  phone?: string;
  photoURL?: string;
}

export interface Room {
  roomId: string;
  name: string;
  ownerUid: string;
  createdAt: string;
  memberCount: number;
  maxMembers?: number; // 4 to 8, default 4
  enableJobRegular?: boolean; // default true
  enableMess?: boolean; // Mess meal attendance option (default true)
  status?: 'active' | 'closed'; // default 'active'
  closedAt?: string;
  closedByUid?: string;
}

export type ExpenseCategory =
  | 'Gas'
  | 'Milk'
  | 'Electricity'
  | 'Water'
  | 'Food'
  | 'Rent'
  | 'Internet'
  | 'Groceries'
  | 'Other';

export interface ExpenseParticipant {
  uid: string;
  name: string;
  sharePaise: number;
}

export interface ExpensePayer {
  uid: string;
  name: string;
  paidPaise: number;
}

export interface Expense {
  id: string;
  title: string;
  amountPaise: number;
  category: ExpenseCategory;
  paidByUid: string;
  paidByName: string;
  payers?: ExpensePayer[]; // Optional multi-payer breakdown; defaults to paidByUid
  date: string; // YYYY-MM-DD
  splitBetween: string[]; // member UIDs
  splitDetails: ExpenseParticipant[];
  notes?: string;
  receiptUrl?: string;
  createdAt: string;
  createdByUid: string;
}

export interface Settlement {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  amountPaise: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
  createdByUid: string;
}

export type AttendanceStatus = 'P' | 'A' | 'L' | 'WO';

export interface AttendanceRecord {
  id: string; // e.g. YYYY-MM-DD_uid
  date: string; // YYYY-MM-DD
  memberUid: string;
  memberName: string;
  status: AttendanceStatus;
  workingHours: number;
  otHours: number;
  baseSalaryPaise: number;
  otSalaryPaise: number;
  totalSalaryPaise: number;
  note?: string;
  updatedAt: string;
  updatedByUid: string;
}

export type MessStatus = 'P' | 'A' | 'FAST'; // P = Khana Khaya (Present), A = Khana Band (Absent), FAST = Vrat / Fasting

export interface MessAttendanceRecord {
  id: string; // e.g. YYYY-MM-DD_uid
  date: string; // YYYY-MM-DD
  memberUid: string;
  memberName: string;
  status: MessStatus;
  reason?: string; // COMPULSORY when status === 'A'
  syncedFromJob?: boolean;
  updatedAt: string;
  updatedByUid: string;
}

export interface SalarySettings {
  standardHours: number; // 8
  standardDailyRatePaise: number; // 80800 (₹808)
  extendedHours: number; // 12
  extendedDailyRatePaise: number; // 105000 (₹1050)
  otHourlyRatePaise: number; // 7900 (₹79)
  thursdayOtHourlyRatePaise?: number; // 7900 (₹79) - customizable Thursday OT hourly rate
  referenceMonthlySalaryPaise: number; // 2423000 (₹24,230)
}

export interface MemberBalanceSummary {
  uid: string;
  name: string;
  role: RoomMemberRole;
  totalPaidPaise: number;
  totalSharePaise: number;
  settlementsSentPaise: number;
  settlementsReceivedPaise: number;
  netBalancePaise: number;
}

export interface DebtRelation {
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  amountPaise: number;
}

export type ConnectionStatus = 'online' | 'offline' | 'syncing';

export type GroceryCategory = 'Ration' | 'Vegetables' | 'Dairy' | 'Cleaning' | 'Spices' | 'Other';

export interface GroceryItem {
  id: string;
  name: string;
  quantity?: string;
  category: GroceryCategory;
  status: 'pending' | 'bought';
  addedByUid: string;
  addedByName: string;
  boughtByUid?: string;
  boughtByName?: string;
  boughtCostPaise?: number;
  convertedToExpenseId?: string;
  createdAt: string;
  updatedAt: string;
}

export type NoticeCategory = 'wifi' | 'landlord' | 'electricity' | 'rule' | 'general';

export interface RoomNotice {
  id: string;
  category: NoticeCategory;
  title: string;
  content: string;
  pinned?: boolean;
  meta?: {
    wifiSSID?: string;
    wifiPassword?: string;
    landlordName?: string;
    landlordPhone?: string;
    landlordUPI?: string;
    consumerNumber?: string;
    subdivision?: string;
    [key: string]: any;
  };
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalDueRepayment {
  id: string;
  amountPaise: number;
  date: string; // YYYY-MM-DD
  note?: string;
  recordedByUid: string;
  createdAt: string;
}

export interface PersonalDue {
  id: string;
  lenderUid: string; // Kisne paisa diya (Lender)
  lenderName: string;
  borrowerUid: string; // Kisne udhar liya (Borrower)
  borrowerName: string;
  amountPaise: number; // Total Udhar amount in paise
  repaidPaise: number; // Kitna chukaya gaya
  remainingPaise: number; // Kitna baki hai
  reason: string; // "Personal Recharge", "Bike Repair", "Emergency Cash" etc.
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD (optional target return date)
  status: 'pending' | 'partially_paid' | 'settled';
  repayments: PersonalDueRepayment[];
  settledAt?: string;
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
}

export type StoryMediaType = 'image' | 'video' | 'text';

export interface StoryReaction {
  uid: string;
  userName: string;
  emoji: string;
  createdAt: string;
}

export interface StoryComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  text: string;
  createdAt: string;
}

export interface StoryViewerInfo {
  uid: string;
  viewedAt: string;
}

export interface RoomStory {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  mediaType: StoryMediaType;
  mediaUrl?: string; // base64 or URL
  thumbnailUrl?: string; // video poster thumbnail
  hasChunks?: boolean; // if true, large video stored in subcollection chunks
  chunkCount?: number; // total number of chunks
  fileMimeType?: string; // e.g. video/mp4, video/webm
  fileSize?: number; // bytes
  textBackground?: string; // CSS gradient
  textContent?: string;
  caption?: string;
  createdAt: string; // ISO string
  expiresAt: string; // ISO string (strictly 24h)
  likes: string[]; // member UIDs who liked
  reactions?: StoryReaction[];
  viewedBy?: string[]; // member UIDs who viewed
  viewerDetails?: StoryViewerInfo[];
  comments?: StoryComment[];
}

export type MessageMediaType = 'text' | 'image' | 'voice' | 'file' | 'poll';

export interface MessageReaction {
  uid: string;
  userName: string;
  emoji: string;
  createdAt: string;
}

export interface MessageReplyTo {
  messageId: string;
  senderUid: string;
  senderName: string;
  mediaType: MessageMediaType;
  previewText: string;
}

export interface PollOption {
  id: string;
  label: string;
  voterUids: string[];
}

export interface AiMessageLink {
  label: string;
  targetTab?: string;
  url?: string;
}

export type AskSkyActionType =
  | 'add_expense'
  | 'add_settlement'
  | 'mark_attendance'
  | 'mark_mess'
  | 'add_grocery'
  | 'send_reminder';

export interface AskSkyProposedAction {
  id: string;
  type: AskSkyActionType;
  label: string;
  title?: string;
  amountRupees?: number;
  category?: string;
  paidByName?: string;
  splitMode?: 'all' | 'custom';
  splitMemberNames?: string[];
  fromName?: string;
  toName?: string;
  memberName?: string;
  date?: string;
  attendanceStatus?: AttendanceStatus;
  workingHours?: number;
  otHours?: number;
  messStatus?: MessStatus;
  reason?: string;
  groceryItems?: Array<{ name: string; quantity?: string; category?: string }>;
  reminderMessage?: string;
  notes?: string;
}

export interface ScannedReceiptResult {
  title: string;
  amountRupees: number;
  category: ExpenseCategory;
  date: string;
  merchant?: string;
  upiRef?: string;
  itemsSummary?: string;
  confidence?: string;
}

export interface RoomMessage {
  id: string;
  threadId?: string; // 'room' (or undefined for legacy room messages) or 'dm_<uidA>_<uidB>'
  senderUid: string;
  senderName: string;
  senderPhotoURL?: string;
  mediaType: MessageMediaType;
  text?: string;
  mentions?: string[]; // member UIDs or 'all'
  mediaUrl?: string;
  thumbnailUrl?: string;
  hasChunks?: boolean;
  chunkCount?: number;
  isHd?: boolean;
  imageWidth?: number;
  imageHeight?: number;
  fileName?: string;
  fileMimeType?: string;
  fileSize?: number;
  durationSec?: number;
  waveform?: number[];
  pollQuestion?: string;
  pollOptions?: PollOption[];
  pollAllowMultiple?: boolean;
  replyTo?: MessageReplyTo;
  reactions?: MessageReaction[];
  seenBy?: string[];
  isPinned?: boolean;
  pinnedByName?: string;
  isEdited?: boolean;
  editedAt?: string;
  isAiResponse?: boolean;
  aiMode?: 'fast' | 'deep';
  aiLatencyMs?: number;
  aiAskedByName?: string;
  aiSenderName?: string;
  aiLinks?: AiMessageLink[];
  aiActions?: AskSkyProposedAction[];
  aiActionStatuses?: Record<string, 'applied' | 'dismissed'>;
  createdAt: string;
}

export interface ChatPresence {
  uid: string;
  name: string;
  photoURL?: string;
  lastActiveAt: string;
  typingThreadId?: string;
  typingAt?: string;
}

export type ProPlanId = 'monthly' | 'quarterly' | 'yearly';

export interface ProPlanConfig {
  id: ProPlanId;
  name: string;
  tagline: string;
  priceINR: number;
  originalPriceINR?: number;
  durationDays: number;
  badge?: string;
  highlights: string[];
}

export interface PromoCodeConfig {
  code: string;
  discountPercent: number; // 1 to 100
  active: boolean;
  description?: string;
}

export interface UserProGrant {
  uid: string;
  userName?: string;
  userEmail?: string;
  planId: ProPlanId;
  planName: string;
  status: 'active' | 'pending' | 'revoked';
  startsAt: string;
  expiresAt: string;
  pricePaidINR: number;
  paymentRef?: string;
  promoCodeUsed?: string;
  grantedBy: string;
  updatedAt: string;
}

export interface ProSystemConfig {
  merchantUpiId: string;
  merchantName: string;
  autoActivateOnSubmit: boolean;
  plans: ProPlanConfig[];
  promoCodes: PromoCodeConfig[];
  grantedUsers: Record<string, UserProGrant>;
  updatedAt: string;
  updatedBy: string;
}

export interface SubscriptionOrder {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  planId: ProPlanId;
  planName: string;
  amountINR: number;
  originalAmountINR: number;
  promoCode?: string;
  upiRef: string;
  status: 'active' | 'pending' | 'rejected';
  startsAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface ProBudgetSettings {
  monthlyBudgetINR: number;
  alertThresholdPercent: number;
  updatedAt: string;
}

export type AiMemoryCategory =
  | 'personal'
  | 'relationship'
  | 'preference'
  | 'room'
  | 'goal'
  | 'other';

export interface AiMemoryItem {
  id: string;
  uid: string;
  category: AiMemoryCategory;
  fact: string;
  importance: 'high' | 'normal';
  source?: string;
  createdAt: string;
  updatedAt: string;
}

export type MusicSourceType = 'saavn' | 'audius' | 'itunes' | 'ambient' | 'url' | 'spotify';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  ambientPresetId?: string;
  spotifyUriOrUrl?: string;
  durationSec: number;
  source: MusicSourceType;
  addedByUid?: string;
  addedByName?: string;
  createdAt?: string;
}

export interface RecurringBill {
  id: string;
  title: string;
  amountPaise: number;
  category: ExpenseCategory;
  frequency: 'monthly' | 'weekly';
  dueDay: number; // 1..31 for monthly, 1..7 for weekly
  nextDueDate: string; // YYYY-MM-DD
  paidByUid: string;
  paidByName: string;
  splitBetween: string[];
  active: boolean;
  lastLoggedAt?: string;
  createdByUid: string;
  createdAt: string;
}

export interface RoomDuty {
  id: string;
  title: string;
  icon: string;
  assigneeOrder: string[];
  currentIndex: number;
  completionsCount: number;
  lastCompletedByName?: string;
  lastCompletedAt?: string;
  createdByUid: string;
  createdAt: string;
}

export type PersonalWalletKind = 'income' | 'expense' | 'saving' | 'emi';

export interface PersonalWalletEntry {
  id: string;
  uid: string;
  kind: PersonalWalletKind;
  title: string;
  amountPaise: number;
  category: string;
  date: string;
  note?: string;
  createdAt: string;
}

export type AppFileFolder = 'reports' | 'salary' | 'bills' | 'docs' | 'chat';

export interface SavedAppFile {
  id: string;
  uid: string;
  name: string;
  folder: AppFileFolder;
  mimeType: string;
  sizeBytes: number;
  source: 'pdf_export' | 'csv_export' | 'excel_export' | 'manual_note' | 'chat_media';
  note?: string;
  externalUrl?: string;
  roomName?: string;
  createdAt: string;
}

export type RoomInfoCategory = 'wifi' | 'landlord' | 'electricity' | 'gas' | 'emergency' | 'other';

export interface RoomInfoCard {
  id: string;
  category: RoomInfoCategory;
  label: string;
  value: string;
  secondaryValue?: string;
  isSecret?: boolean;
  createdByUid: string;
  updatedAt: string;
}

export interface CategoryBudgetLimit {
  id: string; // category key
  category: ExpenseCategory;
  monthlyLimitPaise: number;
  updatedByUid: string;
  updatedAt: string;
}

export interface PersonalSavingsGoal {
  id: string;
  uid: string;
  title: string;
  targetPaise: number;
  savedPaise: number;
  targetDate?: string;
  emoji?: string;
  createdAt: string;
  updatedAt: string;
}

