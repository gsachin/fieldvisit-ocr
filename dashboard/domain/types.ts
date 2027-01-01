export interface UserOut {
  id: string;
  name: string;
  phone: string;
  status: string;
  roles: string[];
  team: { id: string; name: string } | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserOut;
}

export interface Session {
  userId: string;
  name: string;
  phone: string;
  roles: string[];
}

export interface AddressValues {
  line1?: string | null;
  line2?: string | null;
  locality?: string | null;
  district?: string | null;
  state?: string | null;
  pin?: string | null;
  post_office?: string | null;
  post_office_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface CentreValues {
  centre_name?: string | null;
  centre_code?: string | null;
  owner_name?: string | null;
  contact_name?: string | null;
  phones?: string[];
  services?: string[];
  working_hours?: string | null;
  gstin?: string | null;
  pan?: string | null;
  pan_masked?: string | null;
  pan_present?: boolean | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ProposalValues {
  centre?: CentreValues;
  address?: AddressValues;
  changes?: Partial<CentreValues>;
  location?: { latitude?: number | null; longitude?: number | null };
  duplicate_candidate_id?: string;
}

export interface ReadinessCheck {
  key: string;
  label: string;
  status: "ok" | "warning" | "blocked";
  detail: string | null;
}

export interface ReadinessDuplicate {
  centre_id: string;
  centre_name: string;
  centre_code: string | null;
  score: number;
  reasons: string[];
}

export interface ChangeRequestReadiness {
  ready: boolean;
  blockers: string[];
  checks: ReadinessCheck[];
  duplicates: ReadinessDuplicate[];
  duplicate_candidate_id: string | null;
  current_centre_version: number | null;
  expected_centre_version: number | null;
}

export interface ChangeRequest {
  id: string;
  centre_id: string | null;
  kind: "create" | "update" | "merge";
  status: "pending" | "approved" | "rejected" | "returned";
  previous_values: { centre?: CentreValues; address?: AddressValues; centre_version?: number } | null;
  proposed_values: ProposalValues;
  reason: string | null;
  requester_user_id: string;
  requester_name: string | null;
  requester_phone: string | null;
  submission_id: string | null;
  reviewer_user_id: string | null;
  reviewer_name: string | null;
  decision_comment: string | null;
  created_at: string;
  decided_at: string | null;
  duplicate_candidate_id?: string | null;
  duplicate_of_centre_id?: string | null;
  readiness?: ChangeRequestReadiness | null;
  age_hours?: number | null;
  evidence_count?: number;
  submission_summary?: {
    id: string;
    message_id: string;
    kind: string;
    status: string;
    received_at: string;
    attachment_count: number;
  } | null;
  supersedes_request_id?: string | null;
  superseded_by_request_id?: string | null;
  /** G09 / MDA-083: approver-only pending detail queue context. */
  queue_position?: number | null;
  queue_total?: number | null;
  next_pending_request_id?: string | null;
}

export interface ChangeRequestList {
  items: ChangeRequest[];
  next_cursor: string | null;
  counts?: Record<string, number>;
}

export interface CentreContactVerification {
  centre_id: string;
  status: string;
  verified: boolean;
  masked_phone: string | null;
  verified_at: string | null;
  expires_at: string | null;
  attempts_remaining: number | null;
  allowed_actions: string[];
  code?: string | null;
}

export interface CentreAddress {
  id: string;
  line1: string;
  line2: string | null;
  locality: string | null;
  district: string | null;
  state: string | null;
  pin: string | null;
  post_office: string | null;
  post_office_name: string | null;
  latitude: number | null;
  longitude: number | null;
  verification_status: string;
}

export interface Centre {
  id: string;
  centre_name: string;
  centre_code: string | null;
  owner_name: string | null;
  contact_name: string | null;
  phones: string[];
  services: string[];
  working_hours: string | null;
  gstin?: string | null;
  pan_masked?: string | null;
  status: string;
  version: number;
  latitude: number | null;
  longitude: number | null;
  address: CentreAddress;
  approved_at: string;
  /** RM-054: freshness timestamp for the list "Updated" column. */
  updated_at: string;
}

export interface CentreList {
  items: Centre[];
  next_cursor: string | null;
  /** RM-054: filtered total across all pages when the backend provides it. */
  total_count?: number | null;
}

export interface CentreExtraction {
  centre_name?: string | null;
  owner_name?: string | null;
  contact_name?: string | null;
  phones?: string[];
  services?: string[];
  working_hours?: string | null;
  centre_code?: string | null;
  address?: AddressValues;
  visit_date?: string | null;
  warnings?: string[];
}

export interface Submission {
  id: string;
  message_id: string;
  sender_phone: string;
  user_id: string | null;
  kind: string;
  status: string;
  raw_ocr: string | null;
  extraction: CentreExtraction | null;
  warnings: string[];
  auto_fixes: string[];
  missing_fields: string[];
  location: {
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    shared_at: string | null;
  } | null;
  captured_at: string | null;
  received_at: string;
  updated_at: string;
}

export interface Attachment {
  id: string;
  submission_id: string | null;
  ticket_id: string | null;
  equipment_id: string | null;
  kind: string;
  mime: string;
  size_bytes: number;
  sha256: string;
  original_filename: string | null;
  created_at: string;
}

export interface Equipment {
  id: string;
  centre_id: string;
  centre_name?: string | null;
  make: string | null;
  model_id: string | null;
  model_name: string | null;
  model_code: string | null;
  model_text: string | null;
  serial_number: string | null;
  asset_ref: string | null;
  status: string;
  install_date: string | null;
  warranty_until: string | null;
  nameplate_attachment_id: string | null;
  model_review_state: string;
  model_review_note: string | null;
  model_reviewed_by: string | null;
  model_reviewed_by_name?: string | null;
  model_reviewed_at: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at: string;
}

export interface EquipmentList {
  items: Equipment[];
  next_cursor: string | null;
  total_count?: number;
  state_counts?: Record<string, number>;
}

export interface EquipmentHistoryTicket extends Ticket {
  materials: MaterialTransaction[];
  attachments: Attachment[];
}

export interface EquipmentHistory {
  equipment: Equipment;
  tickets: EquipmentHistoryTicket[];
  ticket_count: number;
}

export interface ServiceType {
  id: string;
  code: string;
  label: string;
  active: boolean;
  requires_approval: boolean;
  checklist: string[];
  ticket_count?: number;
}

// T13/AND-03: billable Service Master. Charge and GST are null in field-user
// responses (masked outside PRICE_ROLES); master-data callers always see them.
export interface ServiceCatalogue {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sac_code: string | null;
  standard_charge_paise: number | null;
  gst_rate_bp: number | null;
  active: boolean;
}

export interface TeamRef {
  id: string;
  name: string;
}

export interface UserAdmin {
  id: string;
  phone: string;
  name: string;
  email: string | null;
  employee_code: string | null;
  status: string;
  roles: string[];
  team: TeamRef | null;
  is_break_glass: boolean;
}

export interface TeamAdmin {
  id: string;
  name: string;
  manager_user_id: string | null;
  manager_name: string | null;
  member_count: number;
}

export interface CoverageApprover {
  id: string;
  name: string;
  roles: string[];
}

/** IU-007: active global approver coverage from GET /v1/admin/approval-coverage. */
export interface ApprovalCoverage {
  minimum_required: number;
  normal_approver_count: number;
  override_approver_count: number;
  normal_covered: boolean;
  override_covered: boolean;
  needs_attention: boolean;
  active_approvers: CoverageApprover[];
}

export interface AdminConfig {
  mandatory_centre_fields: string[];
  notification_template_keys: string[];
  runtime_editable: boolean;
  source: string;
}

/** G1 / AND-05: single-row company tax profile editable by system admins. */
export interface CompanyTaxProfile {
  id: string | null;
  legal_name: string | null;
  gstin: string | null;
  state_code: string | null;
  address: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

export interface VisitReportRow {
  ticket_id: string;
  ticket_code: string;
  status: string;
  approval_state: string;
  centre_id: string;
  centre_name: string | null;
  district: string | null;
  engineer_id: string;
  engineer_name: string | null;
  service_type: string | null;
  model_id: string | null;
  model_name: string | null;
  equipment_serial: string | null;
  created_at: string;
  completed_at: string | null;
  verification: string;
}

export interface ReportScopeInfo {
  code: string;
  label: string;
}

export interface VisitReportPage {
  items: VisitReportRow[];
  next_cursor: string | null;
  total_count?: number;
  status_counts?: Record<string, number>;
  scope?: ReportScopeInfo | null;
}

export interface MaterialReportRow {
  transaction_id: string;
  ticket_id: string | null;
  ticket_code: string | null;
  material_id: string;
  material_code: string;
  material_name: string;
  transaction_type: string;
  quantity: number;
  unit: string;
  status: string;
  centre_id: string | null;
  centre_name: string | null;
  engineer_id: string;
  engineer_name: string | null;
  created_at: string;
  approved_at: string | null;
  /** MDA-247: cycle-count and adjustment trace fields. */
  reason?: string | null;
  count_session_id?: string | null;
  count_code?: string | null;
}

export interface MaterialQuantityTotal {
  unit: string;
  transaction_type: string;
  quantity: number;
}

export interface MaterialReportPage {
  items: MaterialReportRow[];
  next_cursor: string | null;
  total_count?: number;
  quantity_totals?: MaterialQuantityTotal[];
  scope?: ReportScopeInfo | null;
}

export interface TeamReportPerson {
  user_id: string;
  name: string;
  status: string;
  roles: string[];
}

export interface TeamReportReportee extends TeamReportPerson {
  other_team_names: string[];
}

export interface TeamReportRow {
  team_id: string;
  team_name: string;
  created_at: string | null;
  manager: TeamReportPerson | null;
  reportees: TeamReportReportee[];
  reportee_count: number;
  warnings: string[];
}

export interface TeamReportSummary {
  team_count: number;
  managed_count: number;
  unmanaged_count: number;
  /** Reportee memberships; a person in two teams counts twice. */
  reportee_count: number;
  /** Distinct reportee users across the returned teams. */
  unique_reportee_count: number;
  warning_count: number;
}

export interface TeamReportPage {
  items: TeamReportRow[];
  next_cursor: string | null;
  total_count: number;
  summary: TeamReportSummary;
  scope?: ReportScopeInfo | null;
}

export interface ReportCentreOption {
  id: string;
  centre_code: string | null;
  centre_name: string;
  district: string | null;
}

export interface ReportEngineerOption {
  id: string;
  name: string;
  employee_code: string | null;
}

export interface ReportMaterialOption {
  id: string;
  code: string;
  name: string;
  unit: string;
  active: boolean;
}

export interface ReportModelOption {
  id: string;
  product_code: string;
  name: string;
  active: boolean;
}

export interface ReportServiceTypeOption {
  id: string;
  code: string;
  label: string;
  active: boolean;
}

export interface ReportFilterOptions {
  centres: ReportCentreOption[];
  engineers: ReportEngineerOption[];
  materials: ReportMaterialOption[];
  models: ReportModelOption[];
  service_types: ReportServiceTypeOption[];
}

export interface Model {
  id: string;
  product_code: string;
  name: string;
  brand: string | null;
  family: string | null;
  active: boolean;
  public_description: string | null;
  website_published: boolean;
  equipment_usage_count?: number;
}

export interface MatchCandidate {
  centre_id: string;
  centre_name: string;
  centre_code: string | null;
  phones: string[];
  address: string | null;
  score: number;
  reasons: string[];
}

export interface MatchResponse {
  threshold: number;
  candidates: MatchCandidate[];
}

export interface DecisionResponse {
  request: ChangeRequest;
  centre_id: string | null;
  duplicate_of_centre_id?: string | null;
}

export interface TicketEvent {
  id: string;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  actor_user_id: string | null;
  comment: string | null;
  created_at: string;
}

export interface Ticket {
  id: string;
  code: string;
  centre_id: string;
  centre_name: string | null;
  equipment_id: string | null;
  equipment_label: string | null;
  visitor_user_id: string;
  visitor_name: string | null;
  service_type_id: string;
  service_type_code: string | null;
  service_type_label: string | null;
  status: string;
  approval_state: string;
  billing_mode?: string;
  manager_user_id: string | null;
  summary: string | null;
  completion_notes: string | null;
  job_outcome: string | null;
  job_outcome_reason: string | null;
  follow_up_date: string | null;
  outcome_recorded_at: string | null;
  feedback_rating: number | null;
  feedback_text: string | null;
  verification_status: string;
  location: {
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    shared_at: string | null;
  } | null;
  created_at: string;
  submitted_at: string | null;
  approved_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  events: TicketEvent[];
}

export interface TicketList {
  items: Ticket[];
  next_cursor: string | null;
}

export interface MaterialTransaction {
  id: string;
  ticket_id: string | null;
  ticket_code: string | null;
  material_id: string;
  material_code: string | null;
  material_name: string | null;
  transaction_type: string;
  condition: string | null;
  quantity: number;
  unit: string;
  reason: string | null;
  decision_comment?: string | null;
  evidence_attachment_id: string | null;
  status: string;
  submitted_by: string;
  submitted_by_name: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  stock_location: string | null;
  location_id?: string | null;
  part_serial?: string | null;
  parts_release_id?: string | null;
  original_transaction_id?: string | null;
  // MW-02: server-derived commercial-release context.
  material_chargeable?: boolean;
  ticket_billing_mode?: string | null;
  release_required?: boolean;
  // T15: consumption row whose stock was already deducted by the release issue.
  stock_prepaid?: boolean;
  // MW-18: supplier receipt / GRN fields (received rows only).
  supplier_name?: string | null;
  grn_reference?: string | null;
  invoice_reference?: string | null;
  invoice_date?: string | null;
  grn_line_no?: string | null;
  received_cost_price_minor?: number | null;
  // MW-19: paired transfer links (null for non-transfer rows).
  transfer_group_id?: string | null;
  transfer_line_id?: string | null;
  // MW-20 / MDA-240: cycle count provenance (null for non-count movements).
  count_session_id?: string | null;
  count_line_id?: string | null;
  count_code?: string | null;
  // MW-10: submission-time approval routing flags.
  override_required?: boolean;
  no_approver_available?: boolean;
  created_at: string;
}

export interface StockTransferTransactionLink {
  transaction_id: string;
  part_serial: string | null;
}

export interface StockTransferLine {
  id: string;
  line_no: number;
  material_id: string;
  material_code: string | null;
  material_name: string | null;
  quantity: number;
  unit: string;
  condition: string;
  part_serials: string[];
  in_transit_quantity: number;
  out_transaction_id: string | null;
  in_transaction_id: string | null;
  // IU-022: complete per-line out/in ledger transaction links (one per serial).
  out_transactions?: StockTransferTransactionLink[];
  in_transactions?: StockTransferTransactionLink[];
}

export interface StockTransfer {
  id: string;
  transfer_group_id: string;
  code: string;
  status: string;
  source_location_id: string;
  source_location_code: string | null;
  source_location_name: string | null;
  source_location_kind: string | null;
  destination_location_id: string;
  destination_location_code: string | null;
  destination_location_name: string | null;
  destination_location_kind: string | null;
  reason: string;
  cancel_reason: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  dispatched_by: string;
  dispatched_by_name: string | null;
  dispatched_at: string;
  received_by: string | null;
  received_by_name: string | null;
  received_at: string | null;
  cancelled_by: string | null;
  cancelled_by_name: string | null;
  cancelled_at: string | null;
  lines: StockTransferLine[];
}

export interface StockTransferList {
  items: StockTransfer[];
  next_cursor: string | null;
}

export interface MaterialTransactionList {
  items: MaterialTransaction[];
  next_cursor: string | null;
  /** MDA-186: filtered total across all pages for list pagers. */
  total_count?: number | null;
}

export interface InventoryBalance {
  material_id: string;
  material_code: string;
  material_name: string;
  unit: string;
  stock_location: string;
  on_hand: number;
  proposed: number;
  last_activity_at: string | null;
  // MW-08: optional availability threshold projection on balance rows.
  minimum_level?: number | null;
  minimum_source?: "material" | "location" | "none";
  stock_status?: StockStatus;
  reorder_quantity?: number;
  // MW-07: on-hand below zero is an audited exception state.
  negative_exception?: boolean;
}

export interface InventoryBalanceList {
  items: InventoryBalance[];
}

export interface PendingSummary {
  pending_count: number;
  oldest_age_minutes: number | null;
  // MW-10: pending subsets surfaced in the Inventory header/notices.
  override_pending_count?: number;
  no_approver_pending_count?: number;
}

// MW-11: role-masked audit read events for material/movement history tabs.
export interface AuditEvent {
  id: string;
  created_at: string;
  entity: string;
  entity_id: string;
  action: string;
  actor_user_id: string | null;
  actor_name: string | null;
  actor_phone_masked: string | null;
  actor_roles: string[];
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  request_id: string | null;
  summary: string;
  /** MDA-306/DB-24: reason/note recorded in the event payload, if any. */
  reason?: string | null;
  price_visible: boolean;
  cost_visible: boolean;
}

export interface AuditEventList {
  items: AuditEvent[];
  next_cursor: string | null;
}

export interface ImportError {
  line: number;
  column: string;
  code: string;
  message: string;
  value: string | null;
}

export interface ImportPreviewRow {
  line: number;
  action?: string | null;
  reference?: string | null;
  changed_fields?: string[];
  material_code: string;
  material_name: string | null;
  location_code: string | null;
  quantity: number | null;
  unit: string | null;
  current_on_hand: number | null;
  projected_on_hand: number | null;
  condition: string | null;
  reason: string | null;
}

export interface ImportResultRow {
  line: number;
  action: string;
  reference: string;
  status: string;
  message: string | null;
  entity_id: string | null;
}

export interface ImportBatch {
  id: string;
  dataset: string;
  mode: string;
  filename: string;
  file_sha256: string;
  status: string;
  row_count: number;
  create_count: number;
  update_count: number;
  skip_count: number;
  error_count: number;
  created_by: string;
  created_by_name: string | null;
  applied_by: string | null;
  applied_by_name: string | null;
  created_at: string;
  validated_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  errors: ImportError[];
  preview: ImportPreviewRow[];
  result_rows: ImportResultRow[];
}

/** MDA-071: recent import batch row (summary without heavy detail payloads). */
export interface ImportBatchSummary {
  id: string;
  dataset: string;
  mode: string;
  filename: string;
  status: string;
  row_count: number;
  create_count: number;
  update_count: number;
  skip_count: number;
  error_count: number;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  validated_at: string | null;
  completed_at: string | null;
  error_message: string | null;
}

export interface ImportBatchList {
  items: ImportBatchSummary[];
  total_count: number;
}

export interface CommercialRegisterItem {
  id: string;
  number: string | null;
  ticket_id: string;
  ticket_code: string | null;
  centre_id: string;
  centre_name: string | null;
  crm_id: string | null;
  engineer_id: string;
  status: string;
  /** CQW/Q04 (D-CQW-03): null when money is masked for the caller. */
  total_paise: number | null;
  tax_paise: number | null;
  /** T14/D6: contingency sits outside the GST base; added after tax. */
  contingency_paise?: number | null;
  pdf_status: string;
  version: number;
  /** MDA-113: revision chain links visible in the commercial register. */
  parent_quotation_id?: string | null;
  parent_number?: string | null;
  parent_version?: number | null;
  superseded_by_quotation_id?: string | null;
  superseded_by_version?: number | null;
  is_superseded?: boolean;
  issued_at: string | null;
  valid_until: string | null;
  created_at: string;
  purchase_order_id: string | null;
  po_number: string | null;
  po_status: string | null;
  po_value_paise: number | null;
  mismatch_paise: number | null;
}

export interface CommercialRegisterList {
  items: CommercialRegisterItem[];
  next_cursor: string | null;
}

export interface CommercialRegisterSummary {
  quotation_count: number;
  accepted_count: number;
  accepted_value_paise: number | null;
  po_approved_count: number;
  po_approved_value_paise: number | null;
  accepted_with_po_count: number;
  converted_bp: number | null;
  mismatch_count: number;
  mismatch_total_paise: number | null;
  expiring_7d_count: number;
  as_of_date: string;
}

export interface StockVerificationLine {
  line_no: number;
  material_id: string | null;
  description: string;
  location: string;
  requested_quantity: number | string;
  available_quantity: number | string;
  shortage_quantity: number | string;
}

export interface StockVerification {
  decision: string;
  reason: string | null;
  verified_by: string;
  verified_by_name: string | null;
  verified_at: string;
  material_line_count: number;
  lines: StockVerificationLine[];
}

export interface QuotationLine {
  id: string;
  line_no: number;
  kind: string;
  material_id: string | null;
  service_id?: string | null;
  description: string;
  hsn_sac: string | null;
  quantity: number;
  unit: string | null;
  /** CQW/Q04 (D-CQW-03): null when money is masked for the caller. */
  rate_paise: number | null;
  discount_paise: number | null;
  gst_rate_bp: number | null;
  line_total_paise: number | null;
  tax_paise: number | null;
}

export interface QuotationAttachment {
  id: string;
  filename: string | null;
  mime: string;
  size_bytes: number;
  created_at: string;
}

export interface Quotation {
  id: string;
  number: string | null;
  ticket_id: string;
  centre_id: string;
  crm_id: string | null;
  engineer_id: string;
  status: string;
  currency: string;
  /** CQW/Q04 (D-CQW-03): null when money is masked for the caller. */
  subtotal_paise: number | null;
  discount_paise: number | null;
  taxable_paise: number | null;
  cgst_paise: number | null;
  sgst_paise: number | null;
  igst_paise: number | null;
  tax_paise: number | null;
  total_paise: number | null;
  /** T14/D6: contingency sits outside the GST base; grand total = total + contingency. */
  contingency_paise?: number | null;
  customer_gstin: string | null;
  place_of_supply_state_code: string | null;
  terms: string | null;
  /** CQW/Step 5 (D-CQW-04): internal note for reviewers; never printed on the PDF. */
  description?: string | null;
  /** CQW/Step 5: field-captured context files (metadata only). */
  attachments?: QuotationAttachment[];
  valid_until: string | null;
  version: number;
  issued_at: string | null;
  pdf_status: string;
  pdf_template_version: string | null;
  pdf_generated_at: string | null;
  pdf_error_code?: string | null;
  rejection_reason?: string | null;
  /** T14/D3: latest point-in-time stock verification snapshot. */
  stock_verification?: StockVerification | null;
  /** MDA-113: revision chain links (nullable on unchanged quotations). */
  parent_quotation_id?: string | null;
  parent_number?: string | null;
  parent_version?: number | null;
  superseded_by_quotation_id?: string | null;
  superseded_by_version?: number | null;
  created_by?: string | null;
  created_by_name?: string | null;
  engineer_name?: string | null;
  created_at: string;
  updated_at: string;
  lines: QuotationLine[];
}

export interface PurchaseOrderLine {
  id: string;
  line_no: number;
  description: string;
  hsn_sac: string | null;
  quantity: number;
  rate_paise: number;
  discount_paise: number;
  gst_rate_bp: number;
  taxable_paise: number;
  tax_paise: number;
  total_paise: number;
}

export interface PurchaseOrder {
  id: string;
  quotation_id: string;
  po_number: string;
  po_date: string | null;
  value_paise: number;
  quotation_total_paise: number;
  mismatch_paise: number;
  billing_address: string | null;
  delivery_address: string | null;
  pan_masked: string | null;
  gstin: string | null;
  contact: string | null;
  terms: string | null;
  document_attachment_id: string | null;
  status: string;
  approved_by: string | null;
  approved_at: string | null;
  exception_reason: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  lines: PurchaseOrderLine[];
}

export interface ApprovalDecision {
  id: string;
  entity_type: string;
  entity_id: string;
  rule_id: string | null;
  batch: number;
  sequence_no: number;
  approver_role: string;
  status: string;
  decided_by: string | null;
  on_behalf_of: string | null;
  reason: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface ApprovalChain {
  entity_type: string;
  entity_id: string;
  entity_status: string;
  batch: number;
  items: ApprovalDecision[];
}

export interface CommercialDeliveryEvent {
  id: string;
  quotation_id: string;
  channel: string;
  recipient_masked: string | null;
  sender_user_id: string | null;
  provider: string | null;
  provider_message_id: string | null;
  status: string;
  attempts: number;
  expires_at: string | null;
  created_at: string;
}

export interface CommercialDeliveryEventList {
  items: CommercialDeliveryEvent[];
}

export interface PartsRelease {
  id: string;
  quotation_id: string;
  purchase_order_id: string | null;
  quotation_line_id: string;
  ticket_id: string;
  material_id: string;
  quantity: number;
  status: string;
  exception_type: string | null;
  exception_reason: string | null;
  blocked_reason: string | null;
  reversal_of_id: string | null;
  reversal_reason: string | null;
  released_by: string;
  released_at: string;
  // T15: set when the release posted its stock-out ledger movement.
  stock_posted_at?: string | null;
}

export interface PartsReleaseList {
  items: PartsRelease[];
}

export interface FinanceExportQuotationRow {
  quotation_id: string;
  number: string | null;
  ticket_id: string;
  ticket_code: string | null;
  centre_id: string;
  centre_name: string | null;
  customer_gstin: string | null;
  centre_gstin: string | null;
  place_of_supply_state_code: string | null;
  status: string;
  currency: string;
  version: number;
  subtotal_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  tax_paise: number;
  total_paise: number;
  issued_at: string | null;
  created_at: string;
}

export interface FinanceExportPurchaseOrderRow {
  po_id: string;
  po_number: string;
  quotation_id: string;
  quotation_number: string | null;
  ticket_id: string;
  centre_id: string;
  centre_name: string | null;
  gstin: string | null;
  status: string;
  value_paise: number;
  quotation_total_paise: number;
  mismatch_paise: number;
  po_date: string | null;
  approved_at: string | null;
}

export interface FinanceExportReleaseRow {
  release_id: string;
  quotation_id: string;
  quotation_number: string | null;
  purchase_order_id: string | null;
  po_number: string | null;
  quotation_line_id: string;
  ticket_id: string;
  material_id: string;
  material_code: string | null;
  quantity: number;
  status: string;
  exception_type: string | null;
  reversal_of_id: string | null;
  released_at: string;
}

export interface FinanceExportCounts {
  quotations: number;
  purchase_orders: number;
  parts_releases: number;
}

export interface FinanceExport {
  from_date: string | null;
  to_date: string | null;
  generated_at: string;
  quotations: FinanceExportQuotationRow[];
  purchase_orders: FinanceExportPurchaseOrderRow[];
  parts_releases: FinanceExportReleaseRow[];
  counts: FinanceExportCounts;
}

export interface ApprovalInboxItem {
  id: string;
  entity_type: string;
  entity_id: string;
  entity_status: string;
  batch: number;
  sequence_no: number;
  approver_role: string;
  delegated_by: string | null;
  ticket_id: string | null;
  ticket_code: string | null;
  centre_name: string | null;
  quotation_id?: string | null;
  quotation_number: string | null;
  quotation_total_paise: number | null;
  po_id?: string | null;
  po_number: string | null;
  po_value_paise: number | null;
  po_mismatch_paise: number | null;
  exception_reason?: string | null;
  created_at: string;
}

export interface ApprovalRecentlyDecided {
  id: string;
  entity_type: string;
  entity_id: string;
  quotation_id: string | null;
  po_id: string | null;
  quotation_number: string | null;
  po_number: string | null;
  centre_name: string | null;
  ticket_code: string | null;
  status: string;
  reason: string | null;
  decided_at: string | null;
}

export interface ApprovalInboxList {
  items: ApprovalInboxItem[];
  next_cursor: string | null;
  actionable_count?: number;
  recently_decided?: ApprovalRecentlyDecided[];
}

export interface CommercialOutboxTypeCount {
  event_type: string;
  pending: number;
  published: number;
  failed: number;
  oldest_pending_at: string | null;
}

export interface CommercialOutboxReport {
  generated_at: string;
  events_enabled: boolean;
  pending_total: number;
  published_total: number;
  failed_total: number;
  oldest_pending_at: string | null;
  oldest_pending_age_seconds: number | null;
  types: CommercialOutboxTypeCount[];
}

export interface ServiceReport {
  id: string;
  report_number: string;
  ticket_id: string;
  version: number;
  status: string;
  pdf_status: string;
  pdf_template_version: string | null;
  pdf_generated_at: string | null;
  signed_uploaded_at: string | null;
  generated_at: string;
  created_at: string;
}

export interface StockLocation {
  id: string;
  code: string;
  name: string;
  kind: string;
  active: boolean;
  user_id: string | null;
  warehouse_location_id: string | null;
  user_name?: string | null;
  warehouse_location_code?: string | null;
  warehouse_location_name?: string | null;
}

export interface StockLocationList {
  items: StockLocation[];
}

export interface Availability {
  material_id: string;
  material_code: string;
  material_name: string;
  part_number: string | null;
  category: string | null;
  unit: string;
  location_id: string | null;
  location_code: string;
  location_name: string;
  location_kind: string | null;
  location_active: boolean | null;
  on_hand: number;
  proposed: number;
  held: number;
  available: number;
  new_quantity: number;
  used_collected_quantity: number;
  last_activity_at: string | null;
  effective_minimum: number | null;
  stock_status: StockStatus;
  // MW-08/DEC-03: effective minimum source, reorder quantity and pending
  // incoming (not counted in available until approved).
  minimum_level?: number | null;
  minimum_source?: "material" | "location" | "none";
  reorder_quantity?: number;
  incoming_pending?: number;
  // MW-07: on-hand below zero is an audited exception state.
  negative_exception?: boolean;
  // MW-19: dispatched transfer quantities not yet received/cancelled.
  incoming_in_transit?: number;
  outgoing_in_transit?: number;
}

export type StockStatus =
  | "out_of_stock"
  | "below_minimum"
  | "in_stock"
  | "no_minimum_set";

export interface AvailabilityList {
  items: Availability[];
  view: string | null;
  next_cursor: string | null;
  // MW-15: honest projection status from the last drift check within TTL.
  projection_status?: "in_sync" | "stale" | "unknown";
  projection_checked_at?: string | null;
}

// MW-15 / DEC-07: projection drift status + admin-only repair.
export interface ProjectionDriftField {
  field: string;
  balance: number;
  ledger: number;
  difference: number;
}

export interface ProjectionDriftItem {
  material_id: string;
  material_code: string | null;
  location_id: string | null;
  location_code: string | null;
  balance_on_hand: number;
  ledger_on_hand: number;
  balance_proposed: number;
  ledger_proposed: number;
  balance_new_quantity: number;
  ledger_new_quantity: number;
  balance_used_quantity: number;
  ledger_used_quantity: number;
  difference: number;
  fields: ProjectionDriftField[];
}

export interface ProjectionStatus {
  checked_at: string;
  in_sync: boolean;
  projection_status: "in_sync" | "stale";
  checked_materials: number;
  checked_pairs: number;
  drift_count: number;
  drift_version: string;
  items: ProjectionDriftItem[];
  next_offset: number | null;
}

export interface ProjectionRepairScope {
  material_id: string | null;
  location_id: string | null;
  scope_key: string;
}

export interface ProjectionRepair {
  repaired: boolean;
  checked_at: string;
  scope: ProjectionRepairScope;
  reason: string;
  before_drift_count: number;
  after_drift_count: number;
  corrected_balances: number;
  recomputed_balances: number;
  ledger_changed: boolean;
  before: ProjectionDriftItem[];
  after: ProjectionDriftItem[];
  drift_version_after: string;
}

// MW-08: per-location minimum overrides (location override > material global).
export interface MaterialLocationMinimum {
  location_id: string;
  location_code: string;
  location_name: string;
  location_kind: string;
  location_active: boolean;
  minimum_level: number | null;
}

export interface MaterialLocationMinimumList {
  items: MaterialLocationMinimum[];
}

export interface StockSummary {
  below_minimum: number;
  out_of_stock: number;
  low_stock: number;
  in_stock: number;
  no_minimum_set: number;
  reorder_total: number;
}

// Material master summary used by pickers that only need identity, not
// availability/pricing (e.g. the holds create form).
export interface MaterialSummary {
  id: string;
  code: string;
  name: string;
  unit: string;
  active: boolean;
  default_stock_location?: string | null;
  default_location_id?: string | null;
  category?: string | null;
  part_number?: string | null;
  barcode?: string | null;
  serialised?: boolean;
  chargeable?: boolean;
  price_visible?: boolean;
  cost_visible?: boolean;
}

export interface MaterialSummaryList {
  items: MaterialSummary[];
}

// Admin material master row (MaterialOut). `default_stock_location` is the
// derived code for display; writes use `default_location_id`.
export interface MaterialMaster {
  id: string;
  code: string;
  name: string;
  description: string | null;
  unit: string;
  active: boolean;
  default_stock_location: string | null;
  default_location_id: string | null;
  category: string | null;
  // MW-04/MW-05: chargeable is explicit; pricing and cost/valuation are masked
  // to null for roles without PRICE_ROLES / COST_ROLES access.
  chargeable: boolean;
  unit_price_minor: number | null;
  cost_price_minor: number | null;
  stock_value_minor: number | null;
  hsn_sac: string | null;
  gst_rate_bp: number | null;
  price_visible: boolean;
  cost_visible: boolean;
  part_number: string | null;
  barcode: string | null;
  minimum_level: number | null;
  serialised: boolean;
  has_image: boolean;
}

export interface MaterialMasterList {
  items: MaterialMaster[];
  next_cursor?: string | null;
  /** MDA-143: total materials matching q/include_inactive across all pages. */
  total_count?: number | null;
}

// US-004/US-MM-12: a reservation that reduces availability but never on-hand.
export interface InventoryHold {
  id: string;
  material_id: string;
  material_code: string | null;
  location_id: string;
  location_code: string | null;
  quantity: number;
  source_type: string;
  source_id: string | null;
  status: string;
  expires_at: string | null;
  created_by: string;
  created_at: string;
  released_at: string | null;
  release_reason: string | null;
}

export interface InventoryHoldList {
  items: InventoryHold[];
}

// MW-16 / DEC-08: per-user notification inbox + admin delivery monitor.
export interface NotificationEntityLink {
  entity: "transaction" | "ticket" | "material";
  entity_id: string;
  href: string;
  label: string;
}

export interface NotificationInboxItem {
  id: string;
  template_key: string;
  event: string | null;
  created_at: string;
  read_at: string | null;
  dismissed_at: string | null;
  unread: boolean;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  entity_links: NotificationEntityLink[];
  transaction_id: string | null;
  ticket_id: string | null;
  material_id: string | null;
  current_status: string | null;
}

export interface NotificationInboxList {
  items: NotificationInboxItem[];
  next_cursor: string | null;
  unread_count: number;
}

export interface NotificationUnreadCount {
  unread_count: number;
  count: number;
}

export interface NotificationOutboxItem {
  id: string;
  template_key: string;
  event: string | null;
  status: string;
  attempts: number;
  next_attempt_at: string | null;
  channel: string | null;
  provider: string | null;
  last_error_code: string | null;
  created_at: string;
  sent_at: string | null;
  recipient_user_id: string | null;
  recipient_name: string | null;
  recipient_phone_masked: string | null;
}

export interface NotificationOutboxSummary {
  generated_at: string;
  total: number;
  pending: number;
  sent: number;
  failed: number;
  oldest_pending_at: string | null;
  oldest_pending_age_seconds: number | null;
  freshness_slo_seconds: number;
  freshness_slo_breached: boolean;
}

export interface NotificationOutboxList {
  items: NotificationOutboxItem[];
  next_cursor: string | null;
  summary?: NotificationOutboxSummary | null;
}

// MW-20 / DEC-01: cycle count sessions, lines and variance proposals.
export interface StockCountScope {
  type: "all" | "category" | "materials";
  category: string | null;
  material_ids: string[];
}

export interface StockCountLine {
  id: string;
  session_id: string;
  line_no: number;
  material_id: string;
  material_code: string | null;
  material_name: string | null;
  material_barcode: string | null;
  material_part_number: string | null;
  condition: "new" | "used";
  unit: string;
  counted: boolean;
  expected_quantity: number | null;
  expected_on_hand: number | null;
  counted_quantity: number | null;
  variance_quantity: number | null;
  status: "not_counted" | "counted" | "match" | "variance";
  adjustment_transaction_id: string | null;
  adjustment_status: string | null;
  last_counted_by: string | null;
  last_counted_by_name: string | null;
  last_counted_at: string | null;
}

export interface StockCountSession {
  id: string;
  code: string;
  location_id: string;
  location_code: string | null;
  location_name: string | null;
  scope: StockCountScope;
  blind_count: boolean;
  status:
    | "draft"
    | "in_progress"
    | "submitted"
    | "closed"
    | "closed_with_rejections"
    | "cancelled";
  note: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  started_at: string | null;
  snapshot_at: string | null;
  submitted_by: string | null;
  submitted_by_name: string | null;
  submitted_at: string | null;
  closed_by: string | null;
  closed_by_name: string | null;
  closed_at: string | null;
  admin_closed_by: string | null;
  admin_closed_by_name: string | null;
  admin_closed_at: string | null;
  admin_close_reason: string | null;
  cancelled_by: string | null;
  cancelled_by_name: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  previous_count_id: string | null;
  // MDA-241: false when no other active inventory approver exists for the
  // acting user (pre-submit warning).
  other_approver_available: boolean;
  line_count: number;
  counted_line_count: number;
  match_count: number;
  variance_count: number;
  adjustment_count: number;
  pending_adjustment_count: number;
  approved_adjustment_count: number;
  rejected_adjustment_count: number;
  // MDA-222: populated by the refresh action response only.
  cleared_line_ids?: string[];
  cleared_counted_line_count?: number;
  lines: StockCountLine[];
}

export interface StockCountSessionList {
  items: StockCountSession[];
  next_cursor: string | null;
}

export interface StockCountPreview {
  location_id: string;
  location_code: string | null;
  location_name: string | null;
  scope: StockCountScope;
  material_count: number;
  line_count: number;
}
