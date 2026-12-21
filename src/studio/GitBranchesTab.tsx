// SPDX-License-Identifier: MIT
/* Branch management tab extracted from GitVcsModal.tsx (0091). */
import type { GitRepoState } from './git-vcs.ts';

export interface GitBranchesTabProps {
  repo: GitRepoState;
  branchNames: string[];
  newBranchName: string;
  onNewBranchNameChange: (value: string) => void;
  onCreateBranch: () => void;
  onSwitchBranch: (branchName: string) => void;
  onMergeBranch: (branchName: string) => void;
  onDeleteBranch: (branchName: string) => void;
  formatDate: (iso: string) => string;
}

export function GitBranchesTab({
  repo,
  branchNames,
  newBranchName,
  onNewBranchNameChange,
  onCreateBranch,
  onSwitchBranch,
  onMergeBranch,
  onDeleteBranch,
  formatDate
}: GitBranchesTabProps) {
  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 520 }}>
        <input
          type="text"
          data-testid="git-new-branch-input"
          aria-label="New branch name"
          value={newBranchName}
          onChange={(e: { target: { value: string } }) => onNewBranchNameChange(e.target.value)}
          onKeyDown={(e: { key: string }) => { if (e.key === 'Enter') onCreateBranch(); }}
          placeholder="New branch name (e.g. feature/pcb-rev2)"
          style={{
            flex: 1,
            height: 34,
            padding: '0 10px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#0f172a',
            fontSize: 12.5
          }}
        />
        <button
          type="button"
          data-testid="git-create-branch-btn"
          onClick={onCreateBranch}
          style={{
            height: 34,
            padding: '0 14px',
            borderRadius: 6,
            border: 'none',
            background: '#2563eb',
            color: '#ffffff',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap'
          }}
        >
          Create &amp; Switch
        </button>
      </div>

      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
        {branchNames.map((name, idx) => {
          const isCurrent = name === repo.currentBranch && !repo.detachedHeadId;
          const branchHead = repo.branches[name];
          const commit = branchHead !== undefined ? repo.commits[branchHead] : undefined;
          return (
            <div
              key={name}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '11px 14px',
                borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none',
                background: isCurrent ? '#f4f8ff' : '#ffffff'
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <code style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: isCurrent ? '#1d4ed8' : '#0f172a' }}>{name}</code>
                  {isCurrent && <span style={{ fontSize: 11.5, fontWeight: 600, color: '#15803d' }}>Current branch</span>}
                </div>
                {commit && (
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                    <code>{commit.id}</code> · {commit.message} · {formatDate(commit.timestamp)}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {!isCurrent && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSwitchBranch(name)}
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontSize: 12,
                        fontWeight: 500,
                        cursor: 'pointer'
                      }}
                    >
                      Checkout
                    </button>
                    <button
                      type="button"
                      onClick={() => onMergeBranch(name)}
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: '1px solid #bfdbfe',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        fontSize: 12,
                        fontWeight: 500,
                        cursor: 'pointer'
                      }}
                    >
                      Merge into {repo.currentBranch}
                    </button>
                    {name !== 'main' && (
                      <button
                        type="button"
                        onClick={() => onDeleteBranch(name)}
                        style={{
                          height: 28,
                          padding: '0 9px',
                          borderRadius: 6,
                          border: '1px solid #fecaca',
                          background: '#fff5f5',
                          color: '#b91c1c',
                          fontSize: 12,
                          cursor: 'pointer'
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
