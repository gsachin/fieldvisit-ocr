import { describe, expect, it } from "vitest";

import {
  addressVerificationHelp,
  centreCoordinates,
  centreServiceLabel,
  formatPhoneDisplay,
  mapDirectionsHref,
  phoneHref,
} from "./centre-detail";

describe("WA-005 centre detail helpers", () => {
  it("formats Indian phones and builds dial-safe tel links", () => {
    expect(formatPhoneDisplay("+919876543210")).toBe("+91 98765 43210");
    expect(formatPhoneDisplay("98765" + "43210")).toBe(
      "98765" + " " + "43210",
    );
    expect(formatPhoneDisplay("  +91 (98765) 43210  ")).toBe("+91 (98765) 43210");
    expect(phoneHref("+919876543210")).toBe("tel:+919876543210");
    expect(phoneHref("+91 (98765) 43210")).toBe("tel:+919876543210");
    expect(phoneHref("  ")).toBeNull();
    expect(phoneHref("no phone")).toBeNull();
    expect(phoneHref("12")).toBeNull();
  });

  it("builds a directions URL only when both coordinates are valid", () => {
    expect(
      mapDirectionsHref(centreCoordinates({ latitude: 18.5, longitude: 73.8 })),
    ).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=18.5,73.8",
    );
    expect(
      mapDirectionsHref(
        centreCoordinates({
          latitude: null,
          longitude: null,
          address: { latitude: 19.07, longitude: 72.87 },
        }),
      ),
    ).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=19.07,72.87",
    );
    expect(
      centreCoordinates({ latitude: 18.5, longitude: null }),
    ).toBeNull();
    expect(
      centreCoordinates({ latitude: 999, longitude: 73.8 }),
    ).toBeNull();
    expect(mapDirectionsHref(null)).toBeNull();
  });

  it("explains each address verification status and handles unknown/absent", () => {
    expect(addressVerificationHelp("confirmed")).toContain("verified against");
    expect(addressVerificationHelp("suggested")).toContain("needs confirmation");
    expect(addressVerificationHelp("unverified")).toContain("Not yet confirmed");
    expect(addressVerificationHelp(null)).toContain("No address verification");
  });

  it("humanises known/service-code labels and leaves readable text intact", () => {
    expect(centreServiceLabel("CT scan")).toBe("CT scan");
    expect(centreServiceLabel("X-ray")).toBe("X-ray");
    expect(centreServiceLabel("ct_scan")).toBe("CT scan");
    expect(centreServiceLabel("xray")).toBe("X-ray");
    expect(centreServiceLabel("digital_mammography")).toBe(
      "Digital Mammography",
    );
    expect(centreServiceLabel("ct_scan")).toBe("CT scan");
    expect(centreServiceLabel("  ")).toBe("");
  });
});
