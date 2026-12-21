/* Pure view-model for DatasheetCard: classifies datasheet link health and the
 * offline fallbacks while the React component only renders the result.
 * (hardening domain 17: 0825) */
import { reportCaughtError } from '../studio/error-reporting.ts';

export interface DatasheetCardDatasheet {
  url?: string;
  label?: string;
  verified?: string;
}

export interface DatasheetCardModelInput {
  /** Validated href the card links to (already allowlisted by the caller). */
  href: string;
  /** Validated direct-preview URL, empty when the stored link is unusable. */
  previewUrl?: string;
  ds?: DatasheetCardDatasheet | null;
  status: string;
  specs?: ReadonlyArray<[string, string]>;
}

export interface DatasheetCardModel {
  host: string;
  isSearch: boolean;
  verifiedTxt: string;
  statusLabel: string;
  statusColor: string;
  /** True when the stored URL is missing, dead, or unusable: show cached specs + lookups. */
  isOffline: boolean;
  showPreviewToggle: boolean;
  showBlocked: boolean;
  showUnavailable: boolean;
  cachedSpecCount: number;
  hasCachedSpecs: boolean;
  offlineReason: string;
}

/**
 * Resolve labels, colours and fallback visibility for a datasheet card.
 * Missing or offline URLs never hide the cached summary specs.
 */
export function resolveDatasheetCardModel(input: DatasheetCardModelInput): DatasheetCardModel {
  let host = '';
  try {
    host = new URL(input.href).hostname.replace(/^www\./, '');
  } catch (caught) {
    reportCaughtError('app-datasheet-card', caught);
  }
  const isSearch = /(alldatasheet|octopart|google|digikey)\.com$/.test(host);
  const verifiedTxt = input.ds?.verified ? `Verified ${input.ds.verified}` : '';
  const statusLabel = input.status === 'pdf'
    ? 'Direct PDF'
    : input.status === 'blocked'
      ? (isSearch ? 'Datasheet Directory' : 'Publisher Page')
      : input.status === 'dead'
        ? 'Link Unreachable'
        : 'Datasheet Lookup';
  const statusColor = input.status === 'pdf'
    ? 'var(--green)'
    : input.status === 'blocked'
      ? 'var(--accent-bright)'
      : 'var(--orange)';
  const hasUrl = Boolean((input.previewUrl ?? '').trim());
  const isOffline = input.status === 'dead' || input.status === 'none' || (input.status === 'pdf' && !hasUrl);
  const cachedSpecCount = (input.specs ?? []).length;
  return {
    host,
    isSearch,
    verifiedTxt,
    statusLabel,
    statusColor,
    isOffline,
    showPreviewToggle: input.status === 'pdf' && hasUrl,
    showBlocked: input.status === 'blocked',
    showUnavailable: isOffline,
    cachedSpecCount,
    hasCachedSpecs: cachedSpecCount > 0,
    offlineReason: input.status === 'dead'
      ? 'The stored PDF link is unreachable'
      : input.status === 'pdf' && !hasUrl
        ? 'No datasheet URL is stored for this part'
        : 'No datasheet link is available'
  };
}
