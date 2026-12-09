import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { findTutors } from '../db/repository.ts';
import type { SmartMatchItemDTO, SmartMatchResponseDTO, TutorSummaryDTO } from '../types/api.ts';

export const SMART_MATCH_MODEL = 'gemini-4-hydrogen';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'can', 'for', 'from',
  'help', 'how', 'i', 'im', 'in', 'is', 'it', 'learn', 'learning', 'looking',
  'me', 'my', 'need', 'of', 'on', 'or', 'please', 'some', 'someone', 'struggling',
  'study', 'teach', 'that', 'the', 'to', 'tutor', 'understand', 'want', 'with', 'would',
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function detectDesiredLevel(query: string): 'beginner' | 'intermediate' | 'advanced' | null {
  const q = query.toLowerCase();
  if (/\b(beginner|basics|basic|intro|introduction|new to|starting|scratch|fundamentals)\b/.test(q)) {
    return 'beginner';
  }
  if (/\b(advanced|expert|deep|graduate|multivariable|electromagnetism)\b/.test(q)) {
    return 'advanced';
  }
  if (/\b(intermediate|mid-level|second year|practice)\b/.test(q)) {
    return 'intermediate';
  }
  return null;
}

export function keywordFallbackMatch(
  query: string,
  candidates: TutorSummaryDTO[]
): SmartMatchItemDTO[] {
  const keywords = extractKeywords(query);
  const desiredLevel = detectDesiredLevel(query);

  const scored = candidates.map((tutor) => {
    let score = 0;
    const matchedSkills = new Set<string>();
    const bioLower = tutor.bio.toLowerCase();

    for (const skill of tutor.skills) {
      const subjLower = skill.subject.toLowerCase();
      let skillHit = false;
      for (const kw of keywords) {
        if (subjLower.includes(kw)) {
          score += subjLower === kw ? 12 : 8;
          skillHit = true;
        }
      }
      if (desiredLevel && skill.level === desiredLevel) {
        score += skillHit ? 6 : 2;
      }
      if (skillHit) {
        matchedSkills.add(`${skill.subject} (${skill.level})`);
      }
    }

    for (const kw of keywords) {
      if (bioLower.includes(kw)) {
        score += 4;
      }
    }

    if (tutor.nextFreeSlot) {
      score += 2;
    }
    if (tutor.averageRating) {
      score += tutor.averageRating * 0.4;
    }

    return {
      tutor,
      score,
      matchedSkills: Array.from(matchedSkills),
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const relevant = scored.filter((item) => item.score >= 4);
  const selected = (relevant.length > 0 ? relevant : scored).slice(0, 5);

  return selected.map(({ tutor, matchedSkills }) => {
    const skillLabel =
      matchedSkills.length > 0
        ? matchedSkills.join(', ')
        : tutor.skills.map((s) => `${s.subject} (${s.level})`).join(', ');

    const availabilityNote = tutor.nextFreeSlot
      ? `Has ${tutor.freeSlotCount} upcoming open ${tutor.freeSlotCount === 1 ? 'slot' : 'slots'}.`
      : 'No open slots currently posted.';

    return {
      tutor,
      matchedSkills:
        matchedSkills.length > 0
          ? matchedSkills
          : tutor.skills.slice(0, 2).map((s) => `${s.subject} (${s.level})`),
      reason: `Matched by keywords on ${skillLabel}. ${availabilityNote}`,
    };
  });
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

export async function runSmartMatch(
  query: string,
  options?: { forceFallback?: boolean }
): Promise<SmartMatchResponseDTO> {
  // 1. Always query the real database first for candidate tutors.
  const allTutors = await findTutors({ availability: 'anytime' });
  if (allTutors.length === 0) {
    return {
      mode: 'fallback',
      model: null,
      badge: null,
      matches: [],
    };
  }

  // Prefer tutors who have open future slots, falling back to all tutors if none have open slots.
  const withSlots = allTutors.filter((t) => t.freeSlotCount > 0);
  const fullPool = withSlots.length > 0 ? withSlots : allTutors;

  const ai = options?.forceFallback ? null : getGeminiClient();

  if (!ai) {
    return {
      mode: 'fallback',
      model: null,
      badge: 'Basic match (AI unavailable)',
      matches: keywordFallbackMatch(query, fullPool),
    };
  }

  // Pre-rank full pool by keyword relevance so Gemini sees the most relevant tutors even with 50+ in DB
  const preRanked = keywordFallbackMatch(query, fullPool).map((m) => m.tutor);
  const preRankedIds = new Set(preRanked.map((t) => t.id));
  const candidates = [
    ...preRanked,
    ...fullPool.filter((t) => !preRankedIds.has(t.id)),
  ].slice(0, 25);
  const candidateMap = new Map(candidates.map((c) => [c.id, c]));

  try {
    const sanitizedCandidates = candidates.map((c) => ({
      tutorId: c.id,
      displayName: c.displayName,
      bio: c.bio,
      skills: c.skills.map((s) => ({ subject: s.subject, level: s.level })),
      averageRating: c.averageRating,
      reviewCount: c.reviewCount,
      freeSlotCount: c.freeSlotCount,
      nextFreeSlotUtc: c.nextFreeSlot ? c.nextFreeSlot.start : null,
      isDemo: c.isDemo,
    }));

    const response = await ai.models.generateContent({
      model: SMART_MATCH_MODEL,
      contents: JSON.stringify({
        learnerNeed: query,
        candidateTutors: sanitizedCandidates,
      }),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are a tutor matching assistant for PeerBridge. Rank the best candidate tutors (up to 5) for the learnerNeed using ONLY the provided candidateTutors JSON records. ' +
          'CRITICAL RULES: Never invent tutor IDs, names, skills, ratings, or time slots. Every tutorId you return MUST exactly match a tutorId in candidateTutors. ' +
          'Write a concise 1-2 sentence reason for each match grounded strictly in that tutor\'s listed skills, bio, rating, and availability. Order from best fit to least fit.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  tutorId: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  matchedSkills: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['tutorId', 'reason', 'matchedSkills'],
              },
            },
          },
          required: ['matches'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    const parsed = JSON.parse(rawText) as {
      matches?: Array<{ tutorId?: string; reason?: string; matchedSkills?: string[] }>;
    };

    if (!Array.isArray(parsed.matches)) {
      throw new Error('Unexpected Gemini response structure');
    }

    const seen = new Set<string>();
    const verifiedMatches: SmartMatchItemDTO[] = [];

    for (const item of parsed.matches) {
      if (!item.tutorId || seen.has(item.tutorId)) continue;
      const realTutor = candidateMap.get(item.tutorId);
      if (!realTutor) continue; // Strictly reject any hallucinated tutor ID
      seen.add(item.tutorId);

      verifiedMatches.push({
        tutor: realTutor,
        reason:
          typeof item.reason === 'string' && item.reason.trim().length > 0
            ? item.reason.trim()
            : `Offers ${realTutor.skills.map((s) => `${s.subject} (${s.level})`).join(', ')}.`,
        matchedSkills:
          Array.isArray(item.matchedSkills) && item.matchedSkills.length > 0
            ? item.matchedSkills.slice(0, 4).map(String)
            : realTutor.skills.slice(0, 2).map((s) => `${s.subject} (${s.level})`),
      });
    }

    if (verifiedMatches.length === 0) {
      // If Gemini returned no valid IDs from our DB set, safely use deterministic keyword fallback.
      return {
        mode: 'fallback',
        model: null,
        badge: 'Basic match (AI unavailable)',
        matches: keywordFallbackMatch(query, candidates),
      };
    }

    return {
      mode: 'ai',
      model: SMART_MATCH_MODEL,
      badge: null,
      matches: verifiedMatches.slice(0, 5),
    };
  } catch (error) {
    console.error('Gemini Smart Match unavailable, falling back to keyword ranking:', error);
    return {
      mode: 'fallback',
      model: null,
      badge: 'Basic match (AI unavailable)',
      matches: keywordFallbackMatch(query, candidates),
    };
  }
}
