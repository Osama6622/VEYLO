# VEYLO Privacy Impact Assessment (PIA) — Human ID & Biometrics

## Scope
Applies to VEYLO Human ID verification under GDPR (EU) and PDPL (Saudi Arabia).

## Data Minimization
- **Not Stored in VEYLO DB**: Raw passport/National ID/Iqama/Emirates ID images, raw national ID numbers, facial biometric templates, selfie videos.
- **Stored in VEYLO DB**:
  - `provider`: `"sumsub"`
  - `providerApplicantId`: opaque external reference
  - `status`: `not_started | pending | approved | rejected | duplicate_review | disputed`
  - `countryCode` & `documentType` (metadata only)
  - `identityHash`: irreversible server-peppered HMAC-SHA256 digest used solely for duplicate account prevention.
  - `verifiedAt`, `retentionExpiresAt`

## Legal Basis & User Rights
- Explicit informed consent captured with timestamp and version prior to initiating verification.
- Right of access & portability: JSON data export endpoint (`/api/v1/privacy/export`).
- Right to erasure: Account deletion anonymizes PII while retaining only the minimal fraud-prevention hash where permitted by law, or purging per jurisdiction retention schedules.
- Human review & appeals: Users flagged as potential duplicates or rejected can submit an identity dispute reviewed by authorized personnel without exposing raw biometric documents.
