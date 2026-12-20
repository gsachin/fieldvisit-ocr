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

export interface ChangeRequest {
  id: string;
  centre_id: string | null;
  kind: "create" | "update" | "merge";
  status: "pending" | "approved" | "rejected" | "returned";
  previous_values: { centre?: CentreValues; address?: AddressValues } | null;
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
}

export interface ChangeRequestList {
  items: ChangeRequest[];
  next_cursor: string | null;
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
  status: string;
  version: number;
  latitude: number | null;
  longitude: number | null;
  address: CentreAddress;
  approved_at: string;
}

export interface CentreList {
  items: Centre[];
  next_cursor: string | null;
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
  model_reviewed_at: string | null;
  created_at: string;
}

export interface EquipmentList {
  items: Equipment[];
  next_cursor: string | null;
}

export interface ServiceType {
  id: string;
  code: string;
  label: string;
  active: boolean;
  requires_approval: boolean;
  checklist: string[];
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

export interface AdminConfig {
  mandatory_centre_fields: string[];
  notification_template_keys: string[];
  runtime_editable: boolean;
  source: string;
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

export interface VisitReportPage {
  items: VisitReportRow[];
  next_cursor: string | null;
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
}

export interface MaterialReportPage {
  items: MaterialReportRow[];
  next_cursor: string | null;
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
  evidence_attachment_id: string | null;
  status: string;
  submitted_by: string;
  submitted_by_name: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  stock_location: string | null;
  created_at: string;
}

export interface MaterialTransactionList {
  items: MaterialTransaction[];
  next_cursor: string | null;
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
}

export interface InventoryBalanceList {
  items: InventoryBalance[];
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
  total_paise: number;
  tax_paise: number;
  pdf_status: string;
  version: number;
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
  quotation_number: string | null;
  quotation_total_paise: number | null;
  po_number: string | null;
  po_value_paise: number | null;
  po_mismatch_paise: number | null;
  created_at: string;
}

export interface ApprovalInboxList {
  items: ApprovalInboxItem[];
  next_cursor: string | null;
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
  // MW-05: null when the signed-in role may not see commercial pricing.
  unit_price_minor: number | null;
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
