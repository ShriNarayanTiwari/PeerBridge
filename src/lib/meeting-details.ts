export const MAX_MEETING_DETAILS_LENGTH = 300;

export const ALLOWED_MEETING_DOMAINS_MESSAGE =
  'Meeting links must start with https:// and use Google Meet (meet.google.com), Zoom (zoom.us), or Microsoft Teams (teams.microsoft.com or teams.live.com).';

export type MeetingDetailsValidationResult =
  | { valid: true; normalized: string | null; isLink: boolean }
  | { valid: false; error: string };

function isAllowedMeetingHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'meet.google.com') return true;
  if (host === 'zoom.us' || host.endsWith('.zoom.us')) return true;
  if (host === 'teams.microsoft.com' || host === 'teams.live.com') return true;
  return false;
}

export function validateMeetingDetails(
  raw: string | null | undefined
): MeetingDetailsValidationResult {
  if (raw === null || raw === undefined) {
    return { valid: true, normalized: null, isLink: false };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { valid: true, normalized: null, isLink: false };
  }

  if (trimmed.length > MAX_MEETING_DETAILS_LENGTH) {
    return {
      valid: false,
      error: `Meeting details must be ${MAX_MEETING_DETAILS_LENGTH} characters or fewer.`,
    };
  }

  // Block dangerous URI schemes even if not starting with http
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return {
      valid: false,
      error: ALLOWED_MEETING_DOMAINS_MESSAGE,
    };
  }

  // If the value starts with http (case-insensitive), enforce https:// + strict host allowlist
  if (/^http/i.test(trimmed)) {
    if (!/^https:\/\//i.test(trimmed)) {
      return {
        valid: false,
        error: ALLOWED_MEETING_DOMAINS_MESSAGE,
      };
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return {
        valid: false,
        error: 'Please enter a valid https:// meeting URL or a plain-text campus location.',
      };
    }

    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return {
        valid: false,
        error: ALLOWED_MEETING_DOMAINS_MESSAGE,
      };
    }

    if (!isAllowedMeetingHostname(parsed.hostname)) {
      return {
        valid: false,
        error: ALLOWED_MEETING_DOMAINS_MESSAGE,
      };
    }

    return { valid: true, normalized: trimmed, isLink: true };
  }

  // Otherwise treat as plain-text location (never rendered as HTML)
  return { valid: true, normalized: trimmed, isLink: false };
}

export function isAllowedMeetingLink(value: string | null | undefined): boolean {
  const result = validateMeetingDetails(value);
  return result.valid && result.isLink;
}
