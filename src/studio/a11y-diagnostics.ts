/* Plain-language explanations for ERC/DRC/thermal/SI diagnostics (0780).
 * Each finding gets a stable rule id, why it matters, and how to fix it. */

import type { StatusTone } from './a11y-palette.ts';

export interface FindingLike {
  kind?: string;
  code?: string;
  message: string;
  severity?: string;
}

export interface FindingExplanation {
  ruleId: string;
  title: string;
  explanation: string;
  remediation: string;
}

interface Rule {
  id: string;
  tone: StatusTone;
  pattern: RegExp;
  title: string;
  explanation: string;
  remediation: string;
}

const RULES: ReadonlyArray<Rule> = [
  {
    id: 'floating-pin',
    tone: 'warning',
    pattern: /float|unconnected|not connected|no connection|dangling/i,
    title: 'Floating pin or net',
    explanation: 'A pin or net has nothing driving it, so its voltage is undefined and simulation results can be misleading.',
    remediation: 'Connect the pin to a net, add a pull-up/pull-down resistor, or explicitly mark it as intentionally unused.'
  },
  {
    id: 'driver-conflict',
    tone: 'error',
    pattern: /no driver|undriven|multiple drivers|output.*conflict|short.*output/i,
    title: 'Driver conflict',
    explanation: 'A net is driven by zero or by several outputs at once. Multiple drivers can short two outputs together.',
    remediation: 'Give the net exactly one driver, or separate the conflicting outputs onto different nets.'
  },
  {
    id: 'short',
    tone: 'error',
    pattern: /short|shorted|overlap.*net|different net/i,
    title: 'Electrical short',
    explanation: 'Two different nets touch, so current can flow where the design did not intend.',
    remediation: 'Move the overlapping copper or wire, or merge the nets deliberately if they should be the same node.'
  },
  {
    id: 'clearance',
    tone: 'error',
    pattern: /clearance|spacing|too close|minimum distance/i,
    title: 'Clearance violation',
    explanation: 'Copper features are closer than the board house can reliably etch, which risks a short during fabrication.',
    remediation: 'Increase the gap, reduce the trace width, or lower the clearance rule if the fab explicitly supports it.'
  },
  {
    id: 'power-net',
    tone: 'warning',
    pattern: /power|gnd|ground|vcc|vdd|rail/i,
    title: 'Power net problem',
    explanation: 'Power and ground nets must be continuous and driven; a broken rail silently powers off whole sections.',
    remediation: 'Check the power symbols, net names, and that every device shares the same ground reference.'
  },
  {
    id: 'thermal',
    tone: 'warning',
    pattern: /thermal|temperature|junction|heat|dissipat/i,
    title: 'Thermal limit',
    explanation: 'The part may exceed its junction temperature at the requested ambient, which shortens its life or triggers shutdown.',
    remediation: 'Reduce power, add copper area or a heatsink, improve airflow, or choose a part with a lower thermal resistance.'
  },
  {
    id: 'signal-integrity',
    tone: 'warning',
    pattern: /impedance|signal integrity|\bsi\b|reflection|ringing|crosstalk|length match/i,
    title: 'Signal integrity',
    explanation: 'Impedance mismatches or coupling cause reflections and ringing that can corrupt fast edges.',
    remediation: 'Match the trace impedance to the driver, shorten stubs, add termination, or increase spacing to aggressor traces.'
  },
  {
    id: 'solder-mask',
    tone: 'warning',
    pattern: /solder mask|paste|stencil|mask expansion/i,
    title: 'Solder mask / paste',
    explanation: 'Mask or paste openings that are too small can cause missing solder or exposed copper.',
    remediation: 'Adjust the mask expansion or paste reduction to the footprint datasheet recommendation.'
  },
  {
    id: 'schematic-general',
    tone: 'info',
    pattern: /pin|symbol|schematic|net/i,
    title: 'Schematic connectivity',
    explanation: 'The schematic check found a connectivity issue that may not be visible at a glance.',
    remediation: 'Inspect the highlighted pin or net, verify the net name, and re-run the check after fixing it.'
  }
];

const FALLBACK: Rule = {
  id: 'general',
  tone: 'info',
  pattern: /.*/,
  title: 'Design check finding',
  explanation: 'Automated checks flagged this item. Review the highlighted object in context before ignoring it.',
  remediation: 'Open the offending object, compare it with the rule description, then fix it or record a waiver with a reason.'
};

export function explainFinding(finding: FindingLike): FindingExplanation {
  const text = `${finding.code || ''} ${finding.message || ''}`;
  const rule = RULES.find((r) => r.pattern.test(text)) || FALLBACK;
  return { ruleId: rule.id, title: rule.title, explanation: rule.explanation, remediation: rule.remediation };
}

/** Tone for badge icons: errors stay errors, warnings warn, everything else informs. */
export function findingTone(finding: FindingLike): StatusTone {
  const kind = String(finding.kind || finding.severity || '').toLowerCase();
  if (kind === 'error' || kind === 'fail' || kind === 'critical') return 'error';
  if (kind === 'warn' || kind === 'warning') return 'warning';
  if (kind === 'pass' || kind === 'ok' || kind === 'clean') return 'pass';
  if (kind === 'info' || kind === 'note') return 'info';
  return explainFinding(finding).ruleId === 'general' ? 'info' : 'warning';
}
