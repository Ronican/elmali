import { expect, test } from 'vitest';
import { sourceUrl } from './sources';
test('citations use supplied HTTP URLs and reject executable, opaque or guessed source paths', () => {
  expect(sourceUrl('https://example.org/strudel')).toBe('https://example.org/strudel');
  for (const url of ['javascript:alert(1)', 'data:text/html,code', '/source-id', 'file:///private/source', 'source-id']) expect(sourceUrl(url)).toBeNull();
});
