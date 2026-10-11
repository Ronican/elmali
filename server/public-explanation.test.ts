import { expect, it } from 'vitest';
import { extractExplanation } from './public-explanation.ts';

it.each([
  '{"code":"secret code","explanation":"Merhaba',
  '{"sourceIds":["x"],"samples":[],"explanation":"Merhaba',
  '{"explanation":"Merhaba',
])('extracts incremental public string in any field order', text => expect(extractExplanation(text)).toBe('Merhaba'));
it('decodes escaped quotes/newlines/unicode across every chunk split', () => {
  const full = JSON.stringify({ code: 'hidden', explanation: 'A "quote"\nş 😀', sourceIds: [], samples: [] });
  let previous = '';
  for (let end = 1; end <= full.length; end++) {
    const current = extractExplanation(full.slice(0, end));
    expect(current.startsWith(previous)).toBe(true);
    expect(current).not.toContain('hidden'); previous = current;
  }
  expect(previous).toBe('A "quote"\nş 😀');
});
it.each(['not JSON explanation', '{"code":"explanation\\":\\"leak"}', '{"x":{"explanation":"leak"}}', '{"explanation":42}', '{"code":bad,"explanation":"leak"}', '{"explanation":"bad\\x'])(
  'never extracts code/nested/nonstring/invalid prefix', text => expect(extractExplanation(text)).toBe(''));
