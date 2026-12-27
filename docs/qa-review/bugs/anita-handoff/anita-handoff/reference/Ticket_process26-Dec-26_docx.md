# Ticket and Quotation Process 

**Ticketing Process – Mobile Application and Web Application Functional Requirements**  
**1\. Introduction**  
**1.1 Purpose**  
This document defines the detailed functional requirements for developing and integrating the Ticketing Module of the Anita Operations Mobile Application and Web Application.  
The proposed system shall enable field service users to create service tickets through the mobile application, identify equipment, select multiple materials and services, and submit requests for quotation preparation and approval.  
The Anita Operations Web Application shall manage ticket registration, quotation preparation, material and service pricing, commercial approvals, inventory verification, formal quotation generation, Centre Owner acceptance, material release and inventory updates.  
The system shall maintain complete traceability of every ticket, quotation, approval, revision, service and material transaction throughout its lifecycle.  
**1.2 Objectives**  
The key objectives are:

1. Enable field service users to create service tickets using a mobile application.  
2. Identify approved centres based on GPS location and manual search.  
3. Identify equipment through barcode scanning, QR code scanning and OCR-based image recognition.  
4. Retrieve equipment and material information from the centrally maintained Approved Model and Material Master.  
5. Allow users to add multiple materials and multiple service types against a single ticket.  
6. Associate selected materials with their corresponding services.  
7. Submit complete ticket information to the Web Application for quotation preparation.  
8. Centralize quotation preparation, pricing, GST calculation and commercial approval.  
9. Establish a controlled approval workflow involving Accounts and Inventory Administration.  
10. Enable Centre Owners to accept or reject formal quotations.  
11. Maintain quotation revisions under the same Quotation Number with complete version history.  
12. Ensure accurate inventory verification, physical material release and automatic stock updates.  
13. Provide real-time ticket and quotation tracking to authorized stakeholders.

**1.3 Application Scope**  
The functionality shall be divided into two application components.  
**A. Mobile Application**

* Centre selection using GPS and search.  
* Equipment identification and scanning.  
* Approved Model Master display.  
* Service Purpose selection.  
* Multiple material selection.  
* Multiple service selection.  
* Service-to-material association.  
* Ticket submission for quotation.  
* Ticket and quotation tracking.  
* Notifications and status updates.

**B. Anita Operations Web Application**

* Ticket registration and management.  
* Material and service catalogue integration.  
* Quotation preparation and pricing.  
* Automatic HSN/SAC-based GST calculation.  
* Accounts approval.  
* Inventory availability verification.  
* Formal quotation generation.  
* Centre Owner acceptance/rejection.  
* Quotation revision and version control.  
* Material release and inventory updates.  
* Dashboards, reports and audit trails.

**1.4 Reference Web Application Modules**  
The following existing modules shall be used as the primary data sources and functional references.

| Module | Reference |
| :---- | :---- |
| Material Master | [Materials · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/inventory/materials)  |
| Ticket Management | [Tickets · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/tickets) |
| Centre Management | [Centre approvals · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/queue) |

These URLs are reference examples for the existing application. Development shall use the actual configured APIs and database records rather than depending on hardcoded sample URLs or values.  
**2\. Mobile Application – Functional Requirements**  
**2.1 Centre Selection Based on Geo-location**  
**User Story**  
As a Field Service User, I should be able to select an approved centre based on my current geographical location or search for a centre manually, so that I can create a service ticket against the correct centre.  
**Functional Requirements**  
FR-MOB-001. The mobile application shall access the device's current geographical location (GPS), subject to user permission.  
FR-MOB-002. By default, the application shall retrieve and display the five nearest approved and active centres based on the user's current latitude and longitude.  
FR-MOB-003. The application shall retrieve centre information from the Anita Operations Web Application.  
FR-MOB-004. Only centres with an approved and active status shall be displayed.  
FR-MOB-005. The application shall calculate or retrieve the geographical distance between the user's current location and the available centres.  
FR-MOB-006. The application shall provide a Search option to find centres using Centre Name, Centre Code or other configured identifiers.  
FR-MOB-007. The application shall display matching approved centres based on the search input.  
FR-MOB-008. The user shall be able to select one centre for a ticket.  
FR-MOB-009. Once selected, the application shall display the relevant centre details, including Centre Name, Centre Code and Address.  
FR-MOB-010. If GPS permission is denied or the location cannot be retrieved, the application shall allow manual centre search and selection.  
FR-MOB-011. The selected centre ID shall be associated with the ticket and transmitted to the Web Application.  
**2.2 Equipment Identification Through Camera, Barcode, QR Code and OCR**  
**User Story**  
As a Field Service User, I should be able to identify the equipment by scanning its barcode/QR code or capturing an image of its identification tag, so that the application can retrieve the corresponding equipment details from the approved Material Master.  
**Functional Requirements**  
FR-MOB-012. The mobile application shall provide an **Add Equipment** option on the ticket creation screen.  
FR-MOB-013. On selecting Add Equipment, the application shall open the mobile device camera.  
FR-MOB-014. The application shall support the following identification methods:

* Barcode scanning.  
* QR code scanning.  
* OCR-based image recognition.  
* Manual Part number entry (Optional)

FR-MOB-015. The user shall be able to capture the equipment identification plate, equipment tag, material part tag or barcode image.  
FR-MOB-016. The application shall extract the relevant identification information using the appropriate scanning or OCR mechanism.  
FR-MOB-017. The extracted identification information shall be used to search the approved Material Master in the Anita Operations Web Application.  
FR-MOB-018. Upon successful identification, the application shall retrieve the corresponding equipment/material record and populate the Approved Model Master section “[Materials · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/inventory/materials)”.  
FR-MOB-019. The user shall be able to verify the retrieved information before proceeding.  
FR-MOB-020. If multiple matching records are identified, the application shall display the matching records for user selection.  
FR-MOB-021. If no matching record is found, the application shall display an appropriate message and provide options to retry scanning or search the approved Material Master manually.  
FR-MOB-022. The application shall retain the original Material Master record ID for traceability.  
**2.3 Approved Model Master – Equipment Information**  
The Approved Model Master section shall be displayed at the top of the Equipment Identification screen.( [Equipment review · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/equipment/review))   
**Illustrative Approved Model Master Data**

| Field | Sample Value |
| :---- | :---- |
| Make | Anita Medical |
| Model | Anita Xray 500 |
| Code | MAT-DEMO-003 |
| Name | Cooling Fan Assembly |
| Category | As configured in Material Master |
| Serial / Part Number | As available in Material Master |
| Barcode | As available in Material Master |

**Functional Requirements**  
FR-MOB-023. The Approved Model Master section shall appear at the top of the Equipment Identification screen.  
FR-MOB-024. The application shall populate the fields using the corresponding approved Material Master record.  
FR-MOB-025. The mobile application shall not hardcode equipment, model or material information.  
FR-MOB-026. The application shall display the available equipment and material details in a read-only format.  
FR-MOB-027. The application shall maintain the association between the selected equipment and its original Material Master record.  
FR-MOB-028. If the equipment record is not found, the application shall not automatically create a new approved model or material master entry.  
FR-MOB-029. Any requirement for a new equipment or material master record shall be routed through the authorized Web Application process.  
**2.4 Service Purpose Selection**  
**User Story**  
As a Field Service User, I should be able to select the purpose of the service request, so that the ticket can be categorized correctly for further processing.  
**Functional Requirements**  
FR-MOB-030. The application shall provide a dropdown field named **Service Purpose**.  
FR-MOB-031. The dropdown shall display only the following values:

1. Ad-hoc Service  
2. AMC  
3. Breakdown

FR-MOB-032. The options Business Development and 01-Field-visit \- BD shall not be displayed in the Ticketing Service Purpose dropdown.  
FR-MOB-033. The selected Service Purpose shall be stored against the ticket and transmitted to the Web Application.  
**2.5 Add Multiple Materials**  
**User Story**  
As a Field Service User, I should be able to select and add multiple materials against a single service ticket, so that I can submit all required spare parts and material requirements together for quotation preparation and approval.  
**Functional Requirements**  
FR-MOB-034. The mobile application shall provide an **Add Materials** option on the ticket creation screen.  
FR-MOB-035. The application shall retrieve available material records from the approved Material Master maintained in the Anita Operations Web Application.  
FR-MOB-036. The user shall be able to search materials using Material Code, Material Name, Part Number, Make, Model or Barcode, wherever available.  
FR-MOB-037. The application shall display the following material details:

* Material Code.  
* Material Name.  
* Make.  
* Model.  
* Category.  
* Serial Number / Part Number.  
* Barcode, wherever available.

FR-MOB-038. The application shall provide the following material requirement types for every selected material:

1. Placement  
2. New  
3. Damage  
4. Repair

FR-MOB-039. The user shall be able to select a different requirement type for each material.  
FR-MOB-040. The application shall allow the user to add multiple material items to the same ticket without a predefined limit, subject to configured system limits.  
FR-MOB-041. The user shall specify the required quantity for each material.  
FR-MOB-042. The user shall be able to edit or remove selected materials before submitting the ticket.  
FR-MOB-043. The application shall prevent duplicate material entries unless the business process explicitly requires separate entries for different requirement types or service associations.  
FR-MOB-044. The application shall retain the original Material Master record ID for each selected material.  
FR-MOB-045. All selected materials, quantities and requirement types shall be associated with the respective Ticket ID.  
FR-MOB-046. The application shall not display or calculate material selling prices, GST or quotation totals. ( [Commercial register · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/commercial) )  
**2.6 Multiple Service Type Selection**  
**User Story**  
As a Field Service User, I should be able to select multiple service types against a single ticket, so that all required service activities with respect to material can be included in the quotation request.  
**Functional Requirements**  
FR-MOB-047. The mobile application shall provide a **Service Type** selection facility associated with selected material/s.  
FR-MOB-048. The following Service Types shall be available:

* Repair  
* Replacement  
* Service

FR-MOB-049. The user shall be able to select multiple Service Types against a single in a ticket.  
FR-MOB-050. Each selected Service Type shall be maintained as a separate service entry.  
FR-MOB-051. The system shall provide a quantity field for service entries e.g. Repair \-2, Replacement \- 3 and Service-1.  
FR-MOB-052. Each selected service shall have one corresponding service charge, which shall be configured and calculated exclusively in the Web Application.  
FR-MOB-053. The mobile application shall not calculate or display service charges.  
FR-MOB-054. The user shall be able to edit or remove selected service entries before ticket submission.  
FR-MOB-055. The selected service entries shall be transmitted to the Web Application along with the ticket information.  
**2.7 Association Between Services and Materials**  
**User Story**  
As a Field Service User, I should be able to associate the selected materials with their corresponding services, so that the Web Application can prepare an accurate quotation showing the materials required for each service activity.  
**Functional Requirements**  
FR-MOB-056. The mobile application shall provide an option to associate one or more selected materials with each service entry.  
FR-MOB-057. A single service may be associated with multiple materials.  
FR-MOB-058. A material may be associated with more than one service, wherever applicable.  
FR-MOB-059. The application shall provide a clear interface to select the associated materials against each service.  
FR-MOB-060. The application shall maintain the service-to-material relationship using the respective service and material record IDs.  
FR-MOB-061. The user shall be able to modify service-material associations before ticket submission.  
FR-MOB-062. If a material is removed from the ticket, the application shall update the corresponding service associations accordingly.  
FR-MOB-063. The service-material association shall be transmitted to the Web Application and displayed during quotation preparation.  
FR-MOB-064. The Web Application shall preserve these associations in the formal quotation and subsequent service records.  
**2.8 Ticket Review and Submission for Quotation Approval**  
**User Story**  
As a Field Service User, I should be able to review the complete ticket information and submit the service request for quotation preparation, so that the concerned Anita Operations team can initiate the commercial approval process.  
**Functional Requirements**  
FR-MOB-065. The mobile application shall provide a **Review Ticket** screen before final submission.  
FR-MOB-066. The review screen shall display:

* Selected centre details.  
* Equipment identification details.  
* Approved Model Master information.  
* Service Purpose.  
* Selected materials.  
* Material quantities.  
* Material requirement types.  
* Selected services.  
* Service-to-material associations.  
* Supporting equipment images, where captured.

FR-MOB-067. The application shall validate all mandatory fields before allowing submission.  
FR-MOB-068. The application shall provide a **Submit for Quotation Approval** button.  
FR-MOB-069. On submission, the application shall transmit the complete ticket information to the Anita Operations Web Application through secure APIs.  
FR-MOB-070. The system shall generate a unique Ticket ID upon successful ticket registration.  
FR-MOB-071. The Web Application shall return the Ticket ID and submission acknowledgement to the mobile application.  
FR-MOB-072. The mobile application shall display the Ticket ID, submission date and current ticket status.  
FR-MOB-073. The mobile application shall not generate quotations or calculate material prices, service charges, contingency or GST from Commercial register ([Commercial register · Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/commercial)).  
FR-MOB-074. Once submitted, the ticket information shall be locked against unauthorized modification.  
FR-MOB-075. If corrections are required after submission, the application shall allow modifications only through the authorized return-for-correction workflow.  
FR-MOB-076. The application shall prevent duplicate ticket creation resulting from repeated submission attempts or network retries.  
**2.9 Mobile Application – Ticket and Quotation Tracking**  
The mobile application shall provide a **My Tickets** section to enable field service users to monitor their submitted tickets.  
**Functional Requirements**  
FR-MOB-077. The application shall display all tickets created by the logged-in user, subject to access permissions.  
FR-MOB-078. The ticket list shall display:

* Ticket ID.  
* Centre Name.  
* Equipment Name.  
* Service Purpose.  
* Submission Date.  
* Ticket Status.  
* Quotation Status.  
* Latest Activity Date.

FR-MOB-079. The user shall be able to search tickets using Ticket ID and Centre Name.  
FR-MOB-080. The user shall be able to view complete ticket details.  
FR-MOB-081. The user shall be able to view the quotation after it has been formally issued.  
FR-MOB-082. The user shall be able to view quotation revision details and acceptance status.  
FR-MOB-083. The user shall receive notifications whenever the ticket or quotation status changes.  
FR-MOB-084. The user shall be able to view material release details, including material name, quantity and release date.  
FR-MOB-085. The application shall display the complete ticket activity timeline, subject to the user's access permissions.  
**3\. Web Application – Functional Requirements**  
**3.1 Ticket Registration and Management**  
**User Story**  
As an authorized Anita Operations Web Application user, I should be able to receive, review and manage service tickets submitted through the mobile application, so that the requested services and materials can be evaluated and processed for quotation preparation.  
**Functional Requirements**  
FR-WEB-001. The Web Application shall automatically receive ticket information submitted through the mobile application.  
FR-WEB-002. The system shall generate and maintain a unique Ticket ID for each submitted ticket.  
FR-WEB-003. The system shall register the ticket in the existing Ticket Management module.  
FR-WEB-004. The Web Application shall display the complete information submitted through the mobile application, including:

* Ticket ID.  
* Centre Name and Centre ID.  
* Centre Address.  
* Equipment details.  
* Approved Model Master details.  
* Selected materials.  
* Material quantities.  
* Material requirement types.  
* Selected services.  
* Service-material associations.  
* Field Service User details.  
* Submission date and time.  
* Supporting images and scanned identification information.

FR-WEB-005. The authorized Web Application user shall be able to review all submitted information.  
FR-WEB-006. The Web Application shall maintain a reference between the ticket and all associated Material Master and Service Master records.  
FR-WEB-007. The system shall provide an option to return the ticket to the Field Service User for additional information or correction.  
FR-WEB-008. If additional information is requested, the system shall record the remarks and notify the concerned mobile user.  
FR-WEB-009. The ticket shall remain available for quotation preparation only after the required information has been verified.  
FR-WEB-010. The system shall maintain a complete activity and status history for each ticket.  
**Reference:** [Existing Ticket Details Module](https://carol-kits-stars-menu.trycloudflare.com/tickets/83c71af6-b864-43f6-a6f8-1c218fb4e80c?utm_source=chatgpt.com)  
**3.2 Material Master and Service Master Integration**  
**User Story**  
As an Anita Operations Web Application user, I should be able to use the centrally maintained Material Master and Service Master records while preparing quotations, so that all materials, services, prices and tax information remain consistent across the organization.  
**Functional Requirements**  
FR-WEB-011. The Web Application shall retrieve material information from the approved Material Master.  
FR-WEB-012. The system shall retrieve service information from the configured Service Master.  
FR-WEB-013. The system shall maintain the following material information:

* Material Code.  
* Material Name.  
* Make.  
* Model.  
* Category.  
* Part Number.  
* Barcode.  
* HSN Code.  
* Applicable GST Rate.  
* Selling Price.  
* Active/Inactive Status.

FR-WEB-014. The system shall maintain the following service information:

* Service Code.  
* Service Name.  
* Service Description.  
* SAC Code.  
* Applicable GST Rate.  
* Standard Service Charge.  
* Active/Inactive Status.

FR-WEB-015. Only active and approved records shall be available for new selections, subject to authorized exceptions.  
FR-WEB-016. If a material or service is deactivated after ticket submission, the historical ticket and quotation shall retain the original referenced details.  
FR-WEB-017. The system shall retain the applicable material and service pricing, tax classification and other relevant commercial details used in each quotation revision.  
**3.3 Quotation Preparation and Generation**  
**User Story**  
As an authorized Anita Operations Web Application user, I should be able to prepare a quotation using the materials and services submitted through the mobile application, so that the complete commercial proposal can be reviewed and approved before it is shared with the Centre Owner.  
**Functional Requirements**  
FR-WEB-018. The Web Application shall provide a **Prepare Quotation** option against each eligible ticket.  
FR-WEB-019. The system shall automatically populate the quotation with all material and service entries submitted through the mobile application.  
FR-WEB-020. The quotation preparer shall be able to view the material requirement type (Placement / New / Damage) for each material.  
FR-WEB-021. The quotation preparer shall be able to view the service-to-material associations.  
FR-WEB-022. The system shall retrieve the applicable selling price of each material from the configured Material Master or authorized pricing master.  
FR-WEB-023. The system shall allow the authorized quotation preparer to review the applicable material prices, subject to assigned permissions and approval controls.  
FR-WEB-024. The system shall calculate the material amount using the selling price and requested quantity.  
FR-WEB-025. The system shall retrieve the configured standard service charge for each selected service.  
FR-WEB-026. Each service entry shall have one service charge, irrespective of the number of materials associated with it.  
FR-WEB-027. The authorized quotation preparer shall be able to update service charges only where permitted by the configured commercial authorization rules.  
FR-WEB-028. The system shall calculate the total service charges by adding the individual service charges.  
FR-WEB-029. The system shall provide a **Contingency Amount** field in which the authorized quotation preparer can manually enter an amount.  
FR-WEB-030. The system shall maintain the contingency amount separately from material and service charges.  
FR-WEB-031. The system shall automatically calculate the quotation summary, including:

* Total material value.  
* Total service charges.  
* Contingency amount.  
* Applicable GST.  
* Grand Total.

FR-WEB-032. The system shall generate the quotation against the associated Ticket ID.  
FR-WEB-033. The quotation shall be saved initially in Draft status.  
FR-WEB-034. The quotation preparer shall be able to review and submit the quotation for Accounts Approval.  
FR-WEB-035. Upon submission for approval, the quotation's commercial details shall be locked against unauthorized modifications.  
FR-WEB-036. Any modification after submission shall require the quotation to be formally returned for revision or handled through the authorized revision process.  
**3.4 Automatic GST Calculation Based on HSN/SAC**  
**User Story**  
As an authorized Web Application user, I should be able to generate a quotation with automatically calculated GST based on the HSN/SAC classification and applicable tax rules, so that the quotation reflects the correct tax treatment.  
**Functional Requirements**  
FR-WEB-037. The system shall automatically calculate GST for material and service entries.  
FR-WEB-038. For materials, the system shall retrieve the HSN Code and applicable tax rate from the Material Master or configured Tax Master.  
FR-WEB-039. For services, the system shall retrieve the SAC Code and applicable tax rate from the Service Master or configured Tax Master.  
FR-WEB-040. The system shall calculate GST based on the applicable tax classification and configured tax rules.  
FR-WEB-041. The system shall support applicable CGST and IGST calculations based on the configured place-of-supply and transaction rules.  
FR-WEB-042. The system shall display taxable value and GST separately for material and service entries.  
FR-WEB-043. The system shall calculate the overall GST and Grand Total automatically.  
FR-WEB-044. The contingency amount shall be maintained separately, and its GST treatment shall follow the configured accounting and tax rules.  
FR-WEB-045. If the HSN/SAC code or applicable tax rate is missing, the system shall flag the issue and prevent formal quotation issuance until the tax configuration is corrected.  
FR-WEB-046. The system shall retain the applicable tax rates and tax calculations used in every quotation revision to ensure historical accuracy.  
**3.5 Accounts Department – Commercial Approval**  
**User Story**  
As an authorized Accounts Department user, I should be able to review and approve or reject the quotation prepared by the Anita Operations team, so that all commercial values are validated before the quotation proceeds to Inventory verification.  
**Functional Requirements**  
FR-WEB-047. The system shall provide an **Accounts Approval** work queue.  
FR-WEB-048. The Accounts user shall be able to view all quotations pending for commercial approval.  
FR-WEB-049. The Accounts user shall be able to review:

* Material descriptions and quantities.  
* Material requirement types.  
* Material selling prices.  
* Service descriptions and charges.  
* Service-material associations.  
* Contingency amount.  
* HSN/SAC classifications.  
* GST calculations.  
* Total quotation value.

FR-WEB-050. The Accounts user shall have the following actions:

* Approve.  
* Reject / Return for Revision.

FR-WEB-051. If the quotation is rejected, the Accounts user shall enter mandatory rejection remarks.  
FR-WEB-052. Upon approval, the system shall update the quotation status to **Accounts Approved**.  
FR-WEB-053. Upon rejection, the system shall return the quotation to the authorized quotation preparer for correction.  
FR-WEB-054. The system shall record the approver's identity, approval date and time, decision and remarks.  
FR-WEB-055. The system shall notify the quotation preparer of the approval or rejection.  
**3.6 Inventory Administrator – Material Availability Verification**  
**User Story**  
As an Inventory Administrator, I should be able to verify the availability of requested materials against the current inventory after Accounts approval, so that the requested materials can be confirmed as available before the formal quotation is issued.  
**Functional Requirements**  
FR-WEB-056. The system shall route the commercially approved quotation to the Inventory Administrator.  
FR-WEB-057. The Inventory Administrator shall be able to view all requested materials, quantities and material requirement types.  
FR-WEB-058. The system shall retrieve the current available stock for each requested material.  
FR-WEB-059. The system shall display:

* Requested quantity.  
* Current available stock.  
* Material availability status.  
* Shortage quantity, if any.

FR-WEB-060. The Inventory Administrator shall be able to verify the availability of each requested material.  
FR-WEB-061. The Inventory Administrator shall have the following actions:

* Approve Availability.  
* Reject / Return for Revision.

FR-WEB-062. In case of rejection, the Inventory Administrator shall provide mandatory remarks specifying the reason.  
FR-WEB-063. If the requested quantity is unavailable or insufficient, the system shall flag the material and prevent the quotation from proceeding as fully inventory-verified until the issue is resolved.  
FR-WEB-064. The Inventory Administrator shall not reserve, allocate or deduct stock during this verification process.  
FR-WEB-065. Upon successful verification, the system shall update the quotation status to **Inventory Approved**.  
FR-WEB-066. The system shall record the availability verification date, time, user details and remarks.  
FR-WEB-067. The system shall notify the concerned quotation preparer upon approval or rejection.  
FR-WEB-068. Since inventory is not reserved at this stage, the availability verification shall be treated as a point-in-time check and shall not guarantee future stock availability.  
**3.7 Formal Quotation Generation and Issuance**  
**User Story**  
As an authorized Anita Operations Web Application user, I should be able to generate and issue a formal quotation after successful Accounts and Inventory approvals, so that the Centre Owner can review and accept or reject the complete commercial proposal.  
**Functional Requirements**  
FR-WEB-069. The system shall allow formal quotation generation only after both Accounts Approval and Inventory Approval have been completed successfully.  
FR-WEB-070. The system shall generate a unique Quotation Number associated with the Ticket ID.  
FR-WEB-071. The formal quotation shall include:

1. Quotation Number.  
2. Ticket ID.  
3. Quotation Revision Number.  
4. Quotation Date.  
5. Centre Name and Address.  
6. Equipment details.  
7. Material descriptions and quantities.  
8. Material requirement types.  
9. Material selling prices.  
10. Service descriptions and charges.  
11. Service-material associations.  
12. Contingency amount.  
13. HSN/SAC details, as applicable.  
14. GST breakdown.  
15. Grand Total.  
16. Quotation validity.  
17. Terms and conditions.

FR-WEB-072. The system shall generate the formal quotation in PDF format.  
FR-WEB-073. The quotation shall be made available to the concerned Field Service User and Centre Owner.  
FR-WEB-074. The system shall send notifications through configured channels, including mobile push notifications, in-app notifications and email.  
FR-WEB-075. The system shall update the quotation status to **Issued for Centre Acceptance**.  
FR-WEB-076. The system shall retain the exact quotation revision issued to the Centre Owner.  
FR-WEB-077. The system shall prevent unauthorized changes to an issued quotation.  
FR-WEB-078. If the quotation is rejected, the revision process defined in Section 3.8 shall be initiated.  
**3.8 Centre Owner – Quotation Acceptance or Rejection**  
**User Story**  
As a Centre Owner, I should be able to review the complete formal quotation and accept or reject it, so that Anita Operations can proceed with the approved service and material requirements.  
**Functional Requirements**  
FR-WEB-079. The Centre Owner shall receive a notification containing a link to access the formal quotation.  
FR-WEB-080. The Centre Owner shall be required to authenticate before accessing the quotation and submitting a decision.  
FR-WEB-081. The Centre Owner shall be able to view the complete quotation, including materials, services, charges, contingency, applicable GST and Grand Total.  
FR-WEB-082. The Centre Owner shall have only two available actions:

* Accept Quotation.  
* Reject Quotation.

FR-WEB-083. The system shall not allow partial acceptance or rejection of individual materials or services.  
FR-WEB-084. If the Centre Owner selects Reject Quotation, the system shall require mandatory rejection remarks.  
FR-WEB-085. Upon acceptance, the system shall:

1. Update the quotation status to Accepted.  
2. Record the acceptance date and time.  
3. Record the Centre Owner's identity.  
4. Lock the accepted quotation revision.  
5. Update the associated ticket status.  
6. Initiate the material release process.  
7. Notify the Field Service User and concerned Anita Operations stakeholders.

FR-WEB-086. Upon rejection, the system shall:

1. Update the quotation status to “Rejected” by Centre.  
2. Update the quotation status to “Acceptance” by Field Service.  
3. Record the rejection date and time.  
4. Record the Centre Owner's identity.  
5. Store the rejection remarks.  
6. Return the quotation for revision.  
7. Notify the concerned quotation preparer and Field Service User.

FR-WEB-087. The system shall not permit material release against a rejected or unaccepted quotation.  
FR-WEB-088. The system shall maintain the Centre Owner's decision and complete acceptance/rejection history.  
**3.9 Quotation Revision and Version Control**  
**User Story**  
As an authorized Anita Operations Web Application user, I should be able to revise a rejected quotation under the same Quotation Number, so that all commercial changes and approval activities remain traceable without creating a new quotation reference.  
**Functional Requirements**  
FR-WEB-089. The system shall maintain one unique Quotation Number for the complete lifecycle of a quotation.  
FR-WEB-090. When a quotation is rejected by Accounts, Inventory Administration or the Centre Owner, the system shall return it for revision.  
FR-WEB-091. The quotation preparer shall be able to modify the quotation as per the rejection remarks and authorized permissions.  
FR-WEB-092. The system shall increment the revision number for every formally submitted revision.  
FR-WEB-093. The system shall not generate a new Quotation Number for revised quotations.  
FR-WEB-094. The system shall maintain all previous quotation revisions as read-only historical records.  
**Illustrative Quotation Revision Structure**

| Quotation Number | Revision | Status |
| :---- | :---- | :---- |
| QT-2026-00125 | Original / R0 | Rejected |
| QT-2026-00125 | R1 | Rejected |
| QT-2026-00125 | R2 | Pending Approval |
| QT-2026-00125 | R2 | Issued for Acceptance |
| QT-2026-00125 | R2 | Accepted |

FR-WEB-095. Each revision shall maintain:

* Revision number.  
* Revision date and time.  
* User responsible for the revision.  
* Previous material details.  
* Revised material details.  
* Previous and revised material quantities.  
* Previous and revised service charges.  
* Previous and revised contingency amount.  
* Previous and revised GST calculations.  
* Previous and revised Grand Total.  
* Rejection remarks.  
* Approval history.

FR-WEB-096. The system shall provide a **Compare Revisions** facility to identify changes between two quotation revisions.  
FR-WEB-097. Every revised quotation shall undergo the applicable approval workflow again, including Accounts and Inventory verification.  
FR-WEB-098. The system shall not permit a revised quotation to be issued to the Centre Owner without the required approvals.  
FR-WEB-099. Only the latest approved quotation revision shall be eligible for Centre Owner acceptance.  
FR-WEB-100. Once a quotation is accepted, the accepted revision shall be locked against modification.  
FR-WEB-101. Any subsequent change to an accepted quotation shall require an authorized amendment process and fresh approval and acceptance. The previously accepted revision shall remain preserved.  
**3.10 Material Release and Inventory Management**  
**User Story**  
As an Inventory Administrator(**Master Data Admin Dev)**, I should be able to release the requested materials against an accepted quotation and update the inventory automatically, so that all material issues are recorded accurately and stock balances remain up to date.  
**Functional Requirements**  
FR-WEB-102. The system shall initiate the material release workflow only after the Centre Owner accepts the formal quotation.  
FR-WEB-103. Before material release, the system shall perform a fresh inventory availability check.  
FR-WEB-104. The system shall compare the requested material quantities in the accepted quotation against the latest available inventory.  
FR-WEB-105. The Inventory Administrator shall be able to view:

* Ticket ID.  
* Quotation Number and accepted revision.  
* Centre details.  
* Material Code and Name.  
* Material requirement type.  
* Approved quantity.  
* Current available stock.  
* Quantity pending for release.

FR-WEB-106. The Inventory Administrator shall be able to process the physical issue/release of materials against the accepted quotation.  
FR-WEB-107. The system shall not permit the release of quantities exceeding the accepted quotation quantities.  
FR-WEB-108. The system shall record each material issue/release transaction against the corresponding Ticket ID and Quotation Number.  
FR-WEB-109. Upon successful material issue, the system shall automatically deduct the issued quantity from the available inventory.  
FR-WEB-110. The system shall maintain the following inventory transaction information:

* Material Code.  
* Material Name.  
* Issued Quantity.  
* Centre Name and Centre ID.  
* Ticket ID.  
* Quotation Number.  
* Quotation Revision.  
* Material Issue Date and Time.  
* Inventory Administrator details.  
* Material Issue Reference Number.

FR-WEB-111. The system shall support partial physical material releases (Transfer) against an accepted quotation, where operationally required, while maintaining the balance quantity pending for release.  
FR-WEB-112. The system shall update the material release status as:

* Pending Release (Transfer).  
* Partially Released (Transfer).  
* Fully Released (Transfer).

FR-WEB-113. The system shall maintain a complete material issue and stock adjustment transaction history.  
FR-WEB-114. The system shall notify the concerned Field Service User whenever material is released.  
FR-WEB-115. The system shall allow the Field Service User to view the released material details through the mobile application.

**Critical inventory control rules**

| Stage | Stock Treatment |
| :---- | :---- |
| Ticket creation | No stock change |
| Quotation preparation | No stock change |
| Accounts approval | No stock change |
| Inventory availability verification | No reservation or deduction |
| Centre Owner acceptance | No stock deduction |
| Physical material release | Deduct actual issued quantity |
| Subsequent material release | Deduct additional issued quantity |

The system shall prevent duplicate stock deductions for the same material issue transaction.  
**3.11 Ticket Closure and Completion**  
**User Story**  
As an authorized Anita Operations user, I should be able to close a service ticket after the approved service activities and material transactions have been completed, so that the ticket lifecycle is formally completed and recorded.  
**Functional Requirements**  
FR-WEB-116. The system shall provide a Ticket Closure facility to authorized users.  
FR-WEB-117. The ticket shall be eligible for closure after the required service activities have been completed and the applicable material issue/release records have been updated.  
FR-WEB-118. The system shall capture the service completion details, where applicable.  
FR-WEB-119. The system shall capture the actual materials consumed or used during service execution, wherever this differs from the quantity issued.  
FR-WEB-120. The system shall record any unused, returned or damaged materials through the applicable inventory transaction process.  
FR-WEB-121. The authorized user shall enter mandatory closure remarks before closing the ticket.  
FR-WEB-122. The system shall record the closure date, time and responsible user.  
FR-WEB-123. The system shall update the Ticket Status to **Closed**.  
FR-WEB-124. The system shall notify the concerned Field Service User and authorized stakeholders upon ticket closure.  
**4\. Ticket and Quotation Status Management**  
The system shall maintain separate but interconnected status workflows for Tickets, Quotations and Material Releases.

**4.1 Ticket Status**

| Status | Description |
| :---- | :---- |
| Submitted | Ticket submitted through the mobile application. |
| Under Review | Ticket is being reviewed by the Web Application team. |
| Information Required | Additional information or corrections requested. |
| Quotation Preparation | Quotation is being prepared through the mobile application. |
| Pending Approval | Quotation is undergoing commercial and inventory approvals. |
| Awaiting Centre Acceptance | Formal quotation issued to the Centre Owner/Field Visit User in mobile application |
| Quotation Rejected | Centre Owner has rejected the quotation by Field Visit User in mobile application. |
| Approved | Centre Owner has accepted the quotation or Field Visit User in mobile application. |
| Material Pending Release | Accepted quotation awaiting material issue. |
| Partially Released | Some materials have been issued. |
| Materials Released | All approved material quantities have been issued. |
| Service In Progress | Service execution is in progress. |
| Ticket- Feedback  | Field Visit User in mobile application has submit the Feedback against to the ticket. |
| Completed | Service activities have been completed. |
| Closed | Ticket formally closed. |

**4.2 Quotation Status**

| Status | Description |
| :---- | :---- |
| Draft | Quotation being prepared. |
| Pending Accounts Approval | Awaiting Accounts review. |
| Accounts Rejected | Returned for commercial revision. |
| Accounts Approved | Commercial approval completed. |
| Pending Inventory Verification | Awaiting stock availability verification. |
| Inventory Rejected | Returned for inventory-related revision. |
| Inventory Approved | Material availability verified. |
| Issued for Acceptance | Formal quotation shared with Centre Owner/Field Visit User. |
| Rejected by Centre/Field Visit User  | Centre Owner/Field Visit User rejected the quotation. |
| Accepted | Centre Owner/Field Visit User accepted the quotation. |
| Revised | Quotation revision initiated. |
| Superseded | Previous revision replaced by a newer revision. |

**4.3 Material Release Status**

| Status | Description |
| :---- | :---- |
| Pending Release | Material awaiting physical issue. |
| Partially Released | Partial quantity issued. |
| Fully Released | Entire approved quantity issued. |
| Returned | Issued material returned and recorded through inventory. |

**System rule:** A Ticket ID may have multiple quotation revisions, and an accepted quotation may have multiple material issue transactions. The system shall maintain the relationships between these records without overwriting historical information.  
**5\. Complete End-to-End Process Workflow**  
**5.1 Ticket Creation and Approval Workflow**  
**MOBILE APPLICATION**  
Centre Selection → Equipment Identification → Service Purpose → Multiple Materials → Multiple Services → Service-Material Mapping  
**Review and Submit Ticket**  
Unique Ticket ID generated by Web Application  
**WEB APPLICATION – QUOTATION PREPARATION**  
Material Pricing \+ Service Charges \+ Contingency \+ Automatic GST Calculation  
**ACCOUNTS DEPARTMENT**  
Commercial Review and Approval  
Rejection → Return for Revision → Resubmission  
**INVENTORY ADMINISTRATOR**  
Stock Availability Verification Only  
No reservation or stock deduction  
**FORMAL QUOTATION ISSUANCE**  
PDF generated and shared with Field User and Centre Owner  
**CENTRE OWNER DECISION**  
Accept  
Reject  
Whole quotation only – no partial acceptance.  
**MATERIAL RELEASE**  
Recheck Stock → Physical Issue → Inventory Deduction → Release Notification  
**SERVICE EXECUTION AND TICKET CLOSURE**  
Record Completion → Update Material Consumption/Returns → Close Ticket  
**5.2 Quotation Rejection and Revision Workflow**  
**Quotation Rejected**  
Accounts / Inventory /Field Visit User /Centre Owner  
**Rejection Remarks Recorded**  
Reason and responsible user captured.  
**Quotation Returned for Revision**  
Same Quotation Number retained.  
**New Revision Created**  
R0 → R1 → R2 → R3  
Previous versions preserved.  
**Fresh Approval Workflow**  
Accounts → Inventory Verification →Field Visit User/Centre Owner Acceptance  
**6\. Notification and Alert Management**  
The system shall provide automatic notifications to relevant stakeholders whenever an important ticket, quotation, approval or inventory activity occurs.  
**6.1 Notification Recipients**

* Field Service User.  
* Reporting Manager, where applicable.  
* Quotation Preparer.  
* Accounts Department.  
* Inventory Administrator.  
* Centre Owner.  
* Authorized Anita Operations Team/Managers.

**6.2 Notification Matrix**

| Event | Field User | Reporting Manager | Accounts | Inventory Admin | Centre Owner |
| :---- | :---- | :---- | :---- | :---- | :---- |
| New ticket submitted | Yes | Yes | No | No | Optional |
| Ticket returned for correction | Yes | Yes | No | No | No |
| Quotation prepared | Yes | Optional | Yes | No | No |
| Accounts approval/rejection | Yes | Yes | Yes | Yes | No |
| Inventory verification approval/rejection | Yes | Yes | Optional | Yes | No |
| Formal quotation issued | Yes | Yes | No | No | Yes |
| Quotation accepted/rejected | Yes | Yes | Yes | Yes | Yes |
| Quotation revised | Yes | Yes | Yes | Yes | As applicable |
| Material release processed | Yes | Yes | No | Yes | No |
| Ticket closed | Yes | Yes | Optional | Optional | Yes |

**6.3 Notification Channels**  
The system shall support:

1. Mobile push notifications.  
2. Web application notifications.  
3. Email notifications.  
4. SMS notifications, wherever configured.

**6.4 Notification Information**  
Each notification shall include:

* Ticket ID.  
* Quotation Number and Revision, where applicable.  
* Centre Name.  
* Activity or event.  
* Previous and current status.  
* Action required.  
* Date and time.  
* Link to view the corresponding ticket or quotation.

The system shall maintain notification delivery records and retry failed notifications according to configured rules.  
**7\. Web Application – Ticket Management Dashboard and Reporting**  
The Anita Operations Web Application shall provide a centralized dashboard for monitoring the complete ticketing and quotation lifecycle.  
**7.1 Dashboard Summary**  
The dashboard shall display the following indicators:  
**Total Tickets**  
Total tickets generated  
**Pending Quotations**  
Under preparation or approval  
**Pending Accounts**  
Awaiting commercial approval  
**Inventory Verification**  
Awaiting availability check  
**Centre Acceptance**  
Awaiting quotation decision  
**Material Release**  
Pending or partially released  
**7.2 Dashboard Filters**  
The Web Application shall provide filters for:

* Date range.  
* Ticket ID.  
* Quotation Number.  
* Centre Name and Centre Code.  
* Geographical region.  
* Field Service User.  
* Reporting Manager.  
* Service Purpose.  
* Equipment Make and Model.  
* Material Code and Name.  
* Service Type.  
* Ticket Status.  
* Quotation Status.  
* Material Release Status.  
* Accounts Approver.  
* Inventory Administrator.

**7.3 Management Reports**  
The system shall provide the following reports:

1. Centre-wise ticket summary.  
2. Field Service User-wise ticket summary.  
3. Equipment-wise service ticket report.  
4. Material requirement report.  
5. Service-wise quotation report.  
6. Pending quotation approval report.  
7. Accounts approval and rejection report.  
8. Inventory availability and shortage report.  
9. Centre Owner acceptance and rejection report.  
10. Quotation revision history report.  
11. Material issue and release report.  
12. Ticket ageing and pending activity report.  
13. Ticket completion and closure report.  
14. Quotation value and business performance report.

The reports shall support date filters, search, sorting and export in Excel and PDF formats, subject to user permissions.  
**8\. User Roles and Access Control**  
The system shall implement role-based access control (RBAC) to ensure that users can access and perform only the activities authorized for their roles.

| User Role | Responsibilities and Access |
| :---- | :---- |
| Field Service User | Create tickets, identify equipment, select materials and services, submit requests and track progress and Accept Quotation. |
| Reporting Manager | Monitor tickets generated by reporting users, view progress and receive notifications. |
| Reporting Manager | Review submitted tickets, verify information and initiate quotation preparation. |
| Reporting Manager  | Prepare quotations, enter contingency, review pricing and submit for approval. |
| Accounts User | Review commercial details and approve or reject quotations. |
| Inventory Administrator | Verify stock availability, process physical material release and update inventory. |
| Centre Owner | View formal quotations and accept or reject the complete quotation. |
| Operations Manager | Monitor ticket lifecycle, approvals, performance and operational reports. |
| System Administrator | Manage users, roles, permissions, masters, workflows and system configurations. |

The system shall maintain an audit trail of all activities performed by users, including creation, modification, approval, rejection, revision, material issue and closure.  
**9\. Core Data Entities and Relationships**  
The following logical data structure is recommended for database design and API development.  
**9.1 Main Data Entities**

| Entity | Purpose |
| :---- | :---- |
| Centre Master | Stores approved centre information and geographical coordinates. |
| Equipment / Model Master | Stores equipment make, model and identification details. |
| Material Master | Stores approved materials, part numbers, HSN codes and pricing references. |
| Service Master | Stores available service types, charges and SAC codes. |
| Ticket Master | Stores the main ticket information. |
| Ticket Equipment | Maintains equipment associated with the ticket. |
| Ticket Material Details | Maintains multiple materials, quantities and requirement types. |
| Ticket Service Details | Maintains multiple services and service charges. |
| Service-Material Mapping | Maintains associations between services and materials. |
| Quotation Master | Stores quotation number, revision and commercial summary. |
| Quotation Material Details | Stores material prices, quantities and taxes. |
| Quotation Service Details | Stores service charges and taxes. |
| Quotation Approval | Maintains Accounts and Inventory approval records. |
| Quotation Revision History | Maintains previous and revised quotation versions. |
| Centre Acceptance | Stores Centre Owner acceptance/rejection information. |
| Material Issue Transaction | Maintains actual material issue and release records. |
| Inventory Transaction | Maintains stock deductions, returns and adjustments. |
| Notification Master | Stores notification details and delivery status. |
| Ticket Activity Log | Maintains complete ticket activity history. |

**10\. API Integration Requirements**  
The Mobile Application and Web Application shall communicate through secure, authenticated APIs.  
The following API groups are recommended.

| API Group | Purpose | Direction |
| :---- | :---- | :---- |
| Centre API | Retrieve approved centres and nearby centre information | Web → Mobile |
| Equipment API | Search and retrieve approved equipment/model information | Web → Mobile |
| Material API | Search and retrieve approved material master records | Web → Mobile |
| Barcode/OCR API | Identify equipment and materials from scanned images | Mobile → Identification Service |
| Part Number API | Identify equipment and materials from scanned images | Mobile → Identification Service |
| Service API | Retrieve available service master records | Web → Mobile |
| Ticket API | Submit and retrieve tickets | Mobile ↔ Web |
| Quotation API | Retrieve quotation and revision details | Web → Mobile |
| Approval API | Manage Accounts and Inventory approvals | Internal Web |
| Acceptance API | Field Visitor decisions | Mobile ↔ Web |
| Inventory API | Verify stock and process material issues | Internal Web |
| Notification API | Deliver notifications and status updates | Web → Mobile |
| Tracking API | Retrieve ticket activity and status history | Web → Mobile |

**API implementation requirements:**

1. All APIs shall use secure authentication and authorization.  
2. Data exchange shall use a defined JSON structure.  
3. Every ticket and transaction shall have a unique system identifier.  
4. API responses shall include success/failure status and appropriate error messages.  
5. The system shall implement duplicate-submission prevention using idempotency controls.  
6. The system shall maintain API transaction logs for troubleshooting.  
7. The mobile application shall synchronize ticket and quotation status with the Web Application.  
8. Sensitive commercial information shall be accessible only to authorized roles.

**11\. Business Rules and System Controls**  
The following rules shall be treated as mandatory development constraints.

| Rule ID | Business Rule |
| :---- | :---- |
| BR-01 | Only approved and active centres can be selected for new tickets. |
| BR-02 | Only approved Material Master records can be selected. |
| BR-03 | Equipment identification shall support Barcode, QR and OCR/part number . |
| BR-04 | A ticket may contain multiple materials. |
| BR-05 | Each material shall have a requirement type: Placement, New or Damage. |
| BR-06 | A ticket may contain multiple service entries. |
| BR-07 | Services shall not have a quantity field. |
| BR-08 | Each service shall have one service charge. |
| BR-09 | Services may be associated with multiple materials. |
| BR-10 | The mobile application shall not calculate commercial quotations. |
| BR-11 | All quotations shall be generated through the Web Application. |
| BR-12 | GST shall be calculated automatically using applicable HSN/SAC tax classifications and rules. |
| BR-13 | Accounts approval shall precede Inventory verification. |
| BR-14 | Inventory approval shall only verify stock availability, without reservation or deduction. |
| BR-15 | Formal quotation issuance shall require both Accounts and Inventory approvals. |
| BR-16 | Centre Owner/Field Visitor User acceptance/rejection shall apply to the complete quotation. |
| BR-17 | Partial quotation acceptance shall not be permitted. |
| BR-18 | Revisions shall retain the original Quotation Number. |
| BR-19 | All quotation revisions shall be maintained as separate historical versions. |
| BR-20 | Revised quotations shall undergo the applicable approval process again. |
| BR-21 | Material release shall require an accepted quotation. |
| BR-22 | Stock deduction shall take place only upon actual physical material issue. |
| BR-23 | Stock availability shall be rechecked immediately before physical issue. |
| BR-24 | Partial physical material releases shall be supported against accepted quotations. |
| BR-25 | All approval, revision and inventory activities shall maintain an audit trail. |
| BR-26 | Accepted quotations shall be locked against unauthorized changes. |
| BR-27 | Subsequent changes to accepted quotations shall require an authorized amendment and reapproval process. |

**12\. Non-Functional Requirements**  
In addition to the functional requirements, the following technical requirements shall be considered.

| Category | Requirement |
| :---- | :---- |
| Performance | Common mobile screens and API operations should respond within an acceptable configured response time under normal load. |
| Scalability | The system shall support increasing numbers of users, centres, tickets, materials and transactions. |
| Security | Role-based access, secure authentication and encrypted communication shall be implemented. |
| Availability | The system shall provide reliable access to authorized mobile and web users. |
| Data Integrity | Ticket, quotation, approval and inventory records shall maintain transactional consistency. |
| Auditability | All important user actions and system transactions shall be logged. |
| Compatibility | Mobile application shall support the agreed Android/iOS versions and device configurations. |
| Usability | The mobile interface shall be optimized for field operations and minimal manual data entry. |
| Synchronization | Ticket and quotation information shall synchronize with the Web Application. |
| Error Handling | The system shall provide meaningful error messages and recovery options. |
| Backup | Database backup and recovery mechanisms shall be implemented. |
| File Management | Equipment images, scanned documents and quotation PDFs shall be securely stored. |
| Notification | Notification delivery shall support retry mechanisms and delivery status tracking. |

**13\. Acceptance Criteria – Development and Testing**  
The following criteria shall be used for functional testing and User Acceptance Testing (UAT).

| Test ID | Test Scenario | Expected Result |
| :---- | :---- | :---- |
| TC-001 | Open centre selection screen | Five nearest approved centres displayed by default, when GPS is available. |
| TC-002 | Search for a centre | Matching approved centres displayed. |
| TC-003 | Scan equipment barcode | Matching equipment details retrieved from Material Master. |
| TC-004 | Scan QR code | Matching equipment details retrieved. |
| TC-005 | Capture equipment identification image | OCR extracts identification information and searches Material Master. |
| TC-006 | Select multiple materials | All selected materials displayed against the ticket. |
| TC-007 | Select Placement/New/Damage | Requirement type stored against each material. |
| TC-008 | Select multiple services | All selected services displayed separately. |
| TC-009 | Enter service quantity | No service quantity field shall be available. |
| TC-010 | Associate services with materials | Correct service-material mapping maintained. |
| TC-011 | Submit ticket | Unique Ticket ID generated and acknowledged. |
| TC-012 | Prepare quotation | Material and service details populated automatically. |
| TC-013 | Calculate GST | GST calculated based on applicable HSN/SAC configuration. |
| TC-014 | Submit Accounts approval | Quotation appears in Accounts work queue. |
| TC-015 | Reject quotation | Mandatory rejection remarks captured and quotation returned for revision. |
| TC-016 | Verify inventory | Current availability displayed without reserving or deducting stock. |
| TC-017 | Issue formal quotation | PDF generated after both required approvals. |
| TC-018 | Reject quotation by Centre Owner | Complete quotation rejected; partial rejection unavailable. |
| TC-019 | Revise quotation | Same Quotation Number retained and revision number incremented. |
| TC-020 | Reapprove revised quotation | Applicable approval workflow initiated again. |
| TC-021 | Accept quotation | Accepted revision locked and material release initiated. |
| TC-022 | Attempt release without acceptance | System prevents material release. |
| TC-023 | Recheck inventory before release | Latest available stock displayed. |
| TC-024 | Release material | Actual issued quantity deducted from inventory. |
| TC-025 | Release materials partially | Issued and pending quantities tracked separately. |
| TC-026 | Repeat same issue transaction | Duplicate stock deduction prevented. |
| TC-027 | Close ticket | Closure details and activity history recorded. |
| TC-028 | View mobile ticket tracking | Latest ticket and quotation statuses displayed. |

**14\. Recommended Development Modules and Implementation Sequence**  
For development planning, the requirements should be divided into the following implementation modules.

| Phase | Development Module | Application |
| :---- | :---- | :---- |
| 1 | Centre Selection and GPS Integration | Mobile \+ Web API |
| 2 | Equipment Identification – Barcode, QR and OCR/Part number | Mobile \+ Identification Service |
| 3 | Approved Model and Material Master Integration | Mobile \+ Web |
| 4 | Multiple Material Selection and Requirement Types | Mobile |
| 5 | Multiple Service Selection and Service-Material Mapping | Mobile |
| 6 | Ticket Creation, Submission and Registration | Mobile \+ Web |
| 7 | Ticket Management and Review | Web |
| 8 | Quotation Preparation and Pricing | Web |
| 9 | HSN/SAC and Automatic GST Calculation | Web |
| 10 | Accounts Approval Workflow | Web |
| 11 | Inventory Availability Verification | Web |
| 12 | Formal Quotation Generation and PDF | Web |
| 13 | Quotation Revision and Version Control | Web |
| 14 | Material Issue and Inventory Update | Web |
| 15 | Ticket Closure and Completion | Mobile \+ Web |
| 16 | Notifications and Ticket Tracking | Mobile \+ Web |
| 17 | Dashboard, Reports and Audit Trail | Web |

**15\. Final Expected Business Outcome**  
The proposed Ticketing Module shall establish an integrated service request and commercial approval management system for Anita Operations.  
The complete process shall ensure:

* Field service users can create tickets quickly using mobile devices.  
* Equipment and material identification is standardized through the approved master database.  
* Multiple materials and services can be requested under one ticket.  
* Every service can be mapped to its associated materials.  
* Commercial pricing and GST calculations remain centralized in the Web Application.  
* Accounts and Inventory teams have separate approval responsibilities.  
* Centre Owners/Field Visitor User have a clear and controlled quotation acceptance process.  
* Quotation revisions remain traceable under the same Quotation Number.  
* Inventory stock is not prematurely reserved or deducted.  
* Physical material issue and stock deduction are accurately recorded.  
* Management can monitor the entire ticket lifecycle through centralized dashboards and reports.   
  ![][image1]

[image1]: <data:image/png;base64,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>