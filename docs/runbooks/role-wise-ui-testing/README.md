# Role-Wise UI Testing Guide (Web + Mobile)

This folder contains a role-wise manual testing guide with real UI screenshots
of the **Web Operations Console** and the **Android Field Service app**, so each
user role can test the functionality available to them through the UI.

## Folder contents

| Path | Purpose |
|---|---|
| [`Role_Wise_UI_Testing_Guide.md`](Role_Wise_UI_Testing_Guide.md) | Main role-wise manual testing guide with embedded screenshots and step-by-step checks for every role. |
| `screenshots/web/` | Dashboard screenshots grouped by role (`common/`, `field_visitor/`, `reporting_manager/`, `master_data_admin/`, `inventory_user/`, `system_admin/`, `website_admin/`). |
| `screenshots/mobile/` | Android app screenshots grouped by role (`common/`, `field_visitor/`, `reporting_manager/`, `master_data_admin/`, `inventory_user/`, `system_admin/`, `website_admin/`). |
| `tools/capture-web-screenshots.cjs` | Reproducible Playwright script used to capture the web screenshots. |

## Quick start

1. Start the local stack from the repository root:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes
   ```
2. Open the Dashboard at `http://127.0.0.1:3000` and the Android app on the
   emulator/device (`http://10.0.2.2:18010` from the emulator, or
   `adb reverse tcp:18010 tcp:18010` + `http://127.0.0.1:18010` on a device).
3. Log in as each role using the seeded accounts in the guide and follow the
   role section with the matching screenshots and checkboxes.

## Regenerate screenshots

Web screenshots (running stack required):

```powershell
cd dashboard
node ..\docs\runbooks\role-wise-ui-testing\tools\capture-web-screenshots.cjs
```

Mobile screenshots were captured from the debug APK on the Android emulator
(`Medium_Phone_API_37.0`) using `adb exec-out screencap -p` after logging in
with each seeded account and navigating the UI.
