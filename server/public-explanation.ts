// Parse the top-level JSON prefix; never search text inside code or nested values.
export function extractExplanation(text: string): string {
  let pos = 0; let publicText = ''; const seen = new Set<string>();
  const space = () => { while (/\s/.test(text[pos] ?? '') && pos < text.length) pos++; };
  function string(partial = false): { value: string; complete: boolean } {
    if (pos >= text.length) throw new Error('incomplete');
    if (text[pos++] !== '"') throw new Error('string required');
    let value = '';
    while (pos < text.length) {
      let char = text[pos++];
      if (char === '"') return { value, complete: true };
      if (char.charCodeAt(0) < 32) throw new Error('control character');
      if (char === '\\') {
        if (pos === text.length) break;
        char = text[pos++];
        if (char === 'u') {
          const hex = text.slice(pos, pos + 4);
          if (!/^[a-f\d]*$/i.test(hex)) throw new Error('invalid Unicode escape');
          if (hex.length < 4) break;
          value += String.fromCharCode(parseInt(hex, 16)); pos += 4;
        } else {
          const escaped: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
          if (!(char in escaped)) throw new Error('invalid escape');
          value += escaped[char];
        }
      } else value += char;
    }
    if (!partial) throw new Error('incomplete');
    // A chunk can split a surrogate pair; withhold the high surrogate until complete.
    return { value: value.replace(/[\uD800-\uDBFF]$/, ''), complete: false };
  }
  try {
    space(); if (text[pos++] !== '{') return '';
    while (pos < text.length) {
      space(); if (text[pos] === '}') { pos++; space(); if (pos !== text.length) return ''; return publicText; }
      const key = string();
      if (!['code','explanation','sourceIds','samples'].includes(key.value) || seen.has(key.value)) return '';
      seen.add(key.value); space(); if (pos >= text.length) return publicText; if (text[pos++] !== ':') return ''; space(); if (pos >= text.length) return publicText;
      if (key.value === 'explanation') {
        const result = string(true); publicText = result.value;
        if (!result.complete) return publicText;
      } else {
        const start = pos;
        if (text[pos] === '"') string();
        else if (text[pos] === '[') {
          let depth = 0;
          do {
            const char = text[pos];
            if (char === '"') { string(); continue; }
            if (char === '[' || char === '{') depth++;
            if (char === ']' || char === '}') depth--;
            pos++;
          } while (depth > 0 && pos < text.length);
          if (depth) return publicText;
        } else return '';
        JSON.parse(text.slice(start, pos));
      }
      space(); if (pos === text.length) return publicText;
      if (text[pos] === '}') continue;
      if (text[pos++] !== ',') return '';
      space(); if (text[pos] === '}') return '';
    }
    return publicText;
  } catch (error) { return error instanceof Error && error.message === 'incomplete' ? publicText : ''; }
}
