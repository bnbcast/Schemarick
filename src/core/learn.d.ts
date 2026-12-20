/* Type definitions for src/core/learn.js (12 concepts, 3 tracks, deterministic seeded quiz generator). */

export interface LearnTrack {
  id: string;
  title: string;
  blurb: string;
  conceptIds: string[];
}

export interface LearnConcept {
  id: string;
  title: string;
  track: string;
  blurb: string;
  body: string[];
  formula: string;
  slugs: string[];
  preset: string;
  explain: string;
  steps: string[];
  checks: Array<Record<string, unknown> | Array<Record<string, unknown>> | null>;
}

export interface QuizQuestion {
  conceptId: string;
  prompt: string;
  choices: string[];
  answer: number;
  explain: string;
}

export interface GeneratedQuiz {
  seed: string | number;
  scope: string;
  questions: QuizQuestion[];
}

export interface SchemarickLearnApi {
  readonly TRACKS: readonly LearnTrack[];
  readonly CONCEPTS: readonly LearnConcept[];
  byId(id: string): LearnConcept | undefined;
  forPreset(presetId: string): LearnConcept[];
  generateQuiz(seed: string | number, opts?: { conceptId?: string; trackId?: string; n?: number }): GeneratedQuiz;
  hashSeed(input: string): number;
}

declare const SchemarickLearn: SchemarickLearnApi;
export default SchemarickLearn;
