/**
 * Centre change-request diff rows shared by the approval queue detail and the
 * centre detail "Pending change request" panel (MDA-098/MDA-099/MDA-256).
 */

import type {
  AddressValues,
  CentreValues,
  ChangeRequest,
} from "../domain/types";

export interface ChangeRequestDiffRow {
  label: string;
  current?: unknown;
  proposed?: unknown;
  changed?: boolean;
}

export const CHANGE_REQUEST_CENTRE_LABELS: Record<string, string> = {
  centre_name: "Centre name",
  centre_code: "Centre code",
  owner_name: "Owner",
  contact_name: "Contact person",
  phones: "Phones",
  services: "Services",
  working_hours: "Working hours",
  gstin: "GSTIN",
  pan_masked: "PAN (masked)",
  pan_present: "PAN present",
};

export const CHANGE_REQUEST_ADDRESS_LABELS: Record<string, string> = {
  line1: "Address line 1",
  line2: "Address line 2",
  locality: "Locality",
  district: "District",
  state: "State",
  pin: "PIN",
  post_office: "Post Office",
};

export function changeRequestDiffRows(
  request: ChangeRequest,
): ChangeRequestDiffRow[] {
  if (request.kind === "create") {
    const centre = request.proposed_values.centre ?? {};
    const address = request.proposed_values.address ?? {};
    const location = request.proposed_values.location ?? {};
    return [
      ...Object.entries(CHANGE_REQUEST_CENTRE_LABELS).map(([key, label]) => ({
        label,
        proposed: centre[key as keyof CentreValues],
      })),
      ...Object.entries(CHANGE_REQUEST_ADDRESS_LABELS).map(([key, label]) => ({
        label,
        proposed:
          key === "post_office"
            ? address.post_office ?? address.post_office_name
            : address[key as keyof AddressValues],
      })),
      { label: "Latitude", proposed: location.latitude ?? centre.latitude },
      { label: "Longitude", proposed: location.longitude ?? centre.longitude },
    ];
  }
  const previousCentre = request.previous_values?.centre ?? {};
  const previousAddress = request.previous_values?.address ?? {};
  const changes = request.proposed_values.changes ?? {};
  const rows: ChangeRequestDiffRow[] = Object.entries(changes).map(
    ([key, value]) => ({
      label: CHANGE_REQUEST_CENTRE_LABELS[key] ?? key,
      current: previousCentre[key as keyof CentreValues],
      proposed: value,
      changed: true,
    }),
  );
  const address = request.proposed_values.address;
  if (address) {
    for (const [key, label] of Object.entries(CHANGE_REQUEST_ADDRESS_LABELS)) {
      if (key === "post_office") {
        if ("post_office" in address || "post_office_name" in address) {
          rows.push({
            label,
            current:
              previousAddress.post_office ??
              previousAddress.post_office_name,
            proposed: address.post_office ?? address.post_office_name,
            changed: true,
          });
        }
        continue;
      }
      if (key in address) {
        rows.push({
          label,
          current: previousAddress[key as keyof AddressValues],
          proposed: address[key as keyof AddressValues],
          changed: true,
        });
      }
    }
  }
  const location = request.proposed_values.location;
  if (location) {
    if (location.latitude !== undefined) {
      rows.push({
        label: "Latitude",
        current: previousCentre.latitude,
        proposed: location.latitude,
        changed: true,
      });
    }
    if (location.longitude !== undefined) {
      rows.push({
        label: "Longitude",
        current: previousCentre.longitude,
        proposed: location.longitude,
        changed: true,
      });
    }
  }
  return rows;
}
