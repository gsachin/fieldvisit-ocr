# Owner's answer key (do not send with the prompts)

Use after each reply to see what the reviewer missed.

**How these were checked:** public repo at commit 4fbebff, run locally with made-up data. Fonts came from a package instead of Google Fonts. The live deployment was **not** tested. "Seen" = observed in the running app. "Code" = read in the source only.

## Prompt 1: first use and navigation

- field_visitor, inventory_user and website_admin land on No access. (Seen)
- All four menu links show to every role. There is no overview page or pending count. (Seen)
- Which pages open for which role matches the role table in Prompt 0. (Seen)
- Waiting work is called Pending, Pending Approval or Proposed. The menu says "Approvals", the page "Centre approvals". (Seen)
- Accounts created by registration or the command-line tool also show "Field visitor" under the name. (Seen locally)

## Prompt 2: sign in and access

- "Sign in with another account" on No access returns to No access. Only the sidebar "Sign out" works. (Seen)
- A wrong password clears the phone number. (Seen)
- A UK number typed without +44 fails; 10 and 11 digit numbers are treated as Indian. (Seen)
- A missing page shows a bare "404 This page could not be found". (Seen)
- The headline covers centres only; the example is +91; there is no show-password or forgot-password help. (Seen)
- No access tells inventory and website users to ask for other roles. (Seen)

## Prompt 3: centre approval

- Newest requests are listed first, so the oldest are at the bottom and drop off after 100. (Code)
- No search, sort or paging. (Code)
- At 1440×900, Approve is on screen but Possible duplicates starts below the fold. At 900 px wide, Approve is far down the page. (Seen)
- Approve and Reject act at once. The return note is checked only after submit; no typed text is lost, because it fails only when empty. (Seen)
- An update request says "This looks like a new centre" under Possible duplicates. (Seen)
- An update request has no submission link and no evidence in the test data. (Seen)
- A likely duplicate offers only Approve, Return or Reject. Match reasons read as "name token overlap 1.00". (Seen)
- Empty values are centred and break the table's row lines (`empty` CSS class collision). (Seen)
- The success banner names no request and links to no record. (Seen)
- The submission page repeats fields and evidence; its breadcrumb sends website_admin to No access. (Seen)

## Prompt 4: centre directory

- Search matches the name only; phone, district and PIN return nothing. (Seen)
- No filters, sorting or paging; 100 limit. (Code)
- No visits, equipment or change history linked; the page's only link goes back to the list. (Seen)
- Address comes before contact; internal ID, version and "confirmed" are shown unexplained. (Seen)

## Prompt 5: service visits

- A returned visit shows "Awaiting Information" while "Approval state" says "Returned". (Seen)
- No Returned or Rejected filter; such visits appear only under All. (Seen)
- Reject needs no note or confirmation. (Seen)
- No search; newest first; 100 limit. (Code)
- Materials on a visit are not links. (Seen)
- One long column; coordinates with no map link. (Seen or code)

## Prompt 6: materials and stock

- The movement page shows no before and after stock. (Seen)
- "Proposed" in the stock table is a bare signed number such as -3. (Seen)
- A decided movement leaves the page, and there is no history list. (Seen)
- Reject needs no note or confirmation. (Seen)
- The ticket link sends inventory_user to No access. (Seen)
- Movement type shows as lowercase "used". (Seen)
- No search or low-stock signal. (Code)

## Across the app

- Dates set no time zone, so they follow the server's clock and show no zone. (Code)

## For the developer

- The backend already supports district and PIN filters for centres, and paging for lists. These need only frontend work.
- Phone search, text search in queues and oldest-first sorting need backend changes.
