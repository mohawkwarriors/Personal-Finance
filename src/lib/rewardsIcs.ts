import type { EvaluatedPerk, RewardsPortfolioSummary, RewardsReminderPrefs } from '../types/rewards';
import { getActiveOwnerProfiles, getOwnerDisplayName } from './accountClassification';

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

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function utf8ByteLength(ch: string): number {
  if (utf8Encoder) return utf8Encoder.encode(ch).length;
  const code = ch.codePointAt(0) || 0;
  if (code <= 0x7f) return 1;
  if (code <= 0x7ff) return 2;
  if (code <= 0xffff) return 3;
  return 4;
}

/** RFC-5545 §3.1 folding strictly <= 75 UTF-8 octets per line without splitting multi-byte chars. */
function foldIcsLine(line: string): string {
  const maxBytes = 75;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = utf8ByteLength(ch);
    const limit = parts.length === 0 ? maxBytes : maxBytes - 1; // account for leading space on continuation
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(parts.length === 0 ? current : ` ${current}`);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    parts.push(parts.length === 0 ? current : ` ${current}`);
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
  todayLocal: string,
  prefs?: Pick<RewardsReminderPrefs, 'renewalLeadDays'>
): string {
  const dtStamp = `${toIcsDate(todayLocal)}T120000Z`;
  const ownerProfiles = typeof window !== 'undefined' ? getActiveOwnerProfiles() : undefined;
  const nicknameCounts = new Map<string, number>();
  for (const cs of summary.cardSummaries) {
    const k = cs.card.nickname.trim().toLowerCase();
    nicknameCounts.set(k, (nicknameCounts.get(k) || 0) + 1);
  }
  const hasMultipleOwners =
    new Set(summary.cardSummaries.map((cs) => cs.card.ownerTag)).size > 1;

  const formatCardLabel = (card: EvaluatedPerk['card']) => {
    const isDup = (nicknameCounts.get(card.nickname.trim().toLowerCase()) || 0) > 1;
    const suffix: string[] = [];
    if (card.last4 && (isDup || true)) suffix.push(`••${card.last4}`);
    if (isDup && hasMultipleOwners) {
      suffix.push(getOwnerDisplayName(card.ownerTag, ownerProfiles));
    }
    return suffix.length > 0 ? `${card.nickname} (${suffix.join(', ')})` : card.nickname;
  };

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
    const safeAlarmDays = Number.isFinite(alarmDaysBefore)
      ? Math.max(0, Math.min(120, Math.round(alarmDaysBefore)))
      : 7;
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(title)}`));
    lines.push(safeAlarmDays === 0 ? 'TRIGGER:PT0S' : `TRIGGER:-P${safeAlarmDays}D`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  };

  for (const item of evaluatedPerks) {
    if (!item.card.active || !item.perk.enabled) continue;
    if (item.status === 'used' || item.status === 'expired' || item.isSnoozed) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.window.endDate)) continue;
    if (item.window.daysRemaining < 0) continue;
    // Skip passive non-monetary benefits on $0-fee cards (e.g., Savor "3% Dining Cash Back")
    if (
      !item.perk.isMonetary &&
      item.perk.kind === 'benefit' &&
      item.card.annualFee <= 0 &&
      !item.perk.targetTransactionCount &&
      !item.perk.dueDayOfMonth &&
      !item.perk.title.toLowerCase().includes('5%')
    ) {
      continue;
    }

    const cardLabel = formatCardLabel(item.card);
    const valueLabel = item.perk.kind === 'sub_tracker'
      ? `Spend $${Math.round(item.amountRemaining).toLocaleString()} left`
      : item.perk.targetTransactionCount
        ? `${Math.max(0, Math.round(item.amountRemaining))} tx left`
        : item.perk.isMonetary && item.amountRemaining > 0
          ? `$${item.amountRemaining.toFixed(2).replace(/\.00$/, '')} left`
          : 'Claim before reset';

    const title = `${cardLabel}: ${item.perk.title} expires (${valueLabel})`;
    const desc = [
      `Card: ${cardLabel}`,
      `Period: ${item.window.label} (${item.window.startDate} to ${item.window.endDate})`,
      item.perk.kind === 'sub_tracker'
        ? `Progress: $${item.amountUsed.toFixed(2)} / $${(item.perk.targetSpendAmount || 0).toFixed(2)}`
        : item.perk.targetTransactionCount
          ? `Transactions: ${Math.round(item.amountUsed)} / ${item.perk.targetTransactionCount}`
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

  const renewalAlarmDays = prefs?.renewalLeadDays ?? 30;
  for (const cardSum of summary.cardSummaries) {
    if (!cardSum.card.active || cardSum.card.annualFee <= 0) continue;
    if (!cardSum.nextRenewalDate || cardSum.daysUntilRenewal === null) continue;
    const cardLabel = formatCardLabel(cardSum.card);
    const title = `${cardLabel} Annual Fee Renewal ($${Math.round(cardSum.card.annualFee)})`;
    const desc = [
      `Card: ${cardLabel}`,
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
      renewalAlarmDays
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
