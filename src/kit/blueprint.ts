/**
 * A blueprint is a thing you can build, with the inputs it needs.
 *
 * The generators were previously shaped around the cloud rather than the
 * output: you ticked providers and got the one thing the kit knew how to make.
 * That is backwards. You pick the platform once, then you pick *what you are
 * building* — an EC2 instance with a security group, a versioned S3 bucket, a
 * VM from a vSphere template — and fill in that thing's parameters.
 *
 * So a blueprint owns its own inputs, and the page is generic: it renders
 * whatever the selected blueprint declares and calls `build`. Adding a
 * blueprint is adding one object to one file; no page code changes.
 *
 * Input controls exist so that a choice with a known set of answers is a
 * dropdown rather than a text box someone can misspell. A region, an instance
 * size, an encryption algorithm, a disk mode — all of those have answers the
 * provider will accept and answers it will reject, and offering a free-text box
 * for them just moves the error to plan time.
 */

import type { Finding } from '../core/findings.ts';

export type InputControl =
  /** A closed set: the provider accepts these and rejects everything else. */
  | 'select'
  /**
   * A dropdown you can also type into. For sets that are long, change between
   * releases, or are partly yours — instance types, images, CIDRs. The
   * suggestions help without standing in the way of a value they do not list.
   */
  | 'combo'
  | 'text'
  | 'number'
  | 'toggle'
  | 'textarea'
  /** Tick any of the options; the value is the ticked ones, comma separated. */
  | 'checklist'
  /** The tag standard, built by picking categories, types and values (src/ui/tag-standard-builder.ts). */
  | 'tag-standard';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  /**
   * The heading this option sits under, rendered as an `<optgroup>`.
   *
   * Some of these sets are genuinely long — every EC2 instance type is 1,428
   * entries — and a flat list that long is worse than the text box it replaced.
   * Grouped the way the vendor groups them, it is a list you can find something
   * in. Options without a group render loose, above the first heading.
   */
  readonly group?: string;
}

export interface BlueprintInput {
  readonly id: string;
  readonly label: string;
  readonly control: InputControl;
  /** Resource-specific control intentionally overrides generic name-based suggestions. */
  readonly preserveControl?: boolean;
  /** Short note to the right of the label: units, an example, a warning. */
  readonly hint?: string;
  readonly default?: string | number | boolean;
  /** Required for `select`. The only values the provider will accept. */
  readonly options?: readonly SelectOption[];
  readonly min?: number;
  readonly max?: number;
  /** Numeric browser increment; 'any' permits API-supported fractional values. */
  readonly step?: number | 'any';
  readonly placeholder?: string;
  /**
   * Show this input only when another input has one of these values, so a
   * blueprint can ask a follow-up question without a second blueprint.
   *
   * Give `equals`, or `notEquals` for a follow-up to an input whose "off" value
   * is the only one worth naming — an empty `equals` with no `notEquals` is a
   * condition that can never be true, which the test suite rejects.
   */
  readonly showWhen?: {
    readonly input: string;
    /** Read one own property of a JSON-object input, such as CloudFormation Command.Name. */
    readonly jsonProperty?: string;
    readonly equals?: readonly string[];
    readonly notEquals?: readonly string[];
  };
  /**
   * The collapsible section this input sits in, when it is not one of the
   * blueprint's headline questions. A module blueprint puts the dozen inputs a
   * call usually sets up top and every other input the module takes in here —
   * the whole table the registry page shows, without it being in the way.
   */
  readonly section?: string;
  /** Longer explanation under the control: a module input's own description. */
  readonly help?: string;
  /**
   * A leading empty choice with this label. On an optional input, empty means
   * "leave it to the module's default", which has to be a thing a dropdown can
   * say — otherwise showing the dropdown would silently pick its first entry.
   */
  readonly blankLabel?: string;
  /**
   * Offer the categories or tags of the tag standard being built on the page:
   * 'category' a dropdown of categories, 'categories' a tick list of them,
   * 'tag' a dropdown of Category=value.
   */
  readonly fromTags?: 'category' | 'categories' | 'tag';
  /** Remember what is entered here under this key, for fields that `offer` it. */
  readonly remember?: string;
  /** Offer what the page has remembered under this key, above the field's own options. */
  readonly offer?: string;
}

/** Values as the page collects them, keyed by input id. */
export interface BlueprintValues {
  readonly [id: string]: string | number | boolean | undefined;
}

/**
 * The same values as a ported template reads them.
 *
 * The blueprint templates came over verbatim from the previous toolkit, where
 * they were JavaScript and read their inputs with dot access and no narrowing —
 * `vals.backend_ip.split(',')` and the like. Retyping each of those by hand
 * would mean editing sixty-four working templates to satisfy a compiler, and
 * every edit is a chance to change what one emits. So the adapter boundary is
 * explicit and lives here, rather than being spread through the templates.
 */
export interface TemplateValues {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly [id: string]: any;
}

/** One resource the generated configuration will, will not, or may create. */
export interface PlannedBuild {
  readonly address: string;
  readonly status: 'yes' | 'no' | 'depends';
  /** Which answers decided it, in the form's own names. */
  readonly because: string;
  /** The condition as the module writes it. */
  readonly condition: string;
}

export interface BuildResult {
  /** Filename to contents. Most blueprints emit one file; some emit a few. */
  readonly files: Readonly<Record<string, string>>;
  readonly findings?: readonly Finding[];
  /**
   * What `terraform apply` will create from these files, when that is not
   * simply what they say — a module call names one module and builds a dozen
   * resources, and which dozen depends on the answers.
   */
  readonly builds?: readonly PlannedBuild[];
}

export interface Blueprint {
  readonly id: string;
  readonly label: string;
  /**
   * The heading this sits under in the picker, rendered as an `<optgroup>`.
   *
   * A platform now offers two kinds of thing — resources written out, and calls
   * to a registry module — and they answer different questions. Listing them
   * flat would make "VPC baseline (2 subnets + IGW)" and "VPC
   * (terraform-aws-modules/vpc)" look like rivals rather than two levels of
   * the same decision.
   */
  readonly group?: string;
  /** One sentence describing what gets built, shown above the parameters. */
  readonly description: string;
  readonly inputs: readonly BlueprintInput[];
  /**
   * Resource or module names this blueprint emits, checked against the
   * committed catalog by the test suite. A renamed resource fails the build
   * rather than reaching a plan.
   */
  readonly emits: readonly string[];
  readonly build: (values: BlueprintValues, name: string) => BuildResult;
  /** Optional resource-specific redaction before settings export; must not mutate editing values. */
  readonly sanitizeSettings?: (values: BlueprintValues) => BlueprintValues;
  /** Explicit non-editable page context retained in portable settings; only opted-in native forms use this. */
  readonly settingsContextKeys?: readonly 'aws_region'[];
  /**
   * For a blueprint whose form is not in memory until it is picked — the
   * ~5,000 per-resource cloud blueprints fetch their schema then. Until it
   * resolves, `inputs` is empty and `build` throws; the page awaits it before
   * showing the form or building. In Node it is already loaded (read from
   * disk on first use), so tests and tools need not await anything.
   */
  readonly load?: () => Promise<void>;
}

/**
 * A copy of a blueprint with some of it changed, that keeps a lazy blueprint
 * lazy. `{ ...blueprint }` would read `inputs` once, at copy time — before the
 * schema has loaded — and freeze an empty form; this reads it on each access.
 */
export function derive(
  blueprint: Blueprint,
  change: {
    readonly group?: string;
    readonly mapInputs?: (inputs: readonly BlueprintInput[]) => readonly BlueprintInput[];
    readonly build?: Blueprint['build'];
  },
): Blueprint {
  const descriptors = Object.getOwnPropertyDescriptors(blueprint);
  const out = Object.defineProperties({}, descriptors) as Record<string, unknown>;
  if (change.group !== undefined) Object.defineProperty(out, 'group', { value: change.group, enumerable: true });
  if (change.build) Object.defineProperty(out, 'build', { value: change.build, enumerable: true });
  if (change.mapInputs) {
    const map = change.mapInputs;
    let from: readonly BlueprintInput[] | undefined;
    let mapped: readonly BlueprintInput[] = [];
    Object.defineProperty(out, 'inputs', {
      enumerable: true,
      get: () => {
        const current = blueprint.inputs;
        if (current !== from) {
          from = current;
          mapped = map(current);
        }
        return mapped;
      },
    });
  }
  return out as unknown as Blueprint;
}

export interface BlueprintGroup {
  /** Platform id, matching the shared target vocabulary. */
  readonly target: string;
  readonly label: string;
  readonly blueprints: readonly Blueprint[];
}

// --- value helpers ---------------------------------------------------------
// Blueprints read their values through these so an empty box falls back to the
// declared default rather than emitting an empty string into a configuration.

export function str(values: BlueprintValues, id: string, fallback = ''): string {
  const value = values[id];
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  return text === '' ? fallback : text;
}

export function num(values: BlueprintValues, id: string, fallback: number): number {
  const value = Number(values[id]);
  return Number.isFinite(value) ? value : fallback;
}

export function bool(values: BlueprintValues, id: string, fallback = false): boolean {
  const value = values[id];
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  return value === 'true' || value === 'yes' || value === '1';
}

/** Defaults for every input, for a first render and for tests. */
export function defaultValues(blueprint: Blueprint): BlueprintValues {
  const values: Record<string, string | number | boolean> = {};
  for (const input of blueprint.inputs) {
    if (input.default !== undefined) {
      values[input.id] = input.default;
    } else if (input.blankLabel !== undefined) {
      // Empty is an answer here — "leave it to the module" — and the only
      // right starting point. Taking the first option instead wrote
      // `create_spot_instance = true` into every EC2 call nobody asked for.
      values[input.id] = '';
    } else if (input.control === 'select' && input.options?.[0] !== undefined) {
      values[input.id] = input.options[0].value;
    } else if (input.control === 'toggle') {
      values[input.id] = false;
    } else if (input.control === 'number') {
      // A number with a section is an optional module input: empty means the
      // module's default, where 0 would mean zero.
      values[input.id] = input.section !== undefined ? '' : (input.min ?? 0);
    } else {
      values[input.id] = '';
    }
  }
  return values;
}

/**
 * Whether an input should be shown, given what has been filled in so far.
 *
 * `equals` is the common case — show the VLAN list when the port is a trunk.
 * `notEquals` exists for the inputs whose controlling answer is "none", which a
 * list of the values that are not none cannot express: an OSPF process number
 * where 0 means "do not add this interface to OSPF" has four billion values
 * that are not 0.
 */
export function isVisible(input: BlueprintInput, values: BlueprintValues): boolean {
  if (!input.showWhen) return true;
  let current = String(values[input.showWhen.input] ?? '');
  if (input.showWhen.jsonProperty) {
    try {
      const object:unknown=JSON.parse(current);
      current=object&&typeof object==='object'&&!Array.isArray(object)&&Object.hasOwn(object,input.showWhen.jsonProperty)?String((object as Record<string,unknown>)[input.showWhen.jsonProperty]??''):'';
    } catch { current=''; }
  }
  const { equals, notEquals } = input.showWhen;
  if (notEquals && notEquals.includes(current)) return false;
  if (!equals || equals.length === 0) return notEquals !== undefined;
  return equals.includes(current);
}

export function blueprintsFor(groups: readonly BlueprintGroup[], target: string): readonly Blueprint[] {
  return groups.find((g) => g.target === target)?.blueprints ?? [];
}

export function findBlueprint(
  groups: readonly BlueprintGroup[],
  target: string,
  id: string,
): Blueprint | undefined {
  return blueprintsFor(groups, target).find((b) => b.id === id);
}

/**
 * A safe identifier for a generated name.
 *
 * Terraform labels and Ansible names both reject most punctuation, and a name
 * typed by a person routinely contains a space or a dot.
 */
export function slug(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned === '' ? fallback : cleaned;
}
