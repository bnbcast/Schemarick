// SPDX-License-Identifier: MIT
/* Simple, macOS-native Branches tab for Version History. */
import type { GitRepoState } from './git-vcs.ts';

interface GitBranchesTabProps {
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
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
        Branches let you try a new circuit or PCB idea safely without changing your <strong style={{ color: 'var(--text-1)' }}>main</strong> version.
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 520 }}>
        <input
          type="text"
          data-testid="git-new-branch-input"
          aria-label="New branch name"
          value={newBranchName}
          onChange={(e: { target: { value: string } }) => onNewBranchNameChange(e.target.value)}
          onKeyDown={(e: { key: string }) => { if (e.key === 'Enter') onCreateBranch(); }}
          placeholder="Name a new idea (e.g. battery-v2)"
          style={{
            flex: 1,
            height: 33,
            padding: '0 10px',
            borderRadius: 7,
            border: '1px solid var(--mac-hairline-strong)',
            background: 'var(--mac-field-bg)',
            color: 'var(--text-1)',
            fontSize: 12.5
          }}
        />
        <button
          type="button"
          data-testid="git-create-branch-btn"
          className="sw-btn primary"
          style={{ height: 33, padding: '0 14px' }}
          onClick={onCreateBranch}
        >
          Create Branch
        </button>
      </div>

      <div style={{ border: '1px solid var(--mac-hairline)', borderRadius: 10, overflow: 'hidden', background: 'var(--surface-1)' }}>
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
                padding: '12px 14px',
                borderTop: idx > 0 ? '1px solid var(--mac-hairline)' : 'none',
                background: isCurrent ? 'var(--mac-sel-bg)' : 'transparent'
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 650, color: isCurrent ? 'var(--accent-bright)' : 'var(--text-1)' }}>{name}</span>
                  {isCurrent && (
                    <span style={{ fontSize: 11, fontWeight: 650, color: 'var(--green)' }}>Active</span>
                  )}
                </div>
                {commit && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>
                    Last saved: {commit.message} · {formatDate(commit.timestamp)}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {!isCurrent && (
                  <>
                    <button type="button" className="sw-btn subtle" onClick={() => onSwitchBranch(name)}>
                      Switch
                    </button>
                    <button type="button" className="sw-btn active" onClick={() => onMergeBranch(name)}>
                      Combine into {repo.currentBranch}
                    </button>
                    {name !== 'main' && (
                      <button type="button" className="sw-btn danger" onClick={() => onDeleteBranch(name)}>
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
