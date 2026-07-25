# Tahsil customer documentation instructions

This public repository contains the Mintlify user guide and public API
documentation for Tahsil customers.

## Canonical contract

- Public customer API source: `https://api.tahsil.dev/openapi`
- Reviewed snapshot: `openapi/openapi.yaml`
- Authentication: `x-api-key` and `x-api-secret` in the same request
- Tenant scope: every API credential belongs to one company; `x-company-id` is
  required for writes and, when sent on reads, must match that company

## Content boundaries

- The API reference and developer integration guides may document only
  operations present in the reviewed public customer OpenAPI snapshot.
- The user guide may document customer-visible behavior that exists in the
  Tahsil web application. Describe the interface and user workflow, not its
  private endpoint paths, session implementation, or internal source code.
- Do not document unlisted products, unfinished interface experiments, or
  speculative capabilities.
- Bank transaction records are immutable. Do not document transaction
  create/update/delete operations.
- Do not add platform administration endpoints, bootstrap operations, or internal product/billing CRUD.
- Do not add user-session, registration, password, company-membership, or API
  credential management endpoints to the public API reference. User-guide
  coverage of the corresponding application screens must remain task-oriented
  and must not expose private request contracts.
- Do not mention or expose the provider service address, bank credential
  values, user tokens, cookies, request bodies with real customer data, or
  internal infrastructure.
- Do not copy source code from the server repository into this repository.
- Example values must be synthetic.

## Public repository hygiene

- Every tracked file must be safe for customers, contributors, and public
  review.
- Never commit chat or user wording, internal priorities, customer status,
  personal test preferences, temporary delivery decisions, or private
  roadmaps.
- Keep internal workflow and planning context only in the workspace-root
  private `ai/` documentation. Translate durable decisions into neutral
  customer-facing behavior or contributor rules before adding them here.

## Writing style

- Write customer-facing documentation in Turkish.
- Address the Tahsil customer directly and use concise, active sentences.
- Use sentence case for headings and backticks for paths, headers, and code identifiers.
- Keep the API reference generated from `openapi/openapi.yaml`; use MDX for task-oriented guides.
- In the user guide, write application navigation as **Bölüm → Sayfa** and use
  interface labels exactly as they appear in the product.

## Verification

Run `npm run ci` as the final verification before publishing documentation
changes. The content guard must report exactly 52 customer operations and
reject Bearer or auth surfaces, incomplete API credential security,
out-of-scope operations, transaction mutations, and private platform surfaces.

## Server contract synchronization

- The canonical local customer contract is `../../server/project/docs/openapi.yaml`.
- After every reviewed change to that file, run `npm run sync:openapi:local` in this repository before either repository is committed.
- Update `degisiklikler.mdx` in the same change with a customer-readable date entry. Separate added, changed, deprecated, removed, and security-relevant behavior when applicable; do not copy internal implementation details.
- If the customer operation count changes intentionally, update the exact-count guards in `scripts/sync-openapi.mjs` and `scripts/check-content.mjs` only after confirming that no platform, bootstrap, or special integration operation entered the snapshot.
- Run `npm run ci` after synchronization. Server and documentation repositories remain separate Git histories and must be committed independently.
