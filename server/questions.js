import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_FIELDS = [
  'id',
  'subject',
  'topic',
  'grade_tier',
  'standard_ref',
  'type',
  'question',
  'choices',
  'answer',
  'accepted_answers',
  'explanation',
];

export const TIER_POINTS = {
  6: 100,
  7: 200,
  8: 300,
};

/**
 * Loads and validates questions from a JSON file.
 * @param {string} filePath
 * @returns {Array<object>}
 */
export function loadQuestions(filePath) {
  const resolved = path.resolve(filePath);
  const raw = fs.readFileSync(resolved, 'utf8');
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) {
    throw new Error(`Questions file must contain a JSON array: ${resolved}`);
  }

  return data.map((q, idx) => {
    for (const field of REQUIRED_FIELDS) {
      if (!(field in q)) {
        throw new Error(`Question at index ${idx} (${q.id || 'unknown'}) missing field: ${field}`);
      }
    }
    return {
      ...q,
      grade_tier: Number(q.grade_tier),
      choices: Array.isArray(q.choices) ? q.choices : [],
      accepted_answers: Array.isArray(q.accepted_answers) ? q.accepted_answers : [],
    };
  });
}

/**
 * Normalizes user or canonical answer strings for resilient comparison.
 * @param {string} value
 * @returns {string}
 */
export function normalizeAnswer(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[,!?;:'"()]+/g, '')
    .replace(/\.+$/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Evaluates whether a submitted answer matches the question's canonical or accepted answers.
 * @param {object} question
 * @param {string} submitted
 * @returns {boolean}
 */
export function isAnswerCorrect(question, submitted) {
  const norm = normalizeAnswer(submitted);
  if (!norm) return false;
  if (normalizeAnswer(question.answer) === norm) return true;
  return (question.accepted_answers || []).some((a) => normalizeAnswer(a) === norm);
}

/**
 * Extracts unique subject categories from loaded questions.
 * @param {Array<object>} questions
 * @returns {string[]}
 */
export function getCategories(questions) {
  const set = new Set();
  for (const q of questions) {
    if (q.subject) set.add(q.subject);
  }
  return Array.from(set);
}

/**
 * Builds a Jeopardy-style board grouped by subject and grade tier (6/7/8 -> 100/200/300).
 * @param {Array<object>} questions
 * @returns {{ categories: string[], tiles: Record<string, object> }}
 */
export function buildJeopardyBoard(questions) {
  const pool = questions.filter((q) => q.type !== 'eighth_grader');
  const categories = getCategories(pool);
  const tiles = {};

  for (const subject of categories) {
    for (const tier of [6, 7, 8]) {
      const match = pool.find((q) => q.subject === subject && q.grade_tier === tier);
      if (match) {
        tiles[match.id] = {
          id: match.id,
          subject,
          topic: match.topic,
          grade_tier: tier,
          points: TIER_POINTS[tier] || 100,
          used: false,
          questionId: match.id,
        };
      }
    }
  }

  return { categories, tiles };
}
