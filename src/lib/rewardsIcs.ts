import type { EvaluatedPerk, RewardsPortfolioSummary } from '../types/rewards';

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '').slice(0, 8);
}

function nextIcsDate(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return toIcsDate(isoDate);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${mo}${day}`;
}

function foldIcsLine(line: string): string {
  const maxLen = 73;
  if (line.length <= maxLen) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += maxLen) {
    parts.push(i === 0 ? line.slice(i, i + maxLen) : ` ${line.slice(i, i + maxLen)}`);
  }
  return parts.join('\r\n');
}

/**
 * Generates an RFC-5545 compliant .ics calendar with VALARM reminders for
 * active upcoming perk expirations, SUB deadlines, and card annual fee renewals.
 */
export function generatePerksIcsCalendar(
  evaluatedPerks: EvaluatedPerk[],
  summary: RewardsPortfolioSummary,
  todayLocal: string
): string {
  const dtStamp = `${toIcsDate(todayLocal)}T120000Z`;
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Personal Finance Dashboard//Card Rewards Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Credit Card Perks & Renewals',
  ];

  const pushEvent = (uid: string, dateIso: string, title: string, description: string, alarmDaysBefore: number) => {
    const start = toIcsDate(dateIso);
    const end = nextIcsDate(dateIso);
    lines.push('BEGIN:VEVENT');
    lines.push(foldIcsLine(`UID:${uid}@personal-finance.local`));
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${start}`);
    lines.push(`DTEND;VALUE=DATE:${end}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(title)}`));
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(description)}`));
    const safeAlarmDays = Math.max(1, Math.min(90, Math.round(alarmDaysBefore || 7)));
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(title)}`));
    lines.push(`TRIGGER:-P${safeAlarmDays}D`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  };

  for (const item of evaluatedPerks) {
    if (!item.card.active || !item.perk.enabled) continue;
    if (item.status === 'used' || item.status === 'expired') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.window.endDate)) continue;
    if (item.window.daysRemaining < 0) continue;

    const valueLabel = item.perk.kind === 'sub_tracker'
      ? `Spend $${Math.round(item.amountRemaining).toLocaleString()} left`
      : item.perk.isMonetary && item.amountRemaining > 0
        ? `$${item.amountRemaining.toFixed(2).replace(/\.00$/, '')} left`
        : 'Claim before reset';

    const title = `${item.card.nickname}: ${item.perk.title} expires (${valueLabel})`;
    const desc = [
      `Card: ${item.card.nickname}${item.card.last4 ? ` (••••${item.card.last4})` : ''}`,
      `Period: ${item.window.label} (${item.window.startDate} to ${item.window.endDate})`,
      item.perk.kind === 'sub_tracker'
        ? `Progress: $${item.amountUsed.toFixed(2)} / $${(item.perk.targetSpendAmount || 0).toFixed(2)}`
        : item.perk.isMonetary
          ? `Used: $${item.amountUsed.toFixed(2)} / $${item.perk.valueAmount.toFixed(2)}`
          : 'Non-monetary perk',
      item.perk.notes ? `Notes: ${item.perk.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    pushEvent(
      `perk-${item.perk.id}-${item.window.periodKey}`,
      item.window.endDate,
      title,
      desc,
      item.effectiveLeadDays
    );
  }

  for (const cardSum of summary.cardSummaries) {
    if (!cardSum.card.active || cardSum.card.annualFee <= 0) continue;
    if (!cardSum.nextRenewalDate || cardSum.daysUntilRenewal === null) continue;
    const title = `${cardSum.card.nickname} Annual Fee Renewal ($${Math.round(cardSum.card.annualFee)})`;
    const desc = [
      `Annual Fee: $${cardSum.card.annualFee.toFixed(2)}`,
      `Credits Captured YTD: $${cardSum.creditsCapturedYtd.toFixed(2)}`,
      `Effective Fee: $${cardSum.effectiveAnnualFee.toFixed(2)}`,
      cardSum.card.notes ? `Notes: ${cardSum.card.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    pushEvent(
      `renewal-${cardSum.card.id}-${cardSum.nextRenewalDate}`,
      cardSum.nextRenewalDate,
      title,
      desc,
      30
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadPerksIcsFile(icsContent: string, filename = 'credit-card-perks-reminders.ics'): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
