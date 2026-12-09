function formatIcsUtcDate(isoString: string): string {
  const d = new Date(isoString);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim();
}

export interface CalendarSessionInput {
  requestId: number;
  slotStart: string;
  slotEnd: string;
  subjects: string[];
  partnerName: string;
  role: 'learner' | 'tutor';
  meetingDetails?: string | null;
}

export function buildSessionIcsContent(input: CalendarSessionInput): string {
  const subjectLabel =
    input.subjects.length > 0 ? input.subjects.slice(0, 2).join(' / ') : 'Peer Tutoring';
  const summary = escapeIcsText(`PeerBridge: ${subjectLabel}`);
  const partnerLine =
    input.role === 'tutor'
      ? `Learner: ${input.partnerName}`
      : `Tutor: ${input.partnerName}`;

  const cleanMeeting = (input.meetingDetails ?? '').trim();
  const descriptionParts = [`PeerBridge peer-to-peer session (${subjectLabel})`, partnerLine];
  if (cleanMeeting.length > 0) {
    descriptionParts.push(`Meeting details: ${cleanMeeting}`);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PeerBridge//Peer-to-Peer Learning//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:peerbridge-session-${input.requestId}@peerbridge.local`,
    `DTSTAMP:${formatIcsUtcDate(new Date().toISOString())}`,
    `DTSTART:${formatIcsUtcDate(input.slotStart)}`,
    `DTEND:${formatIcsUtcDate(input.slotEnd)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join(' | '))}`,
  ];

  // Only include LOCATION when meetingDetails is non-empty
  if (cleanMeeting.length > 0) {
    lines.push(`LOCATION:${escapeIcsText(cleanMeeting)}`);
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadSessionIcs(input: CalendarSessionInput): void {
  const icsContent = buildSessionIcsContent(input);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `peerbridge-session-${input.requestId}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
