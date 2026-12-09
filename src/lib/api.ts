import type {
  AdminOverviewDTO,
  AdminRatingsDTO,
  AdminTableName,
  AdminTablePageDTO,
  AvailabilityPreset,
  FeedbackDTO,
  MyProfileResponseDTO,
  ProfileDTO,
  SessionRequestDTO,
  SkillDTO,
  SkillLevel,
  SlotDTO,
  SmartMatchResponseDTO,
  TutorDetailDTO,
  TutorSummaryDTO,
} from '../types/api.ts';

export class ApiClientError extends Error {
  status: number;
  code?: string;
  errorType: string;

  constructor(status: number, message: string, code?: string, errorType?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.errorType = errorType || classifyErrorType(status, code);
  }
}

export function classifyErrorType(status: number, code?: string): string {
  if (code === 'NETWORK_ERROR' || status === 0) return 'Network Error';
  if (code === 'INVALID_RESPONSE') return 'Invalid Server Response';
  if (status === 400) return 'Validation Error (400)';
  if (status === 401) return 'Authentication Required (401)';
  if (status === 403) return 'Permission Denied (403)';
  if (status === 404) return 'Not Found (404)';
  if (status === 409) return 'Conflict (409)';
  if (status === 429) return 'Rate Limit Exceeded (429)';
  if (status === 503) return 'Service Unavailable (503)';
  if (status >= 500) return `Server Error (${status})`;
  return `Request Error (${status})`;
}

// Track real network failure state strictly from actual fetch() outcomes (never navigator.onLine).
type NetworkListener = (offline: boolean, lastError: string | null) => void;
const networkListeners = new Set<NetworkListener>();
let networkOfflineState = false;
let lastNetworkError: string | null = null;

function setNetworkOffline(offline: boolean, errorDetail: string | null = null) {
  if (networkOfflineState === offline && lastNetworkError === errorDetail) return;
  networkOfflineState = offline;
  lastNetworkError = errorDetail;
  for (const listener of networkListeners) {
    listener(networkOfflineState, lastNetworkError);
  }
}

export function subscribeNetworkStatus(listener: NetworkListener): () => void {
  networkListeners.add(listener);
  listener(networkOfflineState, lastNetworkError);
  return () => {
    networkListeners.delete(listener);
  };
}

export async function pingServerHealth(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (res.ok) {
      setNetworkOffline(false, null);
      return true;
    }
    return false;
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unable to reach server';
    setNetworkOffline(true, detail);
    return false;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network request failed';
    setNetworkOffline(true, reason);
    throw new ApiClientError(
      0,
      `Could not reach the PeerBridge server (${reason}). Check your connection and try again.`,
      'NETWORK_ERROR',
      'Network Error'
    );
  }

  // Real HTTP response received -> we are definitely online.
  setNetworkOffline(false, null);

  let body: ({ error?: string; code?: string } & Record<string, unknown>) | null = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const defaultMsg =
      response.status === 401
        ? 'Please sign in with Google to continue.'
        : response.status === 403
          ? 'You do not have permission to perform this action.'
          : response.status >= 500
            ? 'The server encountered an error while loading data. Please retry.'
            : 'Something went wrong while processing your request.';
    throw new ApiClientError(
      response.status,
      body?.error || defaultMsg,
      body?.code,
      classifyErrorType(response.status, body?.code)
    );
  }

  if (body === null) {
    throw new ApiClientError(
      response.status,
      'Received an unexpected non-JSON response from the server.',
      'INVALID_RESPONSE',
      'Invalid Server Response'
    );
  }

  return body as T;
}

export const api = {
  async listTutors(params: {
    subject?: string;
    level?: SkillLevel | '';
    availability?: AvailabilityPreset;
    date?: string;
  }): Promise<TutorSummaryDTO[]> {
    const search = new URLSearchParams();
    if (params.subject?.trim()) search.set('subject', params.subject.trim());
    if (params.level) search.set('level', params.level);
    if (params.availability) search.set('availability', params.availability);
    if (params.date) search.set('date', params.date);
    search.set('tzOffset', String(new Date().getTimezoneOffset()));

    const data = await requestJson<{ tutors: TutorSummaryDTO[] }>(
      `/api/tutors?${search.toString()}`
    );
    return data.tutors;
  },

  async getTutor(tutorId: string, token?: string | null): Promise<TutorDetailDTO> {
    const data = await requestJson<{ tutor: TutorDetailDTO }>(
      `/api/tutors/${encodeURIComponent(tutorId)}`,
      {},
      token
    );
    return data.tutor;
  },

  async smartMatch(query: string): Promise<SmartMatchResponseDTO> {
    return await requestJson<SmartMatchResponseDTO>('/api/smart-match', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
  },

  async getMyProfile(token: string): Promise<MyProfileResponseDTO> {
    return await requestJson<MyProfileResponseDTO>('/api/profile/me', {}, token);
  },

  async updateMyProfile(
    token: string,
    payload: { displayName: string; bio: string }
  ): Promise<ProfileDTO> {
    const data = await requestJson<{ profile: ProfileDTO }>(
      '/api/profile/me',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    );
    return data.profile;
  },

  async addSkill(
    token: string,
    payload: { subject: string; level: SkillLevel }
  ): Promise<SkillDTO> {
    const data = await requestJson<{ skill: SkillDTO }>(
      '/api/skills',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
    return data.skill;
  },

  async deleteSkill(token: string, skillId: number): Promise<void> {
    await requestJson<{ deleted: boolean }>(
      `/api/skills/${skillId}`,
      { method: 'DELETE' },
      token
    );
  },

  async addSlot(
    token: string,
    payload: { start: string; end: string }
  ): Promise<SlotDTO> {
    const data = await requestJson<{ slot: SlotDTO }>(
      '/api/slots',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
    return data.slot;
  },

  async deleteSlot(token: string, slotId: number): Promise<void> {
    await requestJson<{ deleted: boolean }>(
      `/api/slots/${slotId}`,
      { method: 'DELETE' },
      token
    );
  },

  async listMyRequests(token: string): Promise<SessionRequestDTO[]> {
    const data = await requestJson<{ requests: SessionRequestDTO[] }>(
      '/api/requests',
      {},
      token
    );
    return data.requests;
  },

  async createRequest(
    token: string,
    slotId: number,
    topicNote?: string
  ): Promise<SessionRequestDTO> {
    const trimmedNote = topicNote?.trim();
    const payload = trimmedNote ? { slotId, topicNote: trimmedNote } : { slotId };
    const data = await requestJson<{ request: SessionRequestDTO }>(
      '/api/requests',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
    return data.request;
  },

  async acceptRequest(
    token: string,
    requestId: number,
    meetingDetails?: string
  ): Promise<{ request: SessionRequestDTO; autoDeclinedCount: number }> {
    const trimmed = meetingDetails?.trim();
    const body = trimmed ? JSON.stringify({ meetingDetails: trimmed }) : undefined;
    return await requestJson<{ request: SessionRequestDTO; autoDeclinedCount: number }>(
      `/api/requests/${requestId}/accept`,
      { method: 'POST', body },
      token
    );
  },

  async updateMeetingDetails(
    token: string,
    requestId: number,
    meetingDetails: string
  ): Promise<SessionRequestDTO> {
    const data = await requestJson<{ request: SessionRequestDTO }>(
      `/api/requests/${requestId}/meeting-details`,
      {
        method: 'PUT',
        body: JSON.stringify({ meetingDetails: meetingDetails.trim() }),
      },
      token
    );
    return data.request;
  },

  async declineRequest(token: string, requestId: number): Promise<SessionRequestDTO> {
    const data = await requestJson<{ request: SessionRequestDTO }>(
      `/api/requests/${requestId}/decline`,
      { method: 'POST' },
      token
    );
    return data.request;
  },

  async completeRequest(token: string, requestId: number): Promise<SessionRequestDTO> {
    const data = await requestJson<{ request: SessionRequestDTO }>(
      `/api/requests/${requestId}/complete`,
      { method: 'POST' },
      token
    );
    return data.request;
  },

  async submitFeedback(
    token: string,
    requestId: number,
    payload: { rating: number; comment: string }
  ): Promise<FeedbackDTO> {
    const data = await requestJson<{ feedback: FeedbackDTO }>(
      `/api/requests/${requestId}/feedback`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
    return data.feedback;
  },

  async getAdminMe(token: string): Promise<{ isAdmin: boolean }> {
    return await requestJson<{ isAdmin: boolean }>('/api/admin/me', {}, token);
  },

  async getAdminOverview(token: string): Promise<AdminOverviewDTO> {
    return await requestJson<AdminOverviewDTO>('/api/admin/overview', {}, token);
  },

  async getAdminTable(
    token: string,
    params: { table: AdminTableName; search?: string; page?: number; pageSize?: number }
  ): Promise<AdminTablePageDTO> {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.page && params.page > 0) query.set('page', String(params.page));
    if (params.pageSize && params.pageSize > 0) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    const url = `/api/admin/tables/${encodeURIComponent(params.table)}${qs ? `?${qs}` : ''}`;
    return await requestJson<AdminTablePageDTO>(url, {}, token);
  },

  async getAdminRatings(token: string): Promise<AdminRatingsDTO> {
    return await requestJson<AdminRatingsDTO>('/api/admin/ratings', {}, token);
  },
};
