/* Waiver contracts shared by the DRC checker and the waiver workflow.
 *
 * Keeping these pure data types in their own leaf module breaks the
 * drc-checks <-> drc-waivers import cycle (hardening 0001) while both modules
 * keep their public re-exports for existing callers.
 */

export interface DrcWaiverInput {
  ruleId: string;
  fingerprint: string;
  approver: string;
  reason: string;
  /** ISO-8601 approval timestamp. */
  timestamp: string;
  /** Optional ISO-8601 expiry; expired waivers are invalidated. */
  expiresAt?: string;
}

export interface DrcWaiver extends DrcWaiverInput {
  id: string;
}
