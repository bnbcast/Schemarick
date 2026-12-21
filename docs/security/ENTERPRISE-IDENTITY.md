# Enterprise Identity: SSO (OIDC/SAML) & SCIM

Covers hardening item **0980** (conditional: applies when deploying managed team workspaces).

## Current state

Schemarick Studio has no accounts, no server, and no managed workspace feature. Identity is not part of the product today.

## Requirements if managed workspaces are introduced

- **SSO**: OIDC authorization-code + PKCE first; SAML 2.0 for legacy IdPs.
- **Domain verification**: prove control of the e-mail domain before enforcing SSO.
- **JIT provisioning** plus SCIM 2.0 (`/Users`, `/Groups`) for lifecycle.
- **Roles**: owner, admin, engineer, viewer; least privilege by default.
- **Session security**: short-lived access tokens, rotating refresh tokens,
  revocable sessions, MFA enforced by the IdP.
- **Audit**: login/provision/role changes in the hash-chained audit trail.
- **Recovery**: documented break-glass admin with hardware-key MFA.
- **Air-gapped/on-prem**: optional local IdP (LDAP/OIDC) for self-hosted deployments.

## Acceptance checklist

- [ ] SP-initiated and IdP-initiated login
- [ ] SCIM create/update/deactivate
- [ ] Role mapping from IdP groups
- [ ] Session revocation within 5 minutes
- [ ] Audit events verified
- [ ] Pen-tested (see `docs/compliance/AUDIT-PROGRAM.md`)

## Status

Not implemented. Managed workspaces do not exist, so there is nothing to secure yet; this document is the readiness design.
