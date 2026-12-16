/**
 * Saving a page's settings to a file, and loading them back.
 *
 * The spec builder and the two generators are forms, and a form that took an
 * hour to fill in should not live only in a browser tab. Each page writes its
 * answers as one plain document — which page it belongs to, and the values —
 * in whichever of three formats suits where it is going:
 *
 *  - JSON, for tools;
 *  - YAML, for people who keep their settings next to their playbooks;
 *  - TXT, one `field = value` line per answer, for a ticket, an email or a
 *    diff, and for editing in Notepad without breaking anything.
 *
 * All three read back to exactly the same values. Reading goes by the file
 * name first and the content second, so a pasted file loads too.
 *
 * Credentials are never written: the pages strip them before they get here,
 * and `stripSecrets` is here so that stays true for any page that forgets.
 */

import { renderYaml, type YamlValue } from '../ansible/yaml.ts';
import { readYaml } from '../core/yaml-read.ts';
import { isRecord, isSecretPath, parsePath, pathString, setAt, type Json } from '../editor/doc.ts';

export type SettingsFormat = 'json' | 'yaml' | 'txt';

export const SETTINGS_FORMATS: readonly { value: SettingsFormat; label: string; extension: string }[] = [
  { value: 'json', label: 'JSON', extension: '.json' },
  { value: 'yaml', label: 'YAML', extension: '.yaml' },
  { value: 'txt', label: 'Text (field = value)', extension: '.txt' },
];

/** What every settings file carries, whatever the page. */
export interface SettingsEnvelope {
  /** Which page wrote it, e.g. `archtoolkit.vcf-spec-builder`. */
  readonly kind: string;
  readonly version: number;
  readonly savedAt: string;
  readonly [key: string]: Json;
}

// ---------------------------------------------------------------------------
// TXT: one leaf per line
// ---------------------------------------------------------------------------

/** A value as TXT writes it: bare when it would read back as the same string, JSON otherwise. */
function encodeValue(value: Json): string {
  if (typeof value !== 'string') return JSON.stringify(value);
  const bare =
    value !== '' &&
    value === value.trim() &&
    !/[\n\r]/.test(value) &&
    !/^["[{]/.test(value) &&
    !/^(true|false|null)$/.test(value) &&
    !/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(value);
  return bare ? value : JSON.stringify(value);
}

function decodeValue(text: string, line: number): Json {
  const t = text.trim();
  if (/^["[{]/.test(t) || /^(true|false|null)$/.test(t) || /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(t)) {
    try {
      return JSON.parse(t) as Json;
    } catch {
      throw new Error(`Line ${line}: ${t} is not a readable value.`);
    }
  }
  return t;
}

/** Every leaf, as `path = value`. Empty lists and groups are written, so they survive. */
export function toTxt(value: Json, header: readonly string[] = []): string {
  const out = header.map((h) => `# ${h}`.trimEnd());
  const walk = (node: Json, path: (string | number)[]): void => {
    if (Array.isArray(node) && node.length > 0) node.forEach((v, i) => walk(v, [...path, i]));
    else if (isRecord(node) && Object.keys(node).length > 0) for (const [k, v] of Object.entries(node)) walk(v, [...path, k]);
    else out.push(`${pathString(path)} = ${encodeValue(node)}`);
  };
  walk(value, []);
  return `${out.join('\n')}\n`;
}

export function fromTxt(text: string): Json {
  let doc: Json = {};
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    const at = line.indexOf(' = ');
    const eq = at >= 0 ? at : line.indexOf('=');
    if (eq <= 0) throw new Error(`Line ${i + 1}: expected field = value.`);
    const path = parsePath(line.slice(0, eq).trim());
    const rest = line.slice(eq + (at >= 0 ? 3 : 1));
    doc = setAt(doc, path, decodeValue(rest, i + 1));
  });
  return doc;
}

function looksLikeTxt(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  return lines.length > 0 && lines.every((l) => /^\s*[^\s=:][^=]*?\s=\s/.test(l) || /^[\w.[\]"-]+=/.test(l.trim()));
}

// ---------------------------------------------------------------------------
// All three
// ---------------------------------------------------------------------------

export function formatFor(name: string, text: string): SettingsFormat {
  if (/\.json$/i.test(name)) return 'json';
  if (/\.ya?ml$/i.test(name)) return 'yaml';
  if (/\.txt$/i.test(name)) return 'txt';
  const t = text.trimStart();
  if (t.startsWith('{') || t.startsWith('[')) return 'json';
  return looksLikeTxt(text) ? 'txt' : 'yaml';
}

export function writeSettings(value: Json, format: SettingsFormat, header: readonly string[] = []): string {
  if (format === 'json') return `${JSON.stringify(value, null, 2)}\n`;
  if (format === 'yaml') return renderYaml(value as YamlValue, { header: header.join('\n') || undefined });
  return toTxt(value, header);
}

export function readSettings(text: string, name = ''): Json {
  const format = formatFor(name, text);
  if (format === 'json') return JSON.parse(text) as Json;
  if (format === 'txt') return fromTxt(text);
  return (readYaml(text).documents[0] ?? null) as Json;
}

/** Wrap values for `kind`, dated now. */
export function envelope(kind: string, body: Record<string, Json>): SettingsEnvelope {
  return { kind, version: 1, savedAt: new Date().toISOString(), ...body };
}

/**
 * The file's body if it was written for `kind`; otherwise a sentence saying
 * what it is instead, for the page to show.
 */
export function openEnvelope(value: Json, kind: string, describe: Readonly<Record<string, string>> = {}): { ok: Record<string, Json> } | { error: string } {
  if (!isRecord(value)) return { error: 'That file holds no settings.' };
  const found = typeof value.kind === 'string' ? value.kind : undefined;
  if (found === kind) return { ok: value };
  if (found && found.startsWith('archtoolkit.')) {
    return { error: `That file was saved from ${describe[found] ?? found.replace('archtoolkit.', 'the ')} page, not this one.` };
  }
  return { error: 'That file was not saved from this page.' };
}

/** A copy with every secret-named field emptied. */
export function stripSecrets(value: Json, path: (string | number)[] = []): Json {
  if (Array.isArray(value)) return value.map((v, i) => stripSecrets(v, [...path, i]));
  if (isRecord(value)) {
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries(value)) {
      // A closed wizard policy choice is not credential material. Keep this
      // exception at its exact plan path and values; other secret fields strip.
      const wizardSecretModel=path.length===4&&path[0]==='appPlans'&&typeof path[1]==='number'&&path[2]==='design'&&path[3]==='answers'&&k==='secretsModel'&&typeof v==='string'&&['basic','secrets-manager','hsm-backed'].includes(v);
      // Raw private-key variable names and rotation counters contain no key
      // material. Preserve only these exact closed forms, never PEM or values.
      const privateKeyReference=['r.private_key','r.private_key_wo'].includes(k)&&typeof v==='string'&&/^var\.[A-Za-z_][\w-]*$/.test(v);
      const privateKeyVersion=k==='r.private_key_wo_version'&&typeof v==='string'&&/^(?:0|[1-9]\d{0,14})$/.test(v);
      if (isSecretPath([...path, k]) && typeof v === 'string'&&!wizardSecretModel&&!privateKeyReference&&!privateKeyVersion) continue;
      out[k] = stripSecrets(v, [...path, k]);
    }
    return out;
  }
  return value;
}

/** Names the pages use for each other's files, for the "saved from another page" message. */
export const SETTINGS_KINDS: Readonly<Record<string, string>> = {
  'archtoolkit.vcf-spec-builder': 'the VCF spec builder',
  'archtoolkit.terraform-generator': 'the Terraform',
  'archtoolkit.ansible-generator': 'the Ansible',
  'archtoolkit.multicloud-plan': 'the Multi-Cloud Planner',
  'archtoolkit.migration-tracker': 'the migration tracker',
};
