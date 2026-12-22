# Materials and Inventory — Functional Workflows

This guide explains MW-01 through MW-20 in plain English for product and operations readers. Each Mermaid diagram separates the **current behaviour found in the reviewed repository** from the **target workflow in the issue specification**. A target path is not a claim that the feature is already available.

## Evidence approach

- The issue pack and master specification define the proposed product behaviour.
- “Current” statements are limited to the implementation evidence cited under that issue; they describe the reviewed repository, not a live production check.
- When a requested workflow is not implemented, the diagram says so rather than drawing it as an existing capability.
- Links to the issue document are the source for its requirements and acceptance details. Code links identify relevant implementation evidence, not proof that the proposed target has been built.

## MW-01 — Record opening stock or correct a stock count

**In simple English:** Staff need a way to enter the stock already on hand when starting the system, or correct a count later. Opening stock is a one-time starting balance at a location. A correction is submitted for another authorised person to approve, so one person cannot make and approve their own correction.

**Current reviewed behaviour:** The Inventory page can show stock balances, a movement ledger, and proposed ticket movements. The reviewed transaction types do not include `opening`, and the reviewed API exposes transaction listing, detail and decision routes, but no standalone stock-entry route. The issue specification says there is no dashboard stock-entry form.

**Target behaviour:** An authorised user chooses an active material and location, then records either opening stock or an adjustment. Opening stock posts directly once for that material/location. An adjustment waits for approval by a different inventory-authorised user. Approved movements update the ledger and balance.

```mermaid
flowchart TD
    U["Inventory staff"] --> I["Open Inventory"]
    I --> C{"Current reviewed app"}
    C -->|View stock| V["See balances and movement ledger"]
    C -->|Enter opening stock or adjustment| M["No standalone stock-entry form or create route"]
    M --> T["Current movement creation is through a ticket"]

    U --> F["Target: Record stock movement"]
    F --> A["Choose active material, location, quantity and reason"]
    A --> K{"Movement type"}
    K -->|Opening stock| O["Check no earlier approved non-opening movement at that location"]
    O -->|Eligible| OP["Post opening movement and update balance"]
    O -->|Already stocked| X["Block opening; use an adjustment or later receipt workflow"]
    K -->|Adjustment| P["Submit proposed adjustment"]
    P --> R["Different inventory-authorised user reviews it"]
    R -->|Approve| AP["Post movement and update balance"]
    R -->|Reject| RJ["Mark rejected; do not apply the proposed stock change"]
```

**Target behaviour Comment :** An authorised user can create indent form where this user should able to fill the material details  like name, model, manufacture, material category like X-Ray Accessories, Chemicals, Radiology Agents, Consumable Chemicals from combobox. This will come from material category master table created by system admin user, ials along with quantities and the a tickt in web application for chooses an active material and location, then records either opening stock or an adjustment. Opening stock posts directly once for that material/location. An adjustment waits for approval by a different inventory-authorised user. Approved movements update the ledger and balance.

**Evidence:** [MW-01 issue specification](./MW-01_opening_stock_receipt_adjustment_workflow_v1.0.md); current movement types in [enums.py](../../../../backend/app/db/models/enums.py), transaction read/decision routes in [inventory.py](../../../../backend/app/api/v1/inventory.py), and the dashboard Inventory page in [page.tsx](<../../../../dashboard/app/(app)/inventory/page.tsx>). The opening-stock eligibility, direct-post and second-person approval rules above are target requirements from MW-01 and DEC-01, not current features.

## MW-02 — Ask for a customer release only for billable use

**In simple English:** Today, a part with a price can be blocked until a quotation/PO release exists—even when staff are recording damage, a return, or a stock correction. The proposed rule is narrower: require the release only when a chargeable part is being used or replaced on a customer-billable ticket.

**Current reviewed behaviour:** The reviewed service checks whether the material has a positive unit price before it checks for an approved release. The issue specification says that this gate currently applies regardless of movement type or ticket billability.

**Target behaviour:** Work out the movement type, whether the material is chargeable, and the ticket billing mode. Only chargeable `used` or `replaced` movements on a customer-billable ticket need a matching approved release. Damage, adjustment, opening stock, receipt, return and transfer do not need a customer release.

```mermaid
flowchart TD
    U["User records a material movement"] --> C{"Current reviewed service"}
    C --> P{"Material unit price is above zero?"}
    P -->|No| N["No commercial-release check"]
    P -->|Yes| R{"Approved release covers this ticket and material?"}
    R -->|No| B["Block with COMMERCIAL_RELEASE_REQUIRED"]
    R -->|Yes| S["Continue to movement validation"]
    S --> T["Current check applies regardless of movement type"]

    U --> D["Target: classify movement and ticket billing context"]
    D --> G{"Used or replaced, chargeable material, customer-billable ticket?"}
    G -->|Yes| RR{"Approved release covers ticket and material, net of reversals?"}
    RR -->|No| BB["Block use; direct user to record the release"]
    RR -->|Yes| OK["Continue with the movement"]
    G -->|No| FREE["Continue without a customer-release requirement"]
    FREE --> NOB["Includes damage, adjustment, opening, receipt, return and transfer"]
```

**Evidence:** [MW-02 issue specification](./MW-02_priced_material_release_gate_receipts_v1.0.md) defines current and target rules. The current price-based check and `COMMERCIAL_RELEASE_REQUIRED` error are in [inventory.py](../../../../backend/app/services/inventory.py). `chargeable` and ticket billing mode are specified dependencies/target fields in MW-02; this section does not claim they are implemented.

## MW-03 — Show new materials even when stock is zero

**In simple English:** A new material should not disappear from stock screens just because nobody has recorded stock for it yet. The user should see a clear zero-stock line and know whether a location must be set before stock can be recorded.

**Current reviewed behaviour:** The MW-03 issue document describes a missing zero-stock view, but that “current implementation” description is stale against the checked checkout. The backend now builds zero-stock rows for active materials at their active default location without writing a balance row. Materials with no default location are shown as “Unassigned” in the balances summary, and the dashboard displays stock status. The material detail page can direct a user to set a default location; the “Record opening stock” control shown there is disabled, so the complete stock-entry path still depends on MW-01.

**Target behaviour:** Keep zero stock visible without creating fake balance records. Give users a working next step: set a default location if needed, then record opening stock through the MW-01 workflow.

```mermaid
flowchart TD
    U["User creates a material"] --> DB["Save material master"]
    DB --> NO["No balance record is written just for creation"]
    NO --> Q{"Current reviewed read model"}
    Q -->|Active default location exists| Z["Add a read-side zero-stock row"]
    Q -->|No default location| UA["Show Unassigned in stock-on-hand summary"]
    Z --> UI["Dashboard shows the material and zero stock"]
    UA --> UI
    UI --> ACT{"Can the user record opening stock now?"}
    ACT -->|Current reviewed dashboard| DIS["Opening-stock control is disabled; MW-01 entry workflow is missing"]
    ACT -->|Target when MW-01 is available| LOC{"Default location set?"}
    LOC -->|No| SET["Set a default location"]
    SET --> FORM["Open Record opening stock"]
    LOC -->|Yes| FORM
    FORM --> POST["Record opening stock; existing zero row becomes a stocked row"]
```

**Evidence:** [MW-03 issue specification](./MW-03_zero_stock_visibility_new_material_v1.0.md) contains the target design, but its “Existing implementation” section is not current for the checked checkout. Zero rows are implemented in [inventory.py](../../../../backend/app/services/inventory.py) (`balances` and `availability`); the dashboard shows them in [page.tsx](<../../../../dashboard/app/(app)/inventory/page.tsx>) and [materials/page.tsx](<../../../../dashboard/app/(app)/inventory/materials/page.tsx>). The disabled action and location prompt are in [materials/[id]/page.tsx](<../../../../dashboard/app/(app)/inventory/materials/[id]/page.tsx>). The stock-entry dependency is specified in [MW-01](./MW-01_opening_stock_receipt_adjustment_workflow_v1.0.md).

## MW-04 — Maintain complete material pricing and tax details

**In simple English:** A material record needs more than a name and stock details. The target form should let the right people mark whether a part can be charged to a customer, enter its sale and cost prices, and enter GST in familiar rupee/percentage formats. This helps the team avoid guessing what a zero price means and supports stock valuation.

**Current reviewed behaviour:** The backend stores sale price in paise and GST in basis points. The dashboard material create/edit action does not send sale price; the form has GST and HSN/SAC fields, and material detail can display sale price/GST to roles permitted to see them. The reviewed model does not have the proposed explicit `chargeable` or `cost_price_minor` fields.

**Target behaviour:** Master-data/system admins maintain chargeable status, sale price, cost price and GST with validation and human-friendly formatting. Inventory users can maintain stock fields but must not edit commercial details; cost is limited to the specified cost roles. Saving a material should leave no ambiguity about missing cost versus a zero cost.

```mermaid
flowchart TD
    U["Authorised user opens Add or Edit material"]
    U --> C{"Current reviewed form"}
    C -->|Stock and identity fields| SAVE["Save material"]
    C -->|Commercial details| MISS["No sale-price, chargeable or cost input"]
    MISS --> GST["GST and HSN/SAC fields are available"]
    SAVE --> API["Backend stores supported material fields"]
    API --> DETAIL["Permitted roles can see sale price and GST on detail"]

    U --> T["Target form: enter material details"]
    T --> ROLE{"User's role"}
    ROLE -->|Master-data or system admin| COMM["Set chargeable, sale price, cost price, GST and HSN/SAC"]
    ROLE -->|Inventory user| STOCK["Edit stock fields; commercial fields read-only; cost hidden"]
    COMM --> VALID["Validate values and chargeable/price rules"]
    STOCK --> VALID
    VALID -->|Valid| TS["Save and show formatted values to permitted roles"]
    VALID -->|Invalid| ERR["Explain the field error and keep entered values"]
```

**Evidence:** [MW-04 issue specification](./MW-04_sale_price_missing_materials_form_v1.0.md) defines the intended fields and permission rules. Current form submission is in [actions.ts](<../../../../dashboard/app/(app)/inventory/materials/actions.ts>), fields are in [MaterialFormFields.tsx](../../../../dashboard/components/MaterialFormFields.tsx), backend storage/schema is in [inventory.py](../../../../backend/app/services/inventory.py), [inventory.py](../../../../backend/app/api_schemas/inventory.py) and [inventory.py](../../../../backend/app/db/models/inventory.py), and role-aware price display is in [materials/[id]/page.tsx](<../../../../dashboard/app/(app)/inventory/materials/[id]/page.tsx>). `chargeable` and `cost_price_minor` remain target requirements in MW-04, not fields present in the reviewed model.

## MW-05 — Show material prices only to permitted roles

**In simple English:** A material’s sale price and GST should be returned only to roles allowed to see them. Hiding a number on the screen is not enough; the API response must also hide it. Requests made through the dashboard service must still be checked as the signed-in person, not treated as an all-powerful service user.

**Current reviewed behaviour:** The MW-05 issue document describes a pricing leak, but the checked checkout contains a shared visibility helper. The material list and barcode routes resolve the actor, compute role visibility and apply the mask. A role-matrix test covers user JWT, service-key actor and workload actor requests for list and barcode, and tests mutation responses too. The proposed cost field is not in the reviewed Material model; the helper masks cost keys if present.

**Target behaviour:** Use the same role check for every response containing material pricing. Permitted price roles see sale price/GST; other roles receive null values and visibility flags. Cost/valuation remains limited to master-data/system-admin roles when those values exist.

```mermaid
flowchart TD
    U["User or dashboard BFF requests material data"] --> ID["Resolve the acting user"]
    ID --> ROLE{"Check the user's roles"}
    ROLE -->|Reporting manager, inventory user, master-data admin or system admin| PRICE["Return sale price and GST with price_visible=true"]
    ROLE -->|Other roles| MASK["Return null sale price/GST with price_visible=false"]
    PRICE --> COST{"Cost or valuation field is present?"}
    MASK --> COST
    COST -->|Yes, master-data or system admin| SHOWC["Return cost with cost_visible=true"]
    COST -->|Yes, any other role| HIDEC["Mask cost and set cost_visible=false"]
    COST -->|No cost field exists| NOFIELD["No cost value to display yet"]
    SHOWC --> RESP["Return the role-appropriate material response"]
    HIDEC --> RESP
    NOFIELD --> RESP
```

**Evidence:** [MW-05 issue specification](./MW-05_pricing_leak_materials_list_api_v1.0.md) is the intended policy source, but its “Existing implementation” section is stale for the checked checkout. The current material list and barcode routes are in [inventory.py](../../../../backend/app/api/v1/inventory.py); role resolution and masking are in [inventory.py](../../../../backend/app/services/inventory.py). [test_mw05_pricing_visibility.py](../../../../backend/tests/test_mw05_pricing_visibility.py) exercises the role and identity-mode matrix. Cost visibility is prepared in the helper, but the `cost_price_minor` field itself is still a MW-04 target.

## MW-06 — Give the right roles access and remove dead menu links

**In simple English:** People should only see menu links they can open. Inventory users need to manage stock details for materials, while only master-data and system admins can change commercial fields. The same role rule must protect both the page and the save action.

**Current reviewed behaviour:** The canonical Materials pages are under `/inventory/materials`. Their pages and server actions allow `inventory_user`, `master_data_admin` and `system_admin`. Dashboard navigation uses those same role sets, and backend material mutations require inventory permission and reject unauthorized commercial-field changes. The issue specification’s original mismatch/dead-link description is therefore stale for these behaviours. The checked app has no `/admin/materials` route or redirect reference, so the proposed legacy-bookmark redirect is not evidenced.

**Target behaviour:** Keep the page, action, backend and navigation access rules aligned. Inventory users can edit stock fields but not commercial fields. Old `/admin/materials` bookmarks should reach the canonical route if a redirect is added as specified.

```mermaid
flowchart TD
    U["User signs in"] --> NAV["Build menu from the user's roles"]
    NAV -->|Inventory role| LINK["Show Inventory and Materials links"]
    NAV -->|No inventory role| HIDE["Do not show Materials or Inventory links"]
    LINK --> PAGE["Open /inventory/materials"]
    PAGE --> GUARD{"Page and action role checks"}
    GUARD -->|Inventory user, master-data admin or system admin| FORM["Use material page and permitted actions"]
    GUARD -->|Other role| DENY["Send user to no-access page"]
    FORM --> FIELD{"Editing commercial fields?"}
    FIELD -->|Inventory user| BLOCK["Keep fields read-only/omit them; backend rejects crafted changes"]
    FIELD -->|Master-data or system admin| SAVE["Backend accepts permitted change"]
    OLD["Target: open old /admin/materials bookmark"] --> REDIR["Redirect to /inventory/materials"]
```

**Evidence:** [MW-06 issue specification](./MW-06_role_mismatch_dead_navigation_v1.0.md) defines the final role and route policy. Current role sets and menu filtering are in [access.ts](../../../../dashboard/domain/access.ts); Materials pages and actions use role checks in [page.tsx](<../../../../dashboard/app/(app)/inventory/materials/page.tsx>) and [actions.ts](<../../../../dashboard/app/(app)/inventory/materials/actions.ts>); backend role and field checks are in [inventory.py](../../../../backend/app/api/v1/inventory.py) and [inventory.py](../../../../backend/app/services/inventory.py). No `/admin/materials` redirect was found in the checked dashboard route tree.

## MW-07 — Handle negative-stock approvals safely

**In simple English:** Approving some movements could make the recorded quantity go below zero. The server already blocks that by default and supports an audited override for permitted roles, but the dashboard does not offer the override. The approval screen also needs to show the stock impact and stop someone approving their own proposal.

**Current reviewed behaviour:** The backend checks projected stock when an approver decides. If the movement would make stock negative, the request is blocked unless an authorised request includes `allow_negative` and a non-blank reason; an approved override is written to the audit log. The dashboard form sends only approve/reject and an optional note, so the user has no override controls or stock-impact preview. The reviewed service has no self-approval check, and the schema does not enforce the proposed 10-character minimum reason.

**Target behaviour:** Show current and projected stock before the decision. A submitter cannot approve their own movement. If projected stock is negative, only an override-authorised user may choose to proceed and must enter a 10–500 character reason; other users get clear recovery options such as correcting the quantity or recording stock.

```mermaid
flowchart TD
    U["Approver opens a proposed movement"]
    U --> C{"Current dashboard"}
    C --> FORM["Approve or reject with optional note"]
    FORM --> SERVER["Server checks role and projected stock"]
    SERVER -->|Projection is not negative| APPLY["Approve and apply stock change"]
    SERVER -->|Projection is negative| BLOCK["Block unless request includes an authorised override and reason"]
    BLOCK --> UI["Dashboard has no override fields or impact preview"]
    UI --> DEAD["User cannot complete the override from this screen"]
    SERVER -->|Authorised API override with reason| AUDIT["Approve; record override reason and projected balance in audit"]

    U --> T["Target decision screen shows projected stock"]
    T --> SELF{"Did this user submit the movement?"}
    SELF -->|Yes| STOP["Block self-approval; offer withdrawal/rejection with reason"]
    SELF -->|No| NEG{"Would approval make stock negative?"}
    NEG -->|No| OK["Approve and update stock"]
    NEG -->|Yes, user cannot override| RECOVER["Explain why; offer quantity correction, opening stock or rejection"]
    NEG -->|Yes, override-authorised user| REASON["Require confirmation and 10–500 character reason"]
    REASON -->|Valid| OV["Approve with audited override"]
    REASON -->|Missing or too short| ERR["Show validation; do not approve"]
```

**Evidence:** [MW-07 issue specification](./MW-07_negative_stock_override_dashboard_v1.0.md) defines the target workflow. Current role checks and override request fields are in [inventory.py](../../../../backend/app/api/v1/inventory.py) and [inventory.py](../../../../backend/app/api_schemas/inventory.py); projection, block and audit are in [inventory.py](../../../../backend/app/services/inventory.py). The dashboard form in [MaterialDecisionForm.tsx](../../../../dashboard/components/MaterialDecisionForm.tsx) has no override inputs. The no-self-approval and minimum-reason rules are target requirements, not current enforcement.

## MW-08 — Find materials that need replenishment

**In simple English:** A minimum level is the amount of stock the team wants to keep. The current system can compare available stock with a material-level minimum and show a status. The proposed improvement is to set different minimums for different locations and make replenishment needs easy to find, including a reorder quantity and optional alerts.

**Current reviewed behaviour:** There is one optional minimum level on the material. The backend calculates available stock per material/location and returns a stock status; the Locations page shows status and minimum. There is no per-location minimum table, reorder-quantity field, low-stock filter/count, or replenishment alert in the checked code. Current status calculation labels zero-or-negative available stock “out of stock” even if no minimum is configured.

**Target behaviour:** Use a location-specific minimum when set, otherwise use the material-level default. Calculate whether stock is out, below minimum, or sufficient, and show how many units are needed to reach the minimum. The target issue document says no threshold should be “No minimum set”; note that the master decision wording also describes out-of-stock when available is zero, so the precedence for zero stock with no threshold needs to be made consistent before implementation.

```mermaid
flowchart TD
    U["Inventory user opens stock availability"]
    U --> C["Current: read material minimum and location stock"]
    C --> AV["Calculate available = on hand less pending outgoing and holds"]
    AV --> ST{"Current stock status"}
    ST -->|Available is zero or less| OUT["Show Out of stock"]
    ST -->|Positive stock and no minimum| NONE["Show No minimum set"]
    ST -->|Below material minimum| LOW["Show Below minimum"]
    ST -->|At or above minimum| OK["Show In stock"]
    OUT --> TABLE["Locations page shows status and minimum"]
    LOW --> TABLE
    NONE --> TABLE
    OK --> TABLE
    TABLE --> GAP["No per-location overrides, reorder quantity, low-stock filter/count or alert"]

    U --> T["Target: evaluate a material at each location"]
    T --> TH{"Location minimum set?"}
    TH -->|Yes| LMIN["Use location minimum"]
    TH -->|No| GMIN["Use material-level minimum, if set"]
    LMIN --> CALC["Compare available stock with effective minimum"]
    GMIN --> CALC
    CALC -->|No threshold| NS["Show No minimum set"]
    CALC -->|Zero stock with a threshold| TO["Show Out of stock and reorder amount"]
    CALC -->|Positive but below minimum| TB["Show Below minimum and shortfall"]
    CALC -->|At or above minimum| TI["Show In stock"]
    TO --> LIST["Filter and count replenishment needs; optional alert"]
    TB --> LIST
```

**Evidence:** [MW-08 issue specification](./MW-08_minimum_level_alerts_v1.0.md) and its cited DEC-03 define the proposed thresholds and labels. The current material-level field is in [inventory.py](../../../../backend/app/db/models/inventory.py); calculation and response fields are in [inventory.py](../../../../backend/app/services/inventory.py) and [inventory.py](../../../../backend/app/api_schemas/inventory.py); display is in [locations/page.tsx](<../../../../dashboard/app/(app)/inventory/locations/page.tsx>). No per-location minimum model or alert path was found in the checked backend/dashboard code.

## MW-09 — Protect material changes that could disrupt stock history

**In simple English:** Some material details affect how old stock records are understood. Changing the unit after stock exists, changing whether a part is serialised after movements exist, or deactivating a material with stock or pending work can create confusion. The system should block unsafe changes and explain what must be resolved first.

**Current reviewed behaviour:** The material update service can change the unit, serialised flag and active flag without the proposed stock/history checks. It also still accepts a legacy free-text default location and can create that location. Changing a default location already recomputes the balance projection. The dashboard uses a location picker but offers deactivate/reactivate without a confirmation step. The service does lock the material row during update, but the specified guard checks are not present.

**Target behaviour:** Before saving, check the material’s transactions, stock, holds and pending movements. Block changes that would make history unreliable, show the blocking items and a recovery step, and keep the checks and save together in one transaction. Use a selected location ID instead of silently creating locations from free text. Do not approve new movement for an inactive material.

```mermaid
flowchart TD
    U["Admin edits a material or chooses Deactivate"]
    U --> C["Current service loads and locks material"]
    C --> C1{"Change unit, serialised status or active status?"}
    C1 -->|Yes| SAVE["Current code saves the changed field without lifecycle checks"]
    C1 -->|No| LOC["Default-location change can recompute balances"]
    U --> FREE["Current API may accept a free-text default location"]
    FREE --> AUTO["Service may create a location from that text"]

    U --> T["Target: submit material change"]
    T --> CHECK["Check transactions, stock, holds and pending movements"]
    CHECK -->|Unit change with history| BU["Block; keep unit unchanged"]
    CHECK -->|Serialised change with stock, holds or pending work| BS["Block; explain what must be cleared"]
    CHECK -->|Deactivate with stock, holds or pending work| BD["Block and link to the blocking records"]
    CHECK -->|Safe change| SAVE2["Save and audit in the same transaction"]
    T --> LOC2["Choose default location from active-location list"]
    LOC2 --> SAVE2
    SAVE2 --> APPROVE{"Later: approve a movement for this material"}
    APPROVE -->|Material active| AOK["Continue decision checks"]
    APPROVE -->|Material inactive| ABL["Target: block approval; allow rejection/withdrawal"]
```

**Evidence:** [MW-09 issue specification](./MW-09_lifecycle_guardrails_material_edits_v1.0.md) defines the target guards. Current update behavior is in [inventory.py](../../../../backend/app/services/inventory.py), request fields are in [inventory.py](../../../../backend/app/api_schemas/inventory.py), the dashboard form is in [MaterialFormFields.tsx](../../../../dashboard/components/MaterialFormFields.tsx), and the status toggle is in [actions.ts](<../../../../dashboard/app/(app)/inventory/materials/actions.ts>). The lifecycle error codes and decision checks described as target are not present in the reviewed service.

## MW-10 — Notify approvers and show the true pending count

**In simple English:** When someone submits a stock movement for approval, the people who can approve it need to know it is waiting. The submitter should receive a confirmation, not the message meant for an approver. The dashboard should show the real number waiting, even if there are more than 100.

**Current reviewed behaviour:** When a ticket material movement is proposed, the notification outbox sends `material_pending_approval` to the submitter’s phone. The dashboard loads up to 100 proposed movements and uses the number loaded as its pending count. There is no separate pending-summary endpoint or Inventory navigation badge in the reviewed code.

**Target behaviour:** Send approval requests to active authorised approvers other than the submitter, with a special recipient set for override-required cases. Keep a server-counted badge and pending summary accurate regardless of the list page size. Notify the submitter separately that their proposal was received; phone delivery remains optional because the dashboard count is the canonical signal.

```mermaid
flowchart TD
    S["User submits a proposed movement"] --> C{"Current notification behaviour"}
    C --> OUT["Create material_pending_approval outbox row"]
    OUT --> PHONE["Send to submitter's phone"]
    S --> DASH["Dashboard loads proposed movements, limit 100"]
    DASH --> COUNT["Header count is the number loaded"]
    COUNT --> BAD["Count may not include items beyond the first 100"]
    C --> NO["No approver-specific routing or pending-summary endpoint"]

    S --> T["Target: identify eligible approvers"]
    T --> OV{"Would this need negative-stock override?"}
    OV -->|Yes| OVRS["Choose active override roles, excluding submitter"]
    OV -->|No| INV["Choose active inventory approvers, excluding submitter"]
    OVRS --> ROUTE["Send approval request to eligible approvers"]
    INV --> ROUTE
    ROUTE --> RECEIPT["Show separate submission receipt to submitter"]
    ROUTE --> API["Server counts all pending movements"]
    API --> BADGE["Show accurate count in Inventory and pending summary"]
    BADGE --> DEC["Approver opens and decides movement"]
    DEC --> UPDATE["Pending count decreases after decision"]
```

**Evidence:** [MW-10 issue specification](./MW-10_approval_notifications_dashboard_signal_v1.0.md) defines recipients, fallback, count and timing requirements. Current proposal notification is in [inventory.py](../../../../backend/app/services/inventory.py); the phone-based outbox model is in [control.py](../../../../backend/app/db/models/control.py); the dashboard’s `limit=100` fetch and displayed count are in [page.tsx](<../../../../dashboard/app/(app)/inventory/page.tsx>). No `pending-summary` route was found in the checked inventory API.

## MW-11 — Read the history of a material or movement

**In simple English:** The system records important changes, but users need a safe way to read those records from the material or movement they are looking at. A history should answer who did what and when, and show permitted before/after details. It must not expose price or cost to someone who is not allowed to see them.

**Current reviewed behaviour:** Backend services write audit records for material and inventory actions, but the reviewed API has no general audit-read endpoint. The dashboard material and movement detail pages do not show audit history. There is an equipment-history endpoint, but it is a different history view and does not provide the MW-11 material/movement audit workflow.

**Target behaviour:** Add a read-only, role-checked audit API and show a paginated history on Material detail and Movement detail. Mask price/cost values according to the same permissions used elsewhere. Do not add or change stock movements from the history screen; movement entry is handled by other issues.

```mermaid
flowchart TD
    ACT["User creates or changes a material/movement"] --> WRITE["Current service writes an audit row"]
    WRITE --> STORED["Audit record contains actor, action, time and change data"]
    STORED --> READ{"Current app: can user view this history?"}
    READ -->|Material or movement detail| NO["No MW-11 history section"]
    NO --> GAP["User cannot inspect who changed it from that screen"]
    READ -->|Separate equipment history| OTHER["Shows equipment/ticket history, not material audit history"]

    ACT --> T["Target: open Material or Movement history"]
    T --> API["Read paginated audit events for this entity"]
    API --> ROLE{"Check user's role and data scope"}
    ROLE -->|Not permitted| DENY["Deny the audit read"]
    ROLE -->|Permitted| MASK["Mask restricted price/cost fields"]
    MASK --> VIEW["Show time, actor, plain-English action and permitted before/after"]
    VIEW --> LINK["Offer links to related movement or ticket"]
    VIEW --> RO["History remains read-only"]
```

**Evidence:** [MW-11 issue specification](./MW-11_audit_read_api_history_tab_v1.0.md) defines the target API and history panels. Audit writes are added by [audit.py](../../../../backend/app/services/audit.py) and stored in [control.py](../../../../backend/app/db/models/control.py). The reviewed inventory routes are registered in [__init__.py](../../../../backend/app/api/v1/__init__.py); the only matching history route found is equipment history in [masters.py](../../../../backend/app/api/v1/masters.py). No material/movement audit-read route or history panel was found in the checked code.

## MW-12 — Load many materials and opening balances from files

**In simple English:** Entering a large starting inventory one item at a time takes too long and risks mistakes. The proposed import lets an authorised admin upload a template, see all errors before anything changes, and only apply the complete file when every row is valid.

**Current reviewed behaviour:** The issue specification reports no bulk materials/opening-stock import API or dashboard page. No import router or import page was found in the checked backend/dashboard paths. Materials and opening stock therefore have no bulk-import flow in the reviewed app; opening-stock entry itself is a separate MW-01 requirement.

**Target behaviour:** An authorised master-data or system admin downloads the correct CSV template, uploads a file, and reviews a dry-run. Errors are shown with row/column details and a downloadable error file. If there are errors, nothing is applied. If all rows pass, one explicit confirmation applies the batch atomically, safely handling retries and producing a result report.

```mermaid
flowchart TD
    U["Admin needs to load many materials or opening balances"]
    U --> C{"Current reviewed app"}
    C --> NO["No bulk-import screen or API"]
    NO --> MAN["No supported bulk-import workflow; MW-01 stock entry is also a dependency"]

    U --> T["Target: open Import as master-data or system admin"]
    T --> DATA{"Choose CSV dataset"}
    DATA -->|Materials and prices| TMPL["Download materials template"]
    DATA -->|Opening stock| OT["Download opening-stock template"]
    TMPL --> UP["Upload CSV"]
    OT --> UP
    UP --> DRY["Server validates every row without applying business data"]
    DRY --> ERR{"Any row errors?"}
    ERR -->|Yes| FIX["Show errors and downloadable error file"]
    FIX --> REUP["Fix file and upload a new dry-run"]
    REUP --> DRY
    ERR -->|No| CONF["Show counts and consequences; admin confirms"]
    CONF --> APPLY["Apply all rows in one transaction with retry protection"]
    APPLY --> RESULT["Show result summary, downloadable report and links to Materials/Inventory"]
```

**Evidence:** [MW-12 issue specification](./MW-12_bulk_materials_opening_stock_import_v1.0.md) defines CSV fields, validation, atomicity and result reporting. The currently registered API routers are listed in [__init__.py](../../../../backend/app/api/v1/__init__.py); no import router/page was found in the checked route trees. Import is an enhancement and its target depends on MW-01 and MW-09; this diagram does not imply the upload or apply path exists.

## MW-13 — Check the signed-in person behind dashboard requests

**In simple English:** The dashboard uses a trusted connection to talk to the backend, but that connection must not automatically give the user extra permissions. For every user-facing request, the backend must identify the actual signed-in person, check their active account and roles, and limit data to what that person may access.

**Current reviewed behaviour:** The MW-13 issue document describes a service-identity authorization gap. In the checked checkout, the backend has an actor-required dependency that resolves an active user for service/workload requests, and the dashboard defaults to workload identity. A dedicated regression suite checks that user-facing routes fail closed without an actor and that the same user receives consistent role/scope results across identity modes. This is strong implementation evidence for the tested routes, not proof that every endpoint or deployment configuration has been independently audited.

**Target behaviour:** Keep transport identity separate from user authorization. User-facing reads and writes must require the resolved user and enforce that user’s roles and record scope. Only explicitly machine-only operations may rely on a narrowly scoped service identity.

```mermaid
flowchart TD
    U["Signed-in user opens a dashboard page or performs an action"] --> BFF["Dashboard sends request using its trusted backend connection"]
    BFF --> API["Backend authenticates the connection"]
    API --> ACTOR{"Can backend resolve an active user for this request?"}
    ACTOR -->|No| DENY["Fail closed; do not return user data or perform the action"]
    ACTOR -->|Yes| ROLE["Load that user's roles and verify the requested capability"]
    ROLE --> SCOPE{"Is the requested record within the user's permitted scope?"}
    SCOPE -->|No| DENY
    SCOPE -->|Yes| DATA["Return only permitted data or perform the permitted action"]
    API --> MACHINE{"Is this explicitly a machine-only operation?"}
    MACHINE -->|Yes| CLAIM["Require the machine credential and its explicit narrow scope"]
    MACHINE -->|No| ACTOR
    CLAIM --> MOK["Allow only that machine operation"]
```

**Evidence:** [MW-13 issue specification](./MW-13_service_bff_authorization_bypass_v1.0.md) defines the security invariant. Actor resolution and fail-closed behavior are in [deps.py](../../../../backend/app/api/deps.py); the default identity mode and actor headers are in [bff-identity.ts](../../../../dashboard/infrastructure/bff-identity.ts) and [api.ts](../../../../dashboard/infrastructure/api.ts). [test_mw13_security.py](../../../../backend/tests/test_mw13_security.py) covers missing actors, role/scope consistency, mutation checks and download paths. The issue document’s “Existing implementation” section should be refreshed against this checkout; endpoint-by-endpoint and deployed-environment coverage is not established by this summary.

## MW-14 — Search audit events across the system and export them safely

**In simple English:** MW-11 is about history on one material or movement. MW-14 is the broader admin view: search audit activity across permitted areas, inspect the details, and download a safe CSV for compliance or investigation.

**Current reviewed behaviour:** Audit entries are written, but there is no global `/audit` dashboard page, no audit-read API, and no global audit CSV export in the reviewed code. The role-access map contains a planned `/audit` entry, but the menu/page needed to use it is not present. Existing report/export audit functions are not a global audit viewer.

**Target behaviour:** System admins can search all permitted audit entities; master-data admins can search the allowed material/inventory/master-data subset. The viewer and CSV must use the same role scope and price/cost masking, support pagination, and make spreadsheet formula-like values inert. No one should be able to edit or delete audit entries from this workflow.

```mermaid
flowchart TD
    U["Admin needs to investigate a change"]
    U --> C{"Current reviewed app"}
    C --> LOG["Audit entries are written by backend services"]
    LOG --> NO["No global audit API, viewer or CSV download"]
    NO --> GAP["User cannot search and export system-wide audit evidence"]

    U --> T["Target: open /audit as an allowed admin"]
    T --> ROLE{"Role and allowed audit scope"}
    ROLE -->|System admin| ALL["Search all permitted audit entities"]
    ROLE -->|Master-data admin| SUB["Search permitted material/inventory/master-data entities"]
    ROLE -->|Other role| DENY["Deny page, API and export"]
    ALL --> FILTER["Filter by entity, action, actor and date"]
    SUB --> FILTER
    FILTER --> MASK["Apply role-based price/cost masking"]
    MASK --> VIEW["Show paginated events and permitted before/after details"]
    VIEW --> EXPORT["Export the same filtered and masked data as safe CSV"]
    EXPORT --> SAFE["Escape formula-like cells; mark response private and non-cacheable"]
```

**Evidence:** [MW-14 issue specification](./MW-14_global_audit_viewer_v1.0.md) defines the target roles, filters and CSV safeguards. Current audit writes are described in [audit.py](../../../../backend/app/services/audit.py); the route registration in [__init__.py](../../../../backend/app/api/v1/__init__.py) contains no audit router. [access.ts](../../../../dashboard/domain/access.ts) lists `/audit` in its route-access map as planned, but the dashboard audit page and nav entry were not found in the checked code.

## MW-15 — Check whether stock totals match the movement ledger

**In simple English:** The balance shown on screen is a summary calculated from the movement history. If the summary ever disagrees with that history, an admin needs to detect and correct the summary without changing the original movements.

**Current reviewed behaviour:** The backend has a drift comparison and a command-line rebuild/check operation. There is no dashboard status panel or API for an admin to run the check or repair it with a recorded reason. The previously misleading `availability_stale` field has been removed; no live `projection_status` is returned.

**Target behaviour:** A system admin runs a check, sees whether balances match the ledger and reviews any differences. If a repair is needed, the admin confirms the scope and enters a reason. The system rebuilds only the balance projection from the unchanged ledger and records an audit event. It must not silently repair data or create/change movements.

```mermaid
flowchart TD
    U["Admin wants to verify stock totals"]
    U --> C{"Current reviewed app"}
    C --> CLI["Use backend command-line drift check/rebuild"]
    CLI --> COMP["Compare balance projection with movement ledger"]
    COMP -->|No difference| OK["Report no drift"]
    COMP -->|Difference| REBUILD["CLI can rebuild the projection"]
    U --> UI["No dashboard status or repair workflow"]
    UI --> GAP["No self-service visual check or reasoned repair"]

    U --> T["Target: system admin opens projection status"]
    T --> CHECK["Run a read-only comparison"]
    CHECK -->|No drift| SYNC["Show In sync and last-check time"]
    CHECK -->|Drift found| DIFF["Show affected items and balance-versus-ledger differences"]
    DIFF --> CONF["Admin reviews scope and enters a reason"]
    CONF --> RECHECK["Server verifies drift has not changed"]
    RECHECK -->|Changed| REFRESH["Ask admin to refresh and review again"]
    RECHECK -->|Still present| REPAIR["Rebuild projection from ledger; leave ledger unchanged"]
    REPAIR --> AUDIT["Record actor, reason and before/after differences"]
    AUDIT --> DONE["Show repaired projection status"]
```

**Evidence:** [MW-15 issue specification](./MW-15_projection_drift_status_v1.0.md) defines the dashboard and audited-repair target. Current comparison/rebuild logic is in [inventory.py](../../../../backend/app/services/inventory.py) and the CLI command is in [cli.py](../../../../backend/app/cli.py); projection tests are in [test_inventory_balance_projection.py](../../../../backend/tests/test_inventory_balance_projection.py). No projection-status or repair API/dashboard panel was found in the checked code.

## MW-16 — Give each user an in-app notification inbox

**In simple English:** A phone message or delivery record is not the same as a personal inbox inside the dashboard. Users need to see their own approval notices and confirmations, know which are unread, and mark them read. Admins also need a safe view of message-delivery failures.

**Current reviewed behaviour:** The backend has a phone-based notification outbox with delivery state and a dispatcher. The model has no per-user recipient/read state, and the dashboard has no `/notifications` page or inbox workflow. Delivery status is therefore not an in-app list of notifications addressed to each user.

**Target behaviour:** Store notification recipients and read/dismiss state per user. Each user sees only their own sanitized notifications, with links they are permitted to open. System admins get a separate delivery monitor with masked phone details and controlled failure handling. Push/SMS delivery failure must not erase the in-app item.

```mermaid
flowchart TD
    EVT["A business event creates a notification"]
    EVT --> C["Current: write phone-based outbox row"]
    C --> DIS["Dispatcher attempts delivery and stores status"]
    DIS --> NO["No per-user dashboard inbox or read state"]

    EVT --> T["Target: create notification for a named user"]
    T --> INBOX["Show sanitized item in that user's inbox"]
    INBOX --> READ{"User's choice"}
    READ -->|Open or mark read| SEEN["Save read state for this user"]
    READ -->|Dismiss| ARCH["Save dismissal for this user"]
    INBOX --> LINK["Open linked movement/ticket only if user is allowed"]
    T --> OUTBOX["Delivery attempt happens separately"]
    OUTBOX -->|Sent or failed| STATUS["Update delivery status; keep inbox item"]
    STATUS --> ADMIN["System admin reviews masked delivery status"]
```

**Evidence:** [MW-16 issue specification](./MW-16_notification_centre_v1.0.md) defines the target inbox and delivery monitor. Current phone outbox fields are in [control.py](../../../../backend/app/db/models/control.py), dispatch logic is in [notifications.py](../../../../backend/app/services/notifications.py), and the dashboard notification page was not found. The per-user inbox depends on recipient routing from MW-10; that routing is also not implemented in the checked code.

## MW-17 — Require a reason when rejecting a movement

**In simple English:** If an approver rejects a movement, the person who submitted it should know why. Requiring a short explanation makes it possible to correct the request instead of guessing. Approval notes can remain optional.

**Current reviewed behaviour:** The material decision schema accepts an optional comment for both approve and reject, and the dashboard form does not require one. The service records the comment when supplied, but a rejection notification includes the decision status and not the reason.

**Target behaviour:** Require a trimmed 10–500 character reason for every rejection (and any withdrawal treated as a rejection) in both the dashboard and backend. Keep approve notes optional. Store the reason in the decision/audit record and include it in the submitter’s rejection notification.

```mermaid
flowchart TD
    U["Approver opens a proposed movement"]
    U --> C{"Current decision"}
    C -->|Approve| AP["Optional comment; save approval"]
    C -->|Reject| RJ["Optional comment, including blank"]
    RJ --> SAVER["Save rejected status"]
    SAVER --> NOC["Notify submitter of status without a reason"]

    U --> T["Target decision form"]
    T --> CHOICE{"Approve or reject?"}
    CHOICE -->|Approve| OPN["Approval note is optional"]
    OPN --> DONEA["Save approval and optional note"]
    CHOICE -->|Reject| REQ["Enter a clear 10–500 character reason"]
    REQ --> VALID{"Reason valid?"}
    VALID -->|No| ERR["Show field error; keep movement proposed"]
    VALID -->|Yes| SAVET["Save rejection and reason in audit/event"]
    SAVET --> NOTIFY["Tell submitter the status and reason"]
```

**Evidence:** [MW-17 issue specification](./MW-17_reject_reasons_v1.0.md) defines the required length, persistence and notification behaviour. The current optional comment schema is in [inventory.py](../../../../backend/app/api_schemas/inventory.py), the server action is in [actions.ts](<../../../../dashboard/app/(app)/inventory/[id]/actions.ts>), the form is in [MaterialDecisionForm.tsx](../../../../dashboard/components/MaterialDecisionForm.tsx), and the decision notification payload is in [inventory.py](../../../../backend/app/services/inventory.py). The mandatory rejection reason is not currently enforced by the reviewed schema or form.

## MW-18 — Record stock received from a supplier

**In simple English:** Stock bought from a supplier must be recorded as a supplier receipt, not as a field return. The receipt should say who supplied it, which delivery or invoice it belongs to, what material and quantity arrived, and where it was put.

**Current reviewed behaviour:** The inventory movement type list does not include a supplier-receipt type, and there is no standalone supplier/GRN receipt screen or route. The issue specification says material movements are currently created in ticket context; the available `returned` type is for field/van returns, not supplier purchases.

**Target behaviour:** An inventory user or system admin records a receipt directly against an active material and location, with supplier and GRN/invoice reference. The receipt directly increases stock and is recorded as a distinct `received` movement. It does not need a customer quotation/PO release. Cost capture, if provided, is restricted to authorised cost roles.

```mermaid
flowchart TD
    U["Stores user receives a supplier delivery"]
    U --> C{"Current reviewed app"}
    C --> NO["No supplier receipt screen or standalone receipt route"]
    NO --> WRONG["Do not treat this as a field return or customer-ticket movement"]

    U --> T["Target: open Supplier receipt / GRN"]
    T --> FORM["Choose material and active stock location"]
    FORM --> REF["Enter supplier and GRN or invoice reference"]
    REF --> QTY["Enter quantity and optional authorised cost details"]
    QTY --> VALID{"Required references and quantities valid?"}
    VALID -->|No| ERR["Explain the missing or invalid field"]
    VALID -->|Yes| DUP{"Duplicate receipt reference for this material?"}
    DUP -->|Yes| STOP["Block duplicate; link to existing receipt"]
    DUP -->|No| POST["Direct-post a distinct received movement"]
    POST --> BAL["Increase on-hand stock and update ledger"]
    BAL --> AUD["Record receipt details in audit"]
```

**Evidence:** [MW-18 issue specification](./MW-18_supplier_receipts_grn_v1.0.md) defines the receipt fields and direct-post policy. Current movement types are in [enums.py](../../../../backend/app/db/models/enums.py), current inventory routes are in [inventory.py](../../../../backend/app/api/v1/inventory.py), and the only reviewed movement-create path is in [inventory.py](../../../../backend/app/services/inventory.py). No receipts page was found in the dashboard inventory route tree.

## MW-19 — Move stock between stores, vans and engineer kits

**In simple English:** Stock needs to move between locations, such as a central store and a van. The system should reduce stock at the source when it is dispatched, show it as “in transit,” and add it to the destination only when someone receives it. This prevents the same stock from appearing in two places at once.

**Current reviewed behaviour:** Stock locations and per-location balances exist, but the reviewed movement types and API do not provide a transfer workflow. There is no transfer page, destination field, in-transit status, receive action or cancel action.

**Target behaviour:** An authorised inventory user selects a source and destination, adds materials and quantities, and dispatches the transfer. The source must have enough available stock after holds and pending outgoing movements. The destination confirms receipt; cancellation before receipt returns stock to the source with an audit trail.

```mermaid
flowchart TD
    U["Inventory user needs to move stock between locations"]
    U --> C{"Current reviewed app"}
    C --> BAL["Can view balances by location"]
    C --> NO["No transfer form, destination movement or in-transit state"]

    U --> T["Target: create transfer"]
    T --> PICK["Choose active source and destination locations"]
    PICK --> LINES["Choose materials, quantities and serials when required"]
    LINES --> CHECK{"Is source available stock enough after holds/pending outgoing?"}
    CHECK -->|No| BLOCK["Stop dispatch and show available quantity"]
    CHECK -->|Yes| DIS["Dispatch: reduce source stock and mark quantity in transit"]
    DIS --> NEXT{"What happens before receipt?"}
    NEXT -->|Destination confirms| REC["Receive: add stock at destination and clear in-transit quantity"]
    NEXT -->|Transfer cancelled| CANCEL["Record cancellation and return stock to source"]
    REC --> DONE["Show received status and audit both steps"]
    CANCEL --> DONE
```

**Evidence:** [MW-19 issue specification](./MW-19_stock_transfers_v1.0.md) defines dispatch, receive, cancellation and source-stock checks. Current movement types are in [enums.py](../../../../backend/app/db/models/enums.py); current inventory routes are in [inventory.py](../../../../backend/app/api/v1/inventory.py); the service updates balances by a single location in [inventory.py](../../../../backend/app/services/inventory.py). No transfer route or dashboard transfer page was found in the checked code.

## MW-20 — Compare physical counts with system stock

**In simple English:** A cycle count is a real-world count of what is on a shelf, in a van, or in an engineer’s kit. The system should compare the counted amount with its recorded amount and create a proposed correction when they differ. The correction must still be approved by another authorised person.

**Current reviewed behaviour:** There is no count session, count sheet, scan-count capture, variance report or count-to-adjustment linking workflow in the reviewed app. The target relies on the separate MW-01 adjustment workflow; count differences must not be posted directly.

**Target behaviour:** An inventory user starts a count for one location, scans or searches for materials, enters counted quantities, and submits the count. The system checks that stock did not change since the count began. Each difference becomes a proposed adjustment, which a different authorised user reviews and approves or rejects. Stock changes only when that adjustment is approved.

```mermaid
flowchart TD
    U["Inventory user needs to count stock at a location"]
    U --> C{"Current reviewed app"}
    C --> BAL["Can view available balance information"]
    C --> NO["No count session, count sheet or variance workflow"]
    NO --> GAP["No guided comparison of counted stock with system stock"]

    U --> T["Target: start a count for one location"]
    T --> SNAP["Capture the expected stock snapshot"]
    SNAP --> COUNT["Scan/search each material and enter counted quantity"]
    COUNT --> SUB["Submit count"]
    SUB --> STALE{"Has stock changed since the snapshot?"}
    STALE -->|Yes| REFRESH["Show affected items; refresh and recount before submit"]
    REFRESH --> COUNT
    STALE -->|No| VAR{"Counted quantity differs from expected?"}
    VAR -->|No| MATCH["Mark line as a match"]
    VAR -->|Yes| ADJ["Create proposed adjustment with count reference"]
    ADJ --> REVIEW["Different inventory-authorised user reviews adjustment"]
    REVIEW -->|Approve| APPLY["Apply stock change and record audit"]
    REVIEW -->|Reject| KEEP["Leave stock unchanged and show rejected variance"]
    MATCH --> CLOSE["Show count results and close when decisions are complete"]
    APPLY --> CLOSE
    KEEP --> CLOSE
```

**Evidence:** [MW-20 issue specification](./MW-20_cycle_counts_v1.0.md) defines the count-session and variance workflow. The current inventory API supports movement listing and decisions in [inventory.py](../../../../backend/app/api/v1/inventory.py), but its allowed movement types do not include a count session or count-specific workflow. No cycle-count page or count-session model/API was found in the checked code. Proposed variance approvals depend on the target adjustment controls in MW-01 and MW-07.
