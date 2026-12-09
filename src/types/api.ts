export type SkillLevel = 'beginner' | 'intermediate' | 'advanced';
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'completed';
export type AvailabilityPreset = 'anytime' | 'today' | 'next3days' | 'week';

export interface ProfileDTO {
  id: string;
  displayName: string;
  bio: string;
  isDemo: boolean;
  createdAt: string;
}

export interface SkillDTO {
  id: number;
  tutorId: string;
  subject: string;
  level: SkillLevel;
  isDemo: boolean;
  createdAt: string;
}

export interface SlotDTO {
  id: number;
  tutorId: string;
  start: string; // UTC ISO string
  end: string; // UTC ISO string
  isDemo: boolean;
  createdAt: string;
  isBooked?: boolean;
  pendingCount?: number;
  alreadyRequestedByMe?: boolean;
}

export interface FeedbackDTO {
  id: number;
  requestId: number;
  rating: number;
  comment: string;
  learnerName?: string;
  isDemo: boolean;
  createdAt: string;
}

export interface TutorSummaryDTO {
  id: string;
  displayName: string;
  bio: string;
  isDemo: boolean;
  skills: SkillDTO[];
  averageRating: number | null;
  reviewCount: number;
  freeSlotCount: number;
  nextFreeSlot: SlotDTO | null;
}

export interface TutorDetailDTO extends TutorSummaryDTO {
  freeSlots: SlotDTO[];
  reviews: FeedbackDTO[];
}

export interface PrepBriefDTO {
  mode: 'ai' | 'fallback';
  label: string;
  agenda: string[];
  practiceQuestion: string;
}

export interface SessionRequestDTO {
  id: number;
  learnerId: string;
  learnerName: string;
  learnerIsDemo: boolean;
  tutorId: string;
  tutorName: string;
  tutorIsDemo: boolean;
  slotId: number;
  slotStart: string;
  slotEnd: string;
  status: RequestStatus;
  role: 'learner' | 'tutor';
  tutorSubjects: string[];
  topicNote: string | null;
  prepBrief: PrepBriefDTO | null;
  meetingDetails: string | null;
  isDemo: boolean;
  createdAt: string;
  feedback: FeedbackDTO | null;
}

export interface MyProfileResponseDTO {
  profile: ProfileDTO;
  skills: SkillDTO[];
  slots: SlotDTO[];
}

export interface SmartMatchItemDTO {
  tutor: TutorSummaryDTO;
  reason: string;
  matchedSkills: string[];
}

export interface SmartMatchResponseDTO {
  mode: 'ai' | 'fallback';
  model: string | null;
  badge: string | null;
  matches: SmartMatchItemDTO[];
}
