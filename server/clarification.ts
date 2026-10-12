import type { InputRequest } from '../shared/types.ts';
import { assertText, StoreError } from './store.ts';

export const clarificationSchema = {
  anyOf: [{ type: 'null' }, { type: 'object', properties: {
    prompt: { type: 'string' }, questions: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, question: { type: 'string' }, options: { type: 'array', items: { type: 'string' } },
    }, required: ['id', 'question', 'options'], additionalProperties: false } },
  }, required: ['prompt', 'questions'], additionalProperties: false }],
};

export function parseGenerationResponse(text: string): { candidateText: string; clarification?: Pick<InputRequest, 'prompt' | 'questions'> } {
  assertText(text, 1024 * 1024);
  let value: Record<string, unknown>;
  try { value = JSON.parse(text); } catch { throw invalid('Aday JSON geçersiz.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  const { clarification, ...candidate } = value;
  if (clarification === undefined || clarification === null) return { candidateText: JSON.stringify(candidate) };
  if (Object.keys(candidate).sort().join() !== 'code,explanation,samples,sourceIds' || candidate.code !== '' ||
      !Array.isArray(candidate.samples) || candidate.samples.length || !Array.isArray(candidate.sourceIds) || candidate.sourceIds.length) throw invalid();
  assertText(candidate.explanation, 2048);
  if (typeof clarification !== 'object' || Array.isArray(clarification) || Object.keys(clarification).sort().join() !== 'prompt,questions') throw invalid();
  const data = clarification as { prompt: string; questions: NonNullable<InputRequest['questions']> };
  assertText(data.prompt, 512);
  if (!data.prompt.trim() || !Array.isArray(data.questions) || data.questions.length < 1 || data.questions.length > 3) throw invalid();
  const ids = new Set<string>();
  for (const question of data.questions) {
    if (!question || typeof question !== 'object' || Object.keys(question).sort().join() !== 'id,options,question' ||
        !/^[a-z][a-z0-9_-]{0,63}$/.test(question.id) || ['constructor', 'prototype'].includes(question.id) || ids.has(question.id)) throw invalid();
    ids.add(question.id); assertText(question.question, 512);
    if (!question.question.trim() || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4) throw invalid();
    for (const option of question.options) { assertText(option, 256); if (!option.trim()) throw invalid(); }
    if (new Set(question.options).size !== question.options.length) throw invalid();
  }
  assertText(JSON.stringify(data), 4096);
  return { candidateText: '', clarification: data };
}
function invalid(message = 'Müzik sorusu geçersiz; kısa seçenekler veya tam kod adayı gerekli.') {
  return new StoreError(400, 'VALIDATION_FAILED', message);
}
