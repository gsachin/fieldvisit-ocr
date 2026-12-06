> **Lens:** Architect + TPO + Backend · **Decided by:** Architect (adapter boundary), TPO (acceptance), Backend (implementation) · **Inputs:** `08-microservices-dry-run-report.md` DR-10, `infra/terraform/modules/data` S3 bucket, `backend/app/integrations/storage` · **Status:** IMPLEMENTED + TESTED — IAM/POD IDENTITY IaC READY; REAL-S3 ROUND TRIP PENDING · **Date:** 2026-12-05

# IA-14 — S3 Storage Adapter

## 1. What changed

| File | Change |
|---|---|
| `backend/app/integrations/storage/base.py` | Storage protocol adds `exists`, `delete`, `signed_url`, `signed_upload_url` |
| `backend/app/integrations/storage/local.py` | Path-traversal guard; implements the new methods; signed URLs explicitly unsupported locally |
| `backend/app/integrations/storage/s3.py` | New content-addressed S3 adapter with SSE-KMS, presigned get/put, not-found mapping, key safety |
| `backend/app/integrations/storage/factory.py` | `build_storage(settings)` selects local/S3; fails fast if S3 bucket is missing |
| `backend/app/integrations/storage/__init__.py` | Exports the protocol, adapters and factory |
| `backend/app/main.py` | Uses `build_storage(settings)` instead of hard-coding `LocalStorage` |
| `backend/app/config.py` | `STORAGE_BACKEND`, `S3_BUCKET`, `S3_REGION`, `S3_PREFIX`, `S3_KMS_KEY_ID`, `S3_ENDPOINT_URL`, `S3_FORCE_PATH_STYLE`, `S3_PRESIGN_EXPIRES_SECONDS` |
| `backend/requirements.txt` | Adds `boto3>=1.35,<2` |
| `backend/.env.example` | Documents local/S3 configuration |
| `deploy/helm/anita-platform/values.yaml` + `backend-configmap.yaml` | Storage backend/region/prefix/bucket/KMS env; local default |
| `backend/tests/test_storage_s3.py` | 7 tests with a fake S3 client |
| `infra/terraform/modules/data` | Backend evidence IAM role, least-privilege S3/KMS policy and EKS Pod Identity association (`enable_evidence_access`) |
| `infra/terraform/modules/platform` | `eks-pod-identity-agent` add-on (`enable_pod_identity`) |
| `infra/terraform/modules/stack` + `envs/staging`/`envs/prod` | Flags, namespace/service-account defaults (`anita`/`anita`), key-prefix scope; staging/prod enable Pod Identity |

## 2. Behavior

- **Key layout:** `<S3_PREFIX>/<sha[:2]>/<sha><extension>` — identical to local storage, so a migrated attachment keeps its `storage_key`.
- **Write:** `PutObject` with `ServerSideEncryption=aws:kms` and `SSEKMSKeyId` when configured; otherwise the bucket's default SSE-KMS applies.
- **Read:** `GetObject`; 404/NoSuchKey maps to `FileNotFoundError` (same as local).
- **Exists/delete:** `HeadObject`/`DeleteObject`; safe-key validation rejects `..` and absolute escapes.
- **Signed get:** `generate_presigned_url("get_object", ExpiresIn=300 default)`.
- **Signed upload:** `generate_presigned_url("put_object")` with `ContentType` and SSE-KMS parameters.
- **Fallback:** `STORAGE_BACKEND=local` keeps the existing filesystem path for development and tests.

The S3 bucket's lifecycle, versioning, public-access block, default SSE-KMS and TLS-only policy already exist in `infra/terraform/modules/data`; the adapter does not duplicate them.

**IAM boundary (IA14-02):** when `enable_pod_identity = true`, Terraform creates a role trusted by `pods.eks.amazonaws.com` with (a) `s3:ListBucket`/`GetBucketLocation` scoped by `s3:prefix`, (b) object read/write/delete/multipart actions only under the evidence key prefix, and (c) `kms:Decrypt`/`Encrypt`/`GenerateDataKey`/`DescribeKey` on the evidence key. An `aws_eks_pod_identity_association` maps it to the backend namespace/service account; no static AWS keys are used. The chart's `automountServiceAccountToken: false` is compatible: EKS Pod Identity injects its own projected token, so the Kubernetes API token stays unmounted.

## 3. Configuration

| Env | Default | Notes |
|---|---|---|
| `STORAGE_BACKEND` | `local` | `s3` to activate |
| `S3_BUCKET` | empty | required for `s3` |
| `S3_REGION` | `ap-south-1` | ADR-002 |
| `S3_PREFIX` | `evidence` | key namespace |
| `S3_KMS_KEY_ID` | empty | use the Terraform evidence key ARN |
| `S3_ENDPOINT_URL` | empty | MinIO/local endpoint only |
| `S3_FORCE_PATH_STYLE` | `false` | MinIO compatibility |
| `S3_PRESIGN_EXPIRES_SECONDS` | `300` | 1–604800 |

## 4. Verification

| Check | Result |
|---|---|
| S3 adapter tests | **7 passed** — key layout, SSE-KMS, read/exists/delete, signed get/put, traversal rejection, factory local/error |
| Full backend suite | **180 passed** (173 existing + 7 new) |
| Local fallback | PASS — existing attachment tests use `LocalStorage` |
| Helm chart lint/render | PASS — storage env renders with local default |
| Terraform `fmt -recursive` | PASS |
| Terraform `validate` (dev/test/staging/prod) | PASS — AWS provider 5.100.0 |
| Real S3 round trip | **NOT RUN** — no AWS credentials/bucket in this environment |
| Production IAM | **IaC READY** — role/policy/association + Pod Identity agent defined; `apply` pending (IA14-02) |

## 5. Findings

| ID | Finding | Severity | Resolution |
|---|---|---|---|
| IA14-01 | No real S3 round trip; fake client proves logic only | Medium | Create a staging bucket/test prefix; run upload→read→signed URL integration test |
| IA14-02 | Backend service account had no AWS identity; `automountServiceAccountToken: false` | **Production blocker until apply** | Resolved in IaC: EKS Pod Identity role/policy/association scoped to the evidence prefix + key; add-on enabled in staging/prod. `terraform apply` and staging verification remain |
| IA14-03 | Adapter buffers the whole object (`save(bytes)`) | Low | Attachments are capped at 10 MiB; add multipart/streaming only if the cap changes |
| IA14-04 | No API route exposes `signed_url` yet | Low | Add a signed-download endpoint when the dashboard/Android needs direct S3 access; keep the backend proxy as fallback |
| IA14-05 | `S3_KMS_KEY_ID` is optional | Low | Set it to the Terraform evidence key ARN in production; the bucket default is KMS |
| IA14-06 | No S3-specific metrics/alerts | Low | Add `s3_errors_total`/latency alerts with the platform observability pack |

## 6. Next actions to close IA-14

1. **Done in IaC** — add the Pod Identity role/policy/association and `eks-pod-identity-agent` add-on; `terraform validate` passes for all four environments.
2. **Apply staging** after the AWS plan is approved (IA-13); confirm the add-on is healthy and the association targets namespace `anita`, service account `anita` (override `backend_namespace`/`backend_service_account` if the Helm release name differs).
3. Set `backend.storage.backend=s3`, `s3Bucket` (Terraform `evidence_bucket`), `s3KmsKeyId` (`evidence_kms_key_arn`) in the staging values; keep local in dev/test.
4. Run the real round trip: upload via API → `storage.read` → signed URL download → delete; verify SSE-KMS and lifecycle.
5. Add the signed-download endpoint only if direct S3 access is required; otherwise the existing authenticated proxy is safer.
6. Mark IA-14 complete after the staging round trip and IAM evidence are attached.

## 7. Evidence files

- `backend/app/integrations/storage/s3.py`
- `backend/app/integrations/storage/factory.py`
- `backend/tests/test_storage_s3.py`
- `backend/.env.example` storage block
- `deploy/helm/anita-platform/templates/backend-configmap.yaml`
- `infra/terraform/modules/data/main.tf` — backend evidence role, policy, Pod Identity association
- `infra/terraform/modules/platform/main.tf` — `eks-pod-identity-agent` add-on
- `infra/terraform/modules/stack/main.tf` + `envs/{staging,prod}` — wiring and flags
- `docs/sdlc/19-ia14-s3-storage-adapter.md`
