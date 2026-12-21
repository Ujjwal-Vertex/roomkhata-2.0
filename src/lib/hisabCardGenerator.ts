import { DebtRelation, MemberBalanceSummary } from '../types';
import { formatINR } from './currency';

export interface MonthlyHisabCardPayload {
  roomName: string;
  monthLabel: string;
  totalExpensePaise: number;
  totalSettledPaise: number;
  totalPendingPaise: number;
  memberBalances: MemberBalanceSummary[];
  debtRelations: DebtRelation[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

export async function renderMonthlyHisabCardBlob(payload: MonthlyHisabCardPayload): Promise<Blob> {
  const width = 1080;
  const membersList = payload.memberBalances.slice(0, 6);
  const transfersList = payload.debtRelations.slice(0, 5);
  const dynamicHeight =
    610 + membersList.length * 86 + (transfersList.length > 0 ? 110 + transfersList.length * 76 : 110);
  const height = Math.max(1080, dynamicHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create canvas context for Hisab share card.');
  }

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#07140F');
  bg.addColorStop(0.55, '#0B1D16');
  bg.addColorStop(1, '#091119');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ambient emerald glow
  const glow = ctx.createRadialGradient(220, 180, 40, 220, 180, 520);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 680);

  const pad = 64;
  const contentW = width - pad * 2;

  // Brand pill & timestamp
  drawRoundedRect(ctx, pad, 56, 232, 46, 16);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#34D399';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('ROOM KHATA · HISAB', pad + 22, 87);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  const dateTag = payload.monthLabel;
  const dateWidth = ctx.measureText(dateTag).width;
  ctx.fillText(dateTag, width - pad - dateWidth, 88);

  // Room Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, payload.roomName || 'Room Khata', contentW), pad, 174);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('Transparent Shared Expenses & Direct 1-on-1 Settlements', pad, 218);

  // 3 KPI Cards
  const kpiY = 264;
  const kpiGap = 24;
  const kpiW = (contentW - kpiGap * 2) / 3;
  const kpis = [
    { label: 'TOTAL SPENT', value: formatINR(payload.totalExpensePaise), color: '#FFFFFF' },
    { label: 'SETTLED', value: formatINR(payload.totalSettledPaise), color: '#34D399' },
    { label: 'OPEN DUES', value: formatINR(payload.totalPendingPaise), color: '#FBBF24' },
  ];

  kpis.forEach((k, idx) => {
    const x = pad + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, x, kpiY, kpiW, 142, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.label, x + 26, kpiY + 46);

    ctx.fillStyle = k.color;
    ctx.font = '800 38px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(truncateText(ctx, k.value, kpiW - 52), x + 26, kpiY + 104);
  });

  // Member Net Standings Section
  let cursorY = 468;
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('MEMBER NET BALANCES', pad, cursorY);
  cursorY += 24;

  membersList.forEach((m) => {
    drawRoundedRect(ctx, pad, cursorY, contentW, 72, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 27px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, m.name, 420), pad + 24, cursorY + 45);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Paid ${formatINR(m.totalPaidPaise)}`, pad + 440, cursorY + 44);

    const net = m.netBalancePaise;
    const netText =
      net > 50
        ? `+${formatINR(net)} get`
        : net < -50
        ? `-${formatINR(Math.abs(net))} pay`
        : 'Settled';
    ctx.fillStyle = net > 50 ? '#34D399' : net < -50 ? '#FB7185' : '#94A3B8';
    ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    const netW = ctx.measureText(netText).width;
    ctx.fillText(netText, pad + contentW - 24 - netW, cursorY + 45);

    cursorY += 84;
  });

  // Direct Transfers Section
  cursorY += 28;
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    transfersList.length > 0 ? 'DIRECT TRANSFERS TO CLEAR' : 'ALL BALANCES SETTLED',
    pad,
    cursorY
  );
  cursorY += 24;

  if (transfersList.length === 0) {
    drawRoundedRect(ctx, pad, cursorY, contentW, 84, 20);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.stroke();
    ctx.fillStyle = '#6EE7B7';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('Every roommate balance is ₹0 cleared!', pad + 28, cursorY + 52);
  } else {
    transfersList.forEach((d) => {
      drawRoundedRect(ctx, pad, cursorY, contentW, 64, 16);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.stroke();

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      const label = `${d.fromName}  ->  ${d.toName}`;
      ctx.fillText(truncateText(ctx, label, 640), pad + 24, cursorY + 41);

      const amt = formatINR(d.amountPaise);
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 27px ui-monospace, SFMono-Regular, Menlo, monospace';
      const amtW = ctx.measureText(amt).width;
      ctx.fillText(amt, pad + contentW - 24 - amtW, cursorY + 42);

      cursorY += 74;
    });
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  const footerText = `Generated via Room Khata · ${new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}`;
  ctx.fillText(footerText, pad, height - 42);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not export Hisab card image.'));
      },
      'image/png',
      0.95
    );
  });
}

export async function shareOrDownloadHisabCard(
  payload: MonthlyHisabCardPayload
): Promise<'shared' | 'downloaded'> {
  const blob = await renderMonthlyHisabCardBlob(payload);
  const safeRoom = (payload.roomName || 'RoomKhata').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `${safeRoom}_Hisab_${payload.monthLabel.replace(/\s+/g, '_')}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav?.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: `${payload.roomName} · ${payload.monthLabel} Hisab`,
        text: `${payload.roomName} Hisab (${payload.monthLabel}) — Total ${formatINR(
          payload.totalExpensePaise
        )}`,
        files: [file],
      });
      return 'shared';
    } catch (shareErr: unknown) {
      if (shareErr instanceof Error && shareErr.name === 'AbortError') {
        return 'shared';
      }
      // Fall back to direct image download
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
