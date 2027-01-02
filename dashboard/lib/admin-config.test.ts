import { describe, expect, it } from "vitest";

import {
  CONFIG_READ_ONLY_FOOTER,
  CONFIG_READ_ONLY_NOTICE,
  applicationConfigRows,
  featureSafetyConfigRows,
} from "./admin-config";

describe("Flow 08 admin config read-only helpers", () => {
  it("returns truthful application rows without fabricating deployment settings", () => {
    const rows = applicationConfigRows({
      source: "environment",
      runtimeEditable: false,
      sessionCookie: "anita_session",
      apiBaseConfigured: true,
    });
    expect(rows.map((row) => row.label)).toEqual([
      "Environment label",
      "API base URL",
      "Identity provider (OIDC)",
      "Session cookie name",
      "Upload size limit",
      "Supported languages",
      "Runtime editable",
    ]);
    const map = Object.fromEntries(rows.map((row) => [row.label, row.value]));
    expect(map["Session cookie name"]).toBe("anita_session");
    expect(map["Upload size limit"]).toBe("Not exposed by this deployment");
    expect(map["Runtime editable"]).toBe("No");
  });

  it("documents feature/safety settings with a read-only notice and no secrets", () => {
    const rows = featureSafetyConfigRows();
    expect(rows.map((row) => row.label)).toEqual([
      "Negative stock override",
      "Second-person approval",
      "Audit retention",
      "Notification delivery",
      "Commercial finance export",
      "Maintenance mode",
    ]);
    expect(rows[2].value).toContain("Automated purge");
    expect(rows[5].value).toBe("Not exposed by this deployment");
    expect(CONFIG_READ_ONLY_NOTICE).toContain("T14 Option B");
    expect(CONFIG_READ_ONLY_FOOTER).toContain("no UI edit controls");
  });
});
