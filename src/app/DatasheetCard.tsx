/* Datasheet card and external lookup URL builders. */
import { useState } from 'react';
import { Icon } from '../icons.tsx';
import { safeExternalUrl } from '../studio/part-generators.ts';
import { resolveDatasheetCardModel } from './datasheet-card-model.ts';

function cleanPartQuery(name: unknown): string {
  return String(name || '').replace(/[—–].*$/, '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || String(name || '');
}
export function safeAllDatasheetUrl(name: unknown): string {
  return safeExternalUrl('https://www.alldatasheet.com/view.jsp?Searchword=' + encodeURIComponent(cleanPartQuery(name)), { allowHttp: true }) ?? '#';
}
export function safeOctopartUrl(name: unknown): string {
  return safeExternalUrl('https://octopart.com/search?q=' + encodeURIComponent(cleanPartQuery(name)), { allowHttp: true }) ?? '#';
}
export function safePdfSearchUrl(name: unknown): string {
  return safeExternalUrl('https://www.google.com/search?q=' + encodeURIComponent(cleanPartQuery(name) + ' datasheet filetype:pdf'), { allowHttp: true }) ?? '#';
}

interface DatasheetCardProps {
  ds?: { url?: string; label?: string; verified?: string } | null;
  status: string;
  name: string;
  specs?: Array<[string, string]>;
  voltage?: string;
  pinCount: number;
  buses?: string;
}

export default function DatasheetCard({ ds, status, name, specs, voltage, pinCount, buses }: DatasheetCardProps) {
  const [preview, setPreview] = useState(false);
  const rawUrl = (ds && ds.url) || '';
  const safePreviewUrl = safeExternalUrl(rawUrl, { allowHttp: true }) || '';
  const safeHref = safePreviewUrl || safeAllDatasheetUrl(name);
  const model = resolveDatasheetCardModel({ href: safeHref, previewUrl: safePreviewUrl, ds: ds ?? null, status, specs: specs ?? [] });
  const { host, isSearch, verifiedTxt, statusLabel, statusColor: statusCol } = model;
  return (
    <section className="glass ds-card" aria-label="Datasheet">
      <header className="ds-head">
        <div>
          <h3><Icon name="file" size={15} style={{ color: statusCol }} /> {(ds && ds.label) || 'Official Datasheet'}</h3>
          <p className="ds-meta">
            <span>{host || 'AllDatasheet / Octopart'}</span>
            <span> · </span>
            <span style={{ color: statusCol, fontWeight: 600 }}>{statusLabel}</span>
            {verifiedTxt && <><span> · </span><Icon name="check" size={12} style={{ color: 'var(--green)' }} /> <span>{verifiedTxt}</span></>}
          </p>
        </div>
        {model.showPreviewToggle && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={() => setPreview((v) => !v)}>{preview ? 'Hide Preview' : 'Preview PDF'}</button>
            <a className="btn btn-sm btn-primary" href={safeHref} target="_blank" rel="noopener noreferrer">Open PDF <Icon name="external" size={12} /></a>
          </div>
        )}
      </header>
      <div className="ds-data">
        <table className="spec-table" aria-label="Datasheet data">
          <tbody>
            <tr><td>Document</td><td>{(ds && ds.label) || 'Official Datasheet'} — {statusLabel}{verifiedTxt ? ' · ' + verifiedTxt : ''}</td></tr>
            <tr><td>Publisher</td><td>{host || (isSearch ? 'Datasheet directory (AllDatasheet / Octopart)' : '—')}</td></tr>
            {voltage && voltage !== '—' && <tr><td>Supply voltage</td><td>{voltage}</td></tr>}
            {buses && <tr><td>Interfaces</td><td>{buses}</td></tr>}
            {pinCount > 0 && <tr><td>Terminals</td><td>{pinCount} pins</td></tr>}
            {(specs || []).map(([k, v], i) => (
              <tr key={k + i}><td>{k}</td><td>{v}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {status === 'pdf' && preview && safePreviewUrl && (
        <>
          <iframe className="ds-frame" src={safePreviewUrl} title={name + ' datasheet PDF'} loading="lazy" sandbox="allow-same-origin allow-downloads" referrerPolicy="strict-origin-when-cross-origin" />
          <p className="ds-meta" style={{ marginTop: 6 }}>Embedded datasheet preview — if it stays blank, the publisher blocks embedding; use Open PDF above.</p>
        </>
      )}
      {model.showBlocked && (
        <div className="ds-unavailable">
          <span>
            {isSearch
              ? 'Open instant datasheet lookup on AllDatasheet, Octopart, or direct PDF search.'
              : 'This publisher disables inline PDF embedding — open directly in a new tab.'}
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn btn-sm btn-primary" href={isSearch ? safeAllDatasheetUrl(name) : safeHref} target="_blank" rel="noopener noreferrer">
              {isSearch ? 'AllDatasheet' : 'Open at Publisher'} <Icon name="external" size={12} />
            </a>
            <a className="btn btn-sm" href={safeOctopartUrl(name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={safePdfSearchUrl(name)} target="_blank" rel="noopener noreferrer">PDF Search <Icon name="external" size={12} /></a>
          </div>
        </div>
      )}
      {model.showUnavailable && (
        <div className="ds-unavailable">
          <span>{model.offlineReason} — use instant datasheet lookup below.{model.hasCachedSpecs ? ` Showing ${model.cachedSpecCount} cached summary spec${model.cachedSpecCount === 1 ? '' : 's'} from the library.` : ''}</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn btn-sm btn-primary" href={safeAllDatasheetUrl(name)} target="_blank" rel="noopener noreferrer">AllDatasheet <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={safeOctopartUrl(name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={safePdfSearchUrl(name)} target="_blank" rel="noopener noreferrer">PDF Search <Icon name="external" size={12} /></a>
          </div>
        </div>
      )}
      {status === 'pdf' && safePreviewUrl && (
        <div className="ds-unavailable">
          <span>More sources for this datasheet:</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn btn-sm" href={safeAllDatasheetUrl(name)} target="_blank" rel="noopener noreferrer">AllDatasheet <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={safeOctopartUrl(name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a>
            <a className="btn btn-sm" href={safePdfSearchUrl(name)} target="_blank" rel="noopener noreferrer">PDF Search <Icon name="external" size={12} /></a>
          </div>
        </div>
      )}
      <p className="ds-print-link2">Datasheet: <a href={safeHref} target="_blank" rel="noopener noreferrer">{safeHref}</a>{verifiedTxt ? ' · ' + verifiedTxt : ''} <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => { if (navigator.clipboard) void navigator.clipboard.writeText(safeHref); }}>Copy link</button></p>
    </section>
  );
}
