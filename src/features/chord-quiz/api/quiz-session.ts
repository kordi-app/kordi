import { bffClient, type ApiSchema } from "@/shared/api";
import type {
  QuizAnswerSubmission,
  QuizDifficulty,
  QuizGrade,
  QuizResult,
  QuizSession,
} from "@/entities/chord-quiz";

/** Open a game: the server draws the questions and remembers them (and when it handed them out). */
export function startQuizSession(difficulty: QuizDifficulty, guest = false): Promise<QuizSession> {
  return bffClient.post(guest ? "guest-play/quiz/start" : "quiz/sessions", { json: { difficulty } }).json<QuizSession>();
}

export interface SubmitQuizResultInput {
  sessionId: string;
  answers: QuizAnswerSubmission[];
  guest?: boolean;
}

/**
 * Hand in what was played; the server judges every answer, scores the game and records it.
 * Safe to retry with the same answers: a game already judged returns the same result.
 */
export function submitQuizResult({ sessionId, answers, guest }: SubmitQuizResultInput): Promise<QuizResult | QuizGrade> {
  if (guest) return bffClient.post("guest-play/quiz/finish", {
    json: { id: sessionId, answers } satisfies ApiSchema<"QuizFinish">,
  }).json<QuizGrade>();
  return bffClient
    .post(`quiz/sessions/${encodeURIComponent(sessionId)}/result`, { json: { answers } })
    .json<QuizResult>();
}

export function claimGuestQuiz(id: string): Promise<QuizResult> {
  return bffClient.post("guest-play/quiz/claim", { json: { id } satisfies ApiSchema<"ClaimRequest"> }).json<QuizResult>();
}
