# Feature 1: Selection of Service Type – Business Development (BD)

**1\. User Story**  
**As a mobile app user,** I should be able to select a Service Type from a dropdown list so that the mobile application can dynamically display the relevant screens and fields based on the selected service type.  
**2\. Functional Requirements**  
**2.1 Selection of Service Type**

1. The mobile application shall provide a dropdown list to allow users to select a Service Type.  
2. The dropdown list shall dynamically fetch and display all **Active** service types configured in the Anita Operations Web Application.  
3. Only service types marked as **Active** in the web application shall be displayed in the mobile application. **Reference:** [Service Types – Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/admin/service-types?utm_source=chatgpt.com)  
4. Once the user selects a Service Type, the mobile application shall dynamically render the corresponding screen based on the configuration and fields associated with the selected Service Type.

**3\. Business Development (BD) – Functional Requirements**  
When the user selects **Business Development (BD)** as the Service Type, the mobile application shall open the Business Development screen and display the following sections:  
**3.1 Services**  
a. The application shall retrieve and display all services currently configured against the selected centre in the Anita Operations Web Application.  
b. For example, if the selected centre is **BAG**, the application shall display all services associated with that centre, such as X-Ray, PET Scan, etc.  
c. The application shall provide the following options to the user:

* Add new services.  
* Edit existing services.  
* Update the service information.

**3.2 Other Information (Proposed Corrections)**  
a. The application shall display the following question to the user:  
**"Is there any information other than Services that you would like to update?"**  
b. If the user selects **Yes**, the application shall display all fields configured under the **Propose Correction** section of the Anita Operations Web Application. **Reference:** [Centre Details – Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/centres/e6e503e5-d0f4-4807-bfe2-d2c266cc4d95?utm_source=chatgpt.com)  
c. The fields and their corresponding values shall be fetched from the web application for the selected centre.  
d. The user shall be allowed to edit the values of these fields and submit the proposed corrections.  
e. Updating these fields shall be optional. The user shall be allowed to proceed without making any changes. **Reference:** [Centre Details – Anita Operations](https://carol-kits-stars-menu.trycloudflare.com/centres/e6e503e5-d0f4-4807-bfe2-d2c266cc4d95?utm_source=chatgpt.com)  
**3.3 Expected Application Behaviour**

| Scenario | Expected System Behaviour |
| :---- | :---- |
| User opens Service Type dropdown | Display all Active service types. |
| User selects Business Development (BD) | Open the BD-specific screen. |
| User selects a centre | Display services associated with that centre. |
| User selects Add Services | Allow the user to add additional services. |
| User selects Edit Services | Allow the user to modify existing services. |
| User selects Yes for other information | Display fields under Propose Correction. |
| User edits proposed correction fields | Allow the user to update the values. |
| User does not want to update other information | Allow the user to proceed without changes. |

**Implementation Note:** The mobile application should use the web application's existing configuration and data through appropriate APIs. Service types, centre-specific services, and proposed correction fields should not be hardcoded in the mobile application.

**3.4 Business Lead Tracking, Monitoring and Notifications**  
**User Story \- As a Business Development mobile app user,** I should be able to submit and track business leads, including proposed new services, equipment requirements, and centre-level business opportunities, so that the lead can be reviewed, assigned, monitored, and followed up by the concerned reporting manager and Anita's associated Business Development owner.  
The system should also notify all relevant stakeholders about lead creation, status changes, assignments, follow-ups, and actions required.  
**3.4.1 Business Lead Creation and Registration**

1. Once the user completes the Business Development (BD) form, the mobile application shall provide an option to submit the business lead.  
2. The system shall generate a unique Business Lead ID for every submitted lead.  
3. The lead shall be registered in the Anita Operations Web Application.  
4. The system shall capture the following information:  
   * Lead ID.  
   * Centre name and centre ID.  
   * Service type (Business Development – BD).  
   * Existing services.  
   * Proposed additional services.  
   * Proposed equipment requirements.  
   * Proposed corrections to centre information.  
   * Lead description and business opportunity details.  
   * Lead created by (mobile app user).  
   * Creation date and time.  
   * Reporting manager.  
   * Associated Anita Business Development owner.  
   * Current lead status.  
5. The submitted lead and its associated information shall be accessible through the Anita Operations Web Application for tracking and monitoring.

**3.4.2 Anita Business Catalogue Integration**  
The system shall integrate the Business Development lead process with Anita's existing business catalogue, including its business categories, services offered, and associated equipment.

1. The application shall retrieve relevant business categories from Anita's business catalogue.  
2. Based on the proposed services or equipment, the system shall identify and display relevant:  
   * Anita business categories.  
   * Existing services offered by Anita.  
   * Related diagnostic and healthcare services.  
   * Associated equipment and instruments.  
   * Relevant products or service offerings.  
3. The system shall allow the user to map proposed services and equipment requirements to the relevant Anita business categories and existing offerings.  
4. If a proposed service or equipment item is not available in the existing catalogue, the system shall allow the user to mark it as a **New Business Opportunity / New Catalogue Requirement**.  
5. The Anita BD owner shall be able to review the proposed opportunity and determine the appropriate business category, service, or equipment association.  
6. The system shall maintain the relationship between the business lead, proposed services, equipment, and corresponding catalogue entries.

**3.4.4 Business Lead Tracking and Monitoring – Web Application**  
The Anita Operations Web Application shall provide a centralized Business Lead Management module to track, monitor, review, and manage all business leads submitted through the mobile application.  
The module shall provide the following functionalities:  
**A. Lead Management Dashboard**  
The web application shall display a centralized dashboard containing:

* Total business leads generated.  
* New leads submitted.  
* Leads pending for review.  
* Leads assigned to BD owners.  
* Leads under evaluation.  
* Leads requiring additional information.  
* Leads converted into business opportunities.  
* Leads approved, rejected, or closed.  
* Centre-wise and region-wise lead distribution.  
* User-wise and reporting-manager-wise lead performance.

**B. Lead Details and Monitoring**  
For every business lead, the system shall display:

1. Unique Business Lead ID.  
2. Centre details and location.  
3. Lead originator's details.  
4. Reporting manager's details.  
5. Anita BD owner's details.  
6. Proposed services and equipment.  
7. Related Anita business categories and catalogue offerings.  
8. Business opportunity description.  
9. Lead status and priority.  
10. Comments, observations, and remarks.  
11. Assigned owner and follow-up responsibility.  
12. Lead creation date and last updated date.  
13. Complete lead activity and status history.

**C. Lead Assignment and Workflow**  
The authorized Anita administrator or BD manager shall be able to:

* Review newly submitted business leads.  
* Assign or reassign leads to the concerned Anita BD owner.  
* Change lead priority.  
* Request additional information from the mobile app user.  
* Add comments and observations.  
* Update lead status.  
* Record follow-up activities and outcomes.  
* Mark leads as converted, rejected, or closed, with appropriate remarks.

**3.4.5 Business Lead Status and Lifecycle**  
The system shall maintain the following lead lifecycle:

| Status | Description |
| :---- | :---- |
| Draft | Lead information saved but not submitted. |
| Submitted | Lead successfully submitted from the mobile app. |
| Under Review | Lead is being reviewed by the reporting manager or Anita BD team. |
| Assigned | Lead assigned to an Anita BD owner. |
| In Progress | BD owner is evaluating or pursuing the opportunity. |
| More Information Required | Additional information requested from the mobile app user. |
| Qualified | Business opportunity identified as a potential opportunity. |
| Converted | Lead converted into an actual business opportunity. |
| Rejected | Lead rejected with reasons. |
| Closed | Lead process completed. |

The system shall maintain a complete audit trail of all status changes, assignments, comments, and follow-up activities.  
**3.4.6 Mobile App and Web Application Notifications**  
The system shall generate automatic notifications to the relevant stakeholders whenever an important event occurs in the business lead lifecycle.  
**Notification recipients:**

1. Mobile app user who generated the lead.  
2. User's reporting manager.  
3. Associated Anita Business Development owner.  
4. Other authorized stakeholders, wherever applicable.

**Notification events and triggers:**

| Event / Activity | Mobile User | Reporting Manager | Anita BD Owner |
| :---- | :---- | :---- | :---- |
| New lead submitted | Yes | Yes | Yes |
| Lead assigned to BD owner | Yes | Yes | Yes |
| Lead status changed | Yes | Yes | Yes |
| Additional information requested | Yes | Yes | Yes |
| Lead comments or remarks added | Yes | Yes | Yes |
| Follow-up scheduled | Yes | Yes | Yes |
| Lead qualified | Yes | Yes | Yes |
| Lead converted | Yes | Yes | Yes |
| Lead rejected or closed | Yes | Yes | Yes |

**Notification channels:**

* In-app notifications.  
* Mobile push notifications.  
* Email notifications.  
* SMS notifications, wherever configured.

Each notification should contain the Business Lead ID, centre name, relevant activity, current status, action required (if any), and a link to view the lead details.  
**3.4.7 Business Lead Follow-up and Activity Management**  
The web application shall provide a follow-up management facility to ensure that no business opportunity remains unattended.  
The Anita BD owner shall be able to:

* Schedule the next follow-up date.  
* Record discussions with the centre or lead originator.  
* Add meeting notes and observations.  
* Record customer/centre requirements.  
* Update the opportunity progress.  
* Record estimated business potential, wherever available.  
* Identify pending actions and responsible persons.

The mobile app user and reporting manager shall be able to view the progress and follow-up status of their submitted leads, subject to access permissions.  
**3.4.8  Role-Based Access and Visibility**

| User Role | Access and Responsibilities |
| :---- | :---- |
| Mobile App User | Create leads, submit proposed services/equipment, view own leads and track progress. |
| Reporting Manager | View leads generated by reporting users, monitor progress, provide comments and follow up. |
| Anita BD Owner | Review assigned leads, map catalogue offerings, manage follow-ups and update lead status. |
| Anita BD Manager / Administrator | View all leads, assign owners, monitor performance and generate reports. |

**3.4.9 Expected End-to-End Business Process**  
**Business Development Lead Workflow**

1. **Mobile App – Lead Generation**

User selects BD service type, selects centre, reviews existing services and proposes additional services, equipment or corrections.

2. **Catalogue Mapping**

System identifies related Anita business categories, existing services and associated equipment from the business catalogue.

3. **Lead Submission**

User submits the lead. System generates a unique Lead ID and registers it in the web application.

4. **Automatic Notifications**

Mobile user, reporting manager and associated Anita BD owner receive notifications.

5. **Web Application – Lead Review and Assignment**

Anita BD team reviews the lead and assigns the concerned BD owner.

6. **Evaluation and Follow-up**

BD owner evaluates the opportunity, communicates with stakeholders and updates follow-up activities.

7. **Lead Status and Progress Monitoring**

Mobile user and reporting manager receive updates on the lead's progress.

8. **Business Opportunity Conversion**

Qualified leads are converted into business opportunities, with the final outcome recorded in the web application.  
**3.4.10 Additional Reporting Requirements**  
The Anita Operations Web Application shall provide reports with filters for:

* Date range.  
* Centre and geographical location.  
* Business category.  
* Proposed services.  
* Proposed equipment.  
* Lead originator.  
* Reporting manager.  
* Anita BD owner.  
* Lead status.  
* Lead priority.  
* Converted versus non-converted leads.

The system should also provide export functionality in Excel and PDF formats.  
**3.4.11 Important Implementation Considerations**

1. **Single source of truth:** All lead information should be maintained centrally in the Anita Operations Web Application and synchronized with the mobile application through APIs.  
2. **Catalogue integration:** The system should dynamically retrieve Anita's business categories, services and equipment catalogue instead of maintaining duplicate hardcoded lists in the mobile application.  
3. **Lead traceability:** Every lead must have a unique ID and a complete history of activities.  
4. **Notification reliability:** Notifications should be generated through configurable notification rules, with delivery status and retry mechanisms.  
5. **Duplicate lead detection:** The system should identify potentially duplicate leads for the same centre and proposed service/equipment.  
6. **Data security:** Users should only access leads permitted by their assigned roles and reporting hierarchy.  
   

