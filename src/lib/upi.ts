import QRCode from 'qrcode';

export interface UPIDetails {
  upiId: string;
  payeeName: string;
  amountRupees: number;
  note?: string;
}

/**
 * Builds standard NPCI UPI payment deep-link URI
 */
export function buildUPIPaymentUrl({
  upiId,
  payeeName,
  amountRupees,
  note = 'RoomKhata Settlement',
}: UPIDetails): string {
  const cleanUpi = upiId.trim();
  const cleanName = payeeName.trim();
  const formattedAmount = Number(amountRupees).toFixed(2);
  const cleanNote = (note || 'RoomKhata Settlement').trim().slice(0, 40);

  // Standard UPI deep-link format supported by PhonePe, Google Pay, Paytm, BHIM, Cred
  const params = new URLSearchParams({
    pa: cleanUpi,
    pn: cleanName,
    am: formattedAmount,
    cu: 'INR',
    tn: cleanNote,
  });

  return `upi://pay?${params.toString()}`;
}

export type UpiVendorApp = 'upi' | 'gpay' | 'phonepe' | 'paytm';

export function buildVendorUPIUrl(vendor: UpiVendorApp, details: UPIDetails): string {
  const cleanUpi = details.upiId.trim();
  const cleanName = details.payeeName.trim();
  const formattedAmount = Number(details.amountRupees).toFixed(2);
  const cleanNote = (details.note || 'RoomKhata Settlement').trim().slice(0, 40);

  const params = new URLSearchParams({
    pa: cleanUpi,
    pn: cleanName,
    am: formattedAmount,
    cu: 'INR',
    tn: cleanNote,
  }).toString();

  if (vendor === 'gpay') return `tez://upi/pay?${params}`;
  if (vendor === 'phonepe') return `phonepe://pay?${params}`;
  if (vendor === 'paytm') return `paytmmp://pay?${params}`;
  return `upi://pay?${params}`;
}


/**
 * Generates a high-quality data URL for QR Code scanning
 */
export async function generateUPIQRCode(upiUrl: string): Promise<string> {
  try {
    return await QRCode.toDataURL(upiUrl, {
      width: 320,
      margin: 1.5,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    });
  } catch (err) {
    console.error('Failed to generate UPI QR code:', err);
    throw err;
  }
}
