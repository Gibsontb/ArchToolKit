/** Pure documentation suggestion parser. No provider discovery, downloads or file writes. */
export function allowedValues(text) {
  const values = new Set();
  const intro = /\b(?:one of|valid values(?: are| is| include)?|valid options(?: are| is)?|possible values(?: are| is)?|allowed values(?: are| is)?|supported values(?: are| is)?|accepted values(?: are| is)?|must be either|can be either|either)\b[:\s]*/gi;
  for (const m of text.matchAll(intro)) {
    const tail = text.slice(m.index + m[0].length);
    let sentence = tail.split(/\.\s+(?=[A-Z])|\.$|\n/)[0] ?? '';
    // These phrases describe alternative arguments, not values of this argument.
    if (/one of|either/i.test(m[0]) && /\b(?:must|can|should) be (?:set|specified|provided)\b|\b(?:is|are) required\b|\bbut not both\b/i.test(sentence)) continue;
    // "Valid values for `header_behavior` are ..." names the field before its values.
    sentence = sentence.replace(/^for\s+(?:`[^`]+`|'[^']+'|"[^"]+")\s+(?:are|is)\s*/i, '');
    const quoted = [...sentence.matchAll(/`([^`\s]{1,80})`|'([^'\s]{1,80})'|"([^"\s]{1,80})"/g)].map(t => t[1] ?? t[2] ?? t[3]);
    if (quoted.length > 0) { for (const value of quoted) values.add(value); continue; }
    const items = sentence.replace(/\.$/, '').split(/\s*,\s*(?:or\s+|and\s+)?|\s+or\s+|\s+and\s+/).map(t => t.trim()).filter(Boolean);
    if (items.length >= 2 && items.every(t => /^[A-Za-z0-9_.:/-]{1,60}$/.test(t))) for (const value of items) values.add(value);
  }
  const avi = /Enum options\s*-\s*([^.]*(?:\.\.\.)?)/i.exec(text);
  if (avi) for (const token of avi[1].split(/,\s*/)) { const value = token.trim().replace(/\.+$/, ''); if (/^[A-Z0-9_]{2,}$/.test(value)) values.add(value); }
  for (const value of [...values]) if (/^(true|false)$/i.test(value)) values.delete(value);
  return [...values];
}
