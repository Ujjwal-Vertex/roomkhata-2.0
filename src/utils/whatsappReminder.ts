import { formatINR } from '../lib/currency';
import { copyToClipboard } from '../lib/clipboard';

export type ReminderTone = 'friendly' | 'humorous' | 'polite';

interface ReminderParams {
  debtorName: string;
  creditorName: string;
  amountPaise: number;
  creditorUpiId?: string;
  roomName: string;
  tone?: ReminderTone;
}

export function generateWhatsAppReminderMessage({
  debtorName,
  creditorName,
  amountPaise,
  creditorUpiId,
  roomName,
  tone = 'friendly',
}: ReminderParams): string {
  const formattedAmount = formatINR(amountPaise);
  const upiText = creditorUpiId
    ? `\n💳 *UPI ID:* \`${creditorUpiId}\``
    : '';

  if (tone === 'humorous') {
    return (
      `Hey ${debtorName}! 😄 Friendly nudge from our shared room (*${roomName}*).\n` +
      `Looks like you have a balance of *${formattedAmount}* pending for shared expenses. Send it over whenever you get a minute! ☕${upiText}\n\n` +
      `📱 View Shared Ledger: ${window.location.origin}`
    );
  }

  if (tone === 'polite') {
    return (
      `Hi ${debtorName}, \n` +
      `This is a gentle reminder regarding the pending balance of *${formattedAmount}* for our shared room expenses in *${roomName}*. Please settle this when convenient. Thank you! 🙏${upiText}\n\n` +
      `📱 View Shared Ledger: ${window.location.origin}`
    );
  }

  // Default: Friendly
  return (
    `Hey ${debtorName}! 👋\n` +
    `Just a quick check-in from our room (*${roomName}*). You have a pending settlement balance of *${formattedAmount}*. Whenever you're free, please clear it up! 🙏${upiText}\n\n` +
    `📱 View Shared Ledger: ${window.location.origin}`
  );
}

export async function sendWhatsAppReminder(params: ReminderParams): Promise<boolean> {
  const message = generateWhatsAppReminderMessage(params);
  const encodedText = encodeURIComponent(message);
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodedText}`;

  // If mobile and navigator.share is supported, we can try native share or directly open WhatsApp
  try {
    window.open(whatsappUrl, '_blank');
    return true;
  } catch {
    // fallback to copy
    return await copyToClipboard(message);
  }
}
