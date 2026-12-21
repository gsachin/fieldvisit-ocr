# Regression Runbook — Android · Sign-in, Server Settings and Session

| Item | Value |
|---|---|
| Runbook ID | `RB-AND-ACCESS` |
| Platform | Anita Field Visit Android app (debug build, emulator or device) |
| Module | Launch, sign in, server URL, connection test, session restore, sign out |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | FR-001–FR-005 auth, UAT-28/29 |
| Related runbooks | `runbook-index.md`, `runbook-android-centre-capture.md` |

## 1. What you are testing

The Android app signs in with the same phone/password account as the dashboard and stores the
session token on the device. Before first use (or after resetting the endpoint) you configure the
**Server URL**. Settings also shows the signed-in account/roles, tests the server connection and
signs out. The app does **not** store the dashboard service key.

## 2. Before you start

### App installation

1. Build/install the debug APK (test lead):
   ```bash
   cd android
   ./gradlew :app:assembleDebug
   ```
   APK: `android/app/build/outputs/apk/debug/app-debug.apk`. Install on an emulator or device
   (Android Studio Run, or `adb install -r app/build/outputs/apk/debug/app-debug.apk`).
2. Ensure the local backend is running: `http://127.0.0.1:18010/health` returns `status: ok`.
3. Server URL to use in the app:
   - Android **emulator**: `http://10.0.2.2:18010`
   - Physical device over USB: run `adb reverse tcp:18010 tcp:18010` on the laptop, then use
     `http://127.0.0.1:18010` in the app.
   - Debug builds allow `http://` for `localhost`, `127.0.0.1` and `10.0.2.2` only. Other hosts
     must be HTTPS and on the approved host allow-list.

### Accounts

| Role | Account | Password |
|---|---|---|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` |

All accounts are local-dev synthetic fixtures. Never enter real customer data.

### Resetting the app

If you need a clean app state, clear app data from Android settings (Settings → Apps → Anita
Field Visit → Storage → Clear storage) or uninstall/reinstall the APK. This removes the stored
session and server URL.

---

## 3. Test cases

### RT-AND-ACC-01 — First launch and password sign-in (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** App freshly installed or app data cleared; backend running; emulator/device
  online.
- **Steps:**
  1. Tap the **Anita Field Visit** app icon to launch.
  2. Confirm the login screen shows **Field service**, the text **Sign in with the account issued
     by your service manager.**, and cards **Account** (fields **Phone number**, **Password**) and
     **Server** (field **Server URL**).
  3. In **Server URL**, enter the correct URL from §2 (`http://10.0.2.2:18010` for emulator).
  4. In **Phone number**, enter `+919876543210`; in **Password**, enter `FieldDevPassw0rd!`.
  5. Tap **Sign in**. If a **Sign in with identity provider** button is also shown, ignore it
     (password sign-in is the primary path).
  6. Wait for the loading state to finish.
  7. Confirm the **Field service** home screen opens with a greeting, your name **Field Visitor Dev**,
     a gradient card **NEW CENTRE** with button **Capture a centre**, and cards **Start a service
     ticket**, **My tickets**, **My proposals** and **How a visit works**.
- **Expected result:** Sign-in succeeds; the home screen opens; the top-right gear icon opens
  Settings later. No token or service key is shown in the UI.
- **Evidence:** Screenshot of the home screen; short screen recording optional.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-ACC-02 — Invalid credentials and missing fields show clear errors (P1)

- **Role:** none (signed out)
- **Precondition:** On the login screen (sign out if needed).
- **Steps:**
  1. Leave both fields blank and tap **Sign in**.
  2. Confirm a warning banner appears: **Enter your phone number and password.**
  3. Enter phone `+919876543210` and password `WrongPassword1!`, tap **Sign in**.
  4. Confirm a warning banner appears: **The phone number or password is incorrect.**
  5. Enter a server URL with a path, for example `https://api.example.com/v1`; with a valid
     phone/password tap **Sign in**.
  6. Confirm the banner explains the server URL must be a valid HTTPS URL without a path or query.
  7. Restore the correct server URL and do not sign in yet.
- **Expected result:** Each invalid input shows a plain-language warning banner; no session is
  created; the app stays on the login screen.
- **Evidence:** Screenshot of the incorrect-password banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-ACC-03 — Settings: account, roles, connection test and server URL (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Signed in from RT-AND-ACC-01.
- **Steps:**
  1. On the home screen tap the **Settings** gear icon (top right).
  2. Confirm the **Settings** screen title and subtitle **Account and server**.
  3. Under **Signed in**, confirm your name **Field Visitor Dev**, phone `+919876543210`, and
     the role line **Field visitor**. Confirm there is a **Sign out** button.
  4. Under **Server**, confirm the status pill (**Not tested** initially), the **Server URL**
     field with the URL you used, and buttons **Test connection**, **Save server URL**,
     **Reset to build default**.
  5. Tap **Test connection**. Wait while the pill shows **Testing** and the button shows
     **Testing connection…**.
  6. Confirm the pill becomes **Connected** and the text shows
     `Connected to <service>.` plus `Model: …` and `Prompt: …` lines.
  7. Change the URL to `http://10.0.2.2:18099` (unused port) and tap **Test connection**.
     Confirm the pill becomes **Check failed** and a warning banner explains the connection
     failure. Do not save this URL.
  8. Restore `http://10.0.2.2:18010` and tap **Save server URL**.
     Confirm a snackbar message **Server URL saved.**
  9. Optional: tap **Reset to build default**; confirm
     **Server URL reset to the build default.** and the field resets to the build default URL.
     If the default is not your local server, re-enter and save the local URL again.
- **Expected result:** Settings shows the signed-in account and role; connection test succeeds
  against the running backend and fails clearly against an unreachable URL; server URL
  save/reset messages appear and persist.
- **Evidence:** Settings screen with **Connected** pill; failure state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-ACC-04 — Session survives app restart (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Signed in with a saved valid server URL.
- **Steps:**
  1. On the home screen, swipe the app away from the recent-apps list (close the app).
  2. Tap the app icon again to relaunch.
  3. Confirm the home screen opens directly without asking for credentials.
- **Expected result:** The stored session is restored; the home screen appears; the server URL
  remains the last saved value.
- **Evidence:** Screenshot of reopened home screen.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-ACC-05 — Sign out clears the session (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Signed in.
- **Steps:**
  1. Tap the **Settings** gear icon.
  2. Tap **Sign out**.
  3. Confirm the login screen appears.
  4. Close and reopen the app.
  5. Confirm the login screen is still shown (not the home screen).
  6. Sign in again with Field Visitor Dev to leave the app usable for the next runbook.
- **Expected result:** Sign out returns to the login screen, clears the stored token, and the
  session does not come back after restart.
- **Evidence:** Login screen after sign-out and after relaunch.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-ACC-06 — Role display and account switching (P1)

- **Role:** `reporting_manager`, `system_admin`
- **Steps:**
  1. Sign out of Field Visitor Dev.
  2. Sign in as **Reporting Manager Dev** (`+919700000001` / `ManagerDevPassw0rd!`).
  3. Open **Settings**; confirm the name **Reporting Manager Dev** and role line
     **Reporting manager**.
  4. Return home; confirm the account name/greeting reflects the manager account.
  5. Optional: sign out and sign in as **Local Admin** (`+919812345678` / `LocalDevPassw0rd!`);
     confirm Settings shows **System admin**.
  6. Sign out and sign back in as Field Visitor Dev for the following runbooks, or leave the
     manager signed in only for the ticket-decision runbook.
- **Expected result:** Settings and home show the signed-in account and roles; switching accounts
  works via Sign out → Sign in.
- **Evidence:** Settings screenshots for the two accounts.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Android sign-in is password-based; OTP and push notifications are not implemented. The
  **Sign in with identity provider** button appears only when OIDC is enabled at build time.
- Debug builds allow HTTP only for `localhost`, `127.0.0.1`, `10.0.2.2`; release builds require
  HTTPS and an approved host. A local `http://192.168.x.x` URL will be rejected — use
  `adb reverse` + `127.0.0.1` for physical devices.
- The v1 flows require network connectivity; the old offline queue is not wired to v1 flows.
- The app stores the session token on device (encrypted via the session cipher); sign out removes
  it. There is no biometric/PIN app lock in this baseline.

## 5. Sign-off

| Tester | Device/emulator | Android API | Date | Build/APK | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |
