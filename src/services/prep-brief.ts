import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { SMART_MATCH_MODEL } from './smart-match.ts';
import type { PrepBriefDTO } from '../types/api.ts';

export const PREP_BRIEF_MODEL = SMART_MATCH_MODEL;
export const AI_BRIEF_LABEL = 'AI prep brief (Gemini)';
export const FALLBACK_BRIEF_LABEL = 'Basic brief (AI unavailable)';

export interface PrepBriefInput {
  subject: string;
  level: string;
  durationMinutes: number;
  topicNote: string | null;
}

function capitalize(text: string): string {
  const clean = text.trim();
  if (!clean) return 'General';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

export function buildTemplatePrepBrief(input: {
  subject: string;
  level: string;
  durationMinutes: number;
}): PrepBriefDTO {
  const subject = input.subject.trim() || 'the session subject';
  const level = capitalize(input.level || 'beginner');
  const duration = Number.isFinite(input.durationMinutes) && input.durationMinutes >= 15
    ? Math.round(input.durationMinutes)
    : 60;

  const warmupMin = Math.max(5, Math.round(duration * 0.2));
  const practiceMin = Math.max(10, Math.round(duration * 0.55));
  const wrapupMin = Math.max(5, duration - warmupMin - practiceMin);

  return {
    mode: 'fallback',
    label: FALLBACK_BRIEF_LABEL,
    agenda: [
      `Concept check (~${warmupMin} min): Align on key ${level.toLowerCase()}-level ${subject} goals and identify the specific concept to focus on.`,
      `Guided walkthrough (~${practiceMin} min): Work step by step through core ${subject} examples at the ${level.toLowerCase()} level, pausing to check understanding.`,
      `Recap & next steps (~${wrapupMin} min): Summarize the main takeaway and agree on one short follow-up exercise for independent practice.`,
    ],
    practiceQuestion: `In ${subject} (${level} level), pick one foundational problem or example and explain step by step how you would solve it—and where you get stuck, if anywhere.`,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generatePrepBrief(
  input: PrepBriefInput,
  options?: { forceFallback?: boolean }
): Promise<PrepBriefDTO> {
  const cleanSubject = input.subject.trim() || 'General Study';
  const cleanLevel = input.level.trim() || 'beginner';
  const cleanDuration =
    Number.isFinite(input.durationMinutes) && input.durationMinutes >= 15
      ? Math.round(input.durationMinutes)
      : 60;
  const cleanNote = (input.topicNote ?? '').trim();

  // If there is no topic_note or fallback is forced, use the template brief directly.
  if (!cleanNote || options?.forceFallback) {
    return buildTemplatePrepBrief({
      subject: cleanSubject,
      level: cleanLevel,
      durationMinutes: cleanDuration,
    });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return buildTemplatePrepBrief({
      subject: cleanSubject,
      level: cleanLevel,
      durationMinutes: cleanDuration,
    });
  }

  try {
    // Strictly pass ONLY subject, level, slot duration, and topic_note — never learner/tutor facts.
    const response = await ai.models.generateContent({
      model: PREP_BRIEF_MODEL,
      contents: JSON.stringify({
        subject: cleanSubject,
        level: cleanLevel,
        slotDurationMinutes: cleanDuration,
        topicNote: cleanNote,
      }),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You create concise peer-tutoring session prep briefs using ONLY the provided JSON fields: subject, level, slotDurationMinutes, and topicNote. ' +
          'CRITICAL RULES: Never invent facts, names, backgrounds, or assumptions about the learner or tutor. ' +
          'Return a JSON object with: (1) "agenda": an array of exactly 3 short, practical steps paced to fit slotDurationMinutes; ' +
          '(2) "practiceQuestion": exactly 1 focused practice question directly addressing the topicNote at the given level.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            agenda: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            practiceQuestion: {
              type: Type.STRING,
            },
          },
          required: ['agenda', 'practiceQuestion'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    const parsed = JSON.parse(rawText) as {
      agenda?: unknown;
      practiceQuestion?: unknown;
    };

    const agendaItems = Array.isArray(parsed.agenda)
      ? parsed.agenda
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter((item) => item.length > 0)
      : [];
    const practiceQuestion =
      typeof parsed.practiceQuestion === 'string' ? parsed.practiceQuestion.trim() : '';

    if (agendaItems.length < 3 || !practiceQuestion) {
      throw new Error('Gemini prep brief response missing required 3-step agenda or practice question');
    }

    return {
      mode: 'ai',
      label: AI_BRIEF_LABEL,
      agenda: [agendaItems[0], agendaItems[1], agendaItems[2]],
      practiceQuestion,
    };
  } catch (error) {
    console.error('Gemini prep brief unavailable, falling back to template brief:', error);
    return buildTemplatePrepBrief({
      subject: cleanSubject,
      level: cleanLevel,
      durationMinutes: cleanDuration,
    });
  }
}

export function serializePrepBrief(brief: PrepBriefDTO): string {
  return JSON.stringify(brief);
}

export function parsePrepBrief(raw: string | null | undefined): PrepBriefDTO | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PrepBriefDTO>;
    if (
      (parsed.mode === 'ai' || parsed.mode === 'fallback') &&
      Array.isArray(parsed.agenda) &&
      parsed.agenda.length >= 1 &&
      typeof parsed.practiceQuestion === 'string' &&
      parsed.practiceQuestion.trim().length > 0
    ) {
      return {
        mode: parsed.mode,
        label: parsed.mode === 'ai' ? AI_BRIEF_LABEL : FALLBACK_BRIEF_LABEL,
        agenda: parsed.agenda.slice(0, 3).map(String),
        practiceQuestion: parsed.practiceQuestion.trim(),
      };
    }
  } catch {
    // Fallback if plain text was ever stored directly
  }
  return {
    mode: 'fallback',
    label: FALLBACK_BRIEF_LABEL,
    agenda: [raw.trim()],
    practiceQuestion: '',
  };
}
