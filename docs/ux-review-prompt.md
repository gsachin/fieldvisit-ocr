# UX review prompt pack: Anita Medical Systems operations dashboard

## How to use this pack (owner only; do not send this section)

1. Send **Prompt 0** once, then Prompts 1 to 7 **one at a time, in order**. Read each reply before sending the next.
2. If a prompt goes to a new chat or a new person, send Prompt 0 with it. For Prompt 7, also attach all earlier replies.
3. Send passwords separately.
4. Hold back `ux-review-checklist.md`. After each reply, compare it with that prompt's section and ask about anything missed.
5. If the reviewer is an AI, it needs a real browser. The live address refused a plain page-fetch tool.

**Before you start**

- Use a deployment with test data only, and change its example secrets and shared passwords.
- Check the URL works. A trycloudflare address is temporary.
- Record the deployed commit: ________
- Approvals and rejections cannot be undone. Load enough data, or reset between reviewers:

| Prompt | Data needed |
|---|---|
| 1, 3 | 5 or more pending centre requests, including a likely duplicate and an update; some approved, returned and rejected |
| 4 | Several approved centres in different districts, one updated after approval |
| 5 | 5 or more visits awaiting approval; others approved, in progress, returned, rejected and completed with feedback |
| 6 | 5 or more pending material movements with slip photos; some decided; stock in more than one location |

Use realistic photos. Add over 100 records to one list if you want paging tested.

---

## Prompt 0: shared context

You are a senior UX designer reviewing an internal web dashboard. The Android field app is out of scope.

Users say the dashboard looks unprofessional, the workflow feels cluttered, and they cannot understand it by looking at it and moving around it.

**Product.** Anita Medical Systems field service. Field visitors use a mobile app to record medical-service centres, equipment, service visits (called tickets), materials used and completion evidence. Office staff use the dashboard to approve what comes in and to look up approved centres.

**Workflow**

- Centre: captured on mobile → approved, returned or rejected → centre master.
- Visit: ticket raised → manager approves, returns or rejects (some service types need no approval) → visit, materials → inventory approves or rejects each material (stock changes on approval) → owner verification, notes and evidence → completed → feedback.
- A visit cannot be completed while any of its materials is still waiting for inventory.

**Roles**

| Role | Main job | Intended pages |
|---|---|---|
| reporting_manager | Approve centres and visits | approvals, tickets, centres, submissions |
| master_data_admin | Keep centre data correct | all |
| inventory_user | Approve materials, check stock | inventory, centres, submissions |
| website_admin | Look up approved centres | centres, submissions |
| system_admin | Everything | all |
| field_visitor | Mobile app only | none |
| accounts | Unknown; report what you see | unknown |

Assume office staff on a laptop who use it daily and have had no training.

**Access.** https://careful-green-thickness-craps.trycloudflare.com

system_admin +919812345678 · field_visitor +919876543210 · reporting_manager +919700000001 · master_data_admin +447700900003 · inventory_user +447700900004 · website_admin +447700900005 · accounts +447700900006

**Rules**

- This is test data. Decisions cannot be undone, so use as few items as you need and list what you changed.
- Review with the role that does the job. Use system_admin only to reach pages or compare.
- Report only what you saw. Label anything else **Inferred** or **Not tested**.
- Test at 1440×900 and 1366×768, and once in a window about 900 px wide.
- Recommendations must be specific (label, order, layout or flow) and buildable in Next.js with plain CSS. Mark each **Frontend only**, **Needs backend** or **Unsure**.

**Check on every page**

- Visual quality: hierarchy, alignment, spacing, type, colour, density. Name exactly what looks unprofessional.
- Accessibility (WCAG 2.2 AA): contrast, keyboard use, visible focus, labels, target size, reliance on colour.
- States: empty, loading, error, success.
- Wording: jargon, internal IDs and codes, date, time and time zone, phone formats.

**Reply format for each prompt**

1. For each page: one sentence on what you think it is for, written after 5 seconds and before exploring.
2. Tasks: success or failure, clicks, where you hesitated.
3. Findings table: ID | Severity | Role | Steps and what happens | Why it hurts | Recommendation | Frontend/Backend | Effort | Screenshot
4. A simple wireframe for any page with a Blocker or Major finding.
5. Your top 3 changes, in order.

Severity: **Blocker** = task cannot be finished, or a wrong irreversible decision is likely. **Major** = fails for some users or needs a workaround. **Minor** = slows or confuses. **Cosmetic** = appearance only.
Effort: **S** under 1 day, **M** 1 to 3 days, **L** over 3 days.
Start IDs with the prompt number (1-01, 2-01). Do only the prompt you are given, then stop.

---

## Prompt 1: first use and navigation (whole app)

Do this first, before studying any page.

For each role, sign in and explore for a few minutes without instructions. Answer:

1. Where am I, and what is this for?
2. What needs my action today?
3. What do I do next?
4. Did I get stuck, and how did I get out?

Then assess the menu (names, order, grouping, what each role sees), each role's first screen, whether a home page with pending work is needed, how pages link to each other, and whether the same thing is always called the same name.

**Deliver also:** a role-by-page table of what opens and what does not, a proposed sitemap, and the menu and landing page for each role. Skip the per-page wireframes for now.

---

## Prompt 2: sign in and access (`/login`, `/no-access`)

Tasks:

1. Sign in with a wrong password, then with an empty form. Recover.
2. Enter a phone number in the different ways a user might type it.
3. Sign out, and switch from one account to another.
4. Sign in with a role that has no pages, and find your way out.
5. Open an address that does not exist.

Assess whether a new user learns what the product does and who it is for, whether the page earns trust, how errors are explained, and what happens if a password is forgotten.

Note: sign-in attempts are limited to 10 a minute per phone number. Test failures on the accounts number so you do not block others.

---

## Prompt 3: centre approval (`/queue`, `/queue/{id}`, `/submissions/{id}`)

Role: reporting_manager.

Tasks:

1. Find the request that has waited longest.
2. Find the request for a particular centre or district.
3. Decide whether a new centre is genuine and not already on record. If it may be a duplicate, do what you would do at work.
4. Check an update to an existing centre and say exactly what changes.
5. From a new-centre request, open the full submission, then return to your decision.
6. Return one request for correction, then find it again.

Assess the list (scanning, columns, filters, urgency), the order of information before deciding, comparison of recorded values with the photo, duplicate information, button priority and safety, feedback after a decision, and whether the submission page needs to exist separately.

---

## Prompt 4: centre directory (`/centres`, `/centres/{id}`)

Roles: website_admin, then reporting_manager.

Tasks:

1. Find a centre by name, then by phone number, district and PIN.
2. Say whom to call, where the centre is, its hours and its services.
3. Say whether the record is up to date and what changed last.
4. Find the visits made to this centre.

Assess search, filters, columns, the order of information, what "Version", "Approved" and "Verification" mean to a user, and what users would expect to see or do here.

---

## Prompt 5: service visits (`/tickets`, `/tickets/{id}`)

Role: reporting_manager.

Tasks:

1. Find the visits that need your decision.
2. Approve one.
3. Return one for correction, then find it again.
4. Find one visitor's visit to one centre.
5. For one visit in progress and one completed, say what stage it is at, who acts next, and where the materials, evidence and feedback are.

Assess filters, columns, status words and colours, how this differs from centre approvals, the order of the detail page, whether a progress indicator or tabs would help, how approval, ticket status and owner verification relate, and how location is shown.

---

## Prompt 6: materials and stock (`/inventory`, `/inventory/{id}`)

Role: inventory_user.

Tasks:

1. Find the movements waiting for you.
2. For one, check the slip against the quantity and say what stock will be after approval. Then approve it.
3. Reject another.
4. Find the movement you just approved.
5. Find the stock of one material at one location.
6. Open the visit that a movement belongs to.

Assess whether pending work and stock belong on one page, column names, signs and units, search, low-stock visibility, comparison of slip and entry, safety of the decision, and history.

---

## Prompt 7: synthesis

Use your earlier findings, which are attached. Merge duplicates and keep their IDs.

Deliver:

1. The 10 most important problems, ranked by user impact, with effort shown.
2. Quick wins (under a day) and larger redesign items, listed separately.
3. Final sitemap, and menu and landing page for each role.
4. Redesigned flow and wireframes for the three core jobs: approve a centre, approve a visit, approve a material movement. Show how work passes between manager and inventory.
5. A short style guide: type, spacing, colour, status words and colours, buttons, tables, states, wording.
6. A test plan with at least 5 real users: tasks, success rate, time on task and an ease-of-use score, before and after.
