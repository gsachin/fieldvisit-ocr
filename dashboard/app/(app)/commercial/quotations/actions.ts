"use server";

import type { MaterialMasterList, ServiceCatalogue } from "@/domain/types";
import { ApiError, apiGet } from "@/infrastructure/api";
import { TICKET_APPROVER_ROLES, requireRole } from "@/infrastructure/auth";

/**
 * CQW Phase 5 (T5.2): server-backed master-data search for the quotation line
 * pickers. Mirrors the transfer material lookup pattern so client components
 * never call the backend directly; the picker gets a typed error branch it can
 * show with an inline Retry instead of silently degrading to a raw UUID box.
 */
export interface QuotationMaterialSearchItem {
  id: string;
  label: string;
  code: string;
  name: string;
  description: string | null;
  unit: string;
  hsn_sac: string | null;
  gst_rate_bp: number | null;
  unit_price_minor: number | null;
  price_visible: boolean;
}

export interface QuotationServiceSearchItem {
  id: string;
  label: string;
  code: string;
  name: string;
  description: string | null;
  sac_code: string | null;
  hsn_sac: string | null;
  gst_rate_bp: number | null;
  standard_charge_paise: number | null;
  price_visible: boolean;
}

export interface QuotationSearchResult<T> {
  items: T[];
  error: string | null;
  code: string | null;
}

const MAX_QUERY_LENGTH = 200;

export async function searchQuotationMaterialsAction(
  rawQuery: string,
): Promise<QuotationSearchResult<QuotationMaterialSearchItem>> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const query = String(rawQuery ?? "").trim();
  if (!query) {
    return {
      items: [],
      error: "Type to search materials by code, name or part number.",
      code: "VALIDATION_FAILED",
    };
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return {
      items: [],
      error: "Search text must be 200 characters or fewer.",
      code: "VALIDATION_FAILED",
    };
  }
  try {
    const response = await apiGet<MaterialMasterList>(
      `/v1/materials?q=${encodeURIComponent(query)}&limit=20`,
      session.phone,
    );
    return {
      items: (response.items ?? []).map((material) => ({
        id: material.id,
        label: `${material.code} · ${material.name}`,
        code: material.code,
        name: material.name,
        description: material.description,
        unit: material.unit,
        hsn_sac: material.hsn_sac,
        gst_rate_bp: material.gst_rate_bp,
        unit_price_minor: material.unit_price_minor,
        price_visible: material.price_visible,
      })),
      error: null,
      code: null,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        items: [],
        error:
          error.message ||
          "Material search failed. Check your connection and try again.",
        code: error.code,
      };
    }
    return {
      items: [],
      error: "Material search failed. Check your connection and try again.",
      code: "UNKNOWN",
    };
  }
}

export async function searchQuotationServicesAction(
  rawQuery: string,
): Promise<QuotationSearchResult<QuotationServiceSearchItem>> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const query = String(rawQuery ?? "").trim();
  if (!query) {
    return {
      items: [],
      error: "Type to search services by name or SAC.",
      code: "VALIDATION_FAILED",
    };
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return {
      items: [],
      error: "Search text must be 200 characters or fewer.",
      code: "VALIDATION_FAILED",
    };
  }
  try {
    const response = await apiGet<ServiceCatalogue[]>(
      `/v1/service-catalogue?q=${encodeURIComponent(query)}`,
      session.phone,
    );
    return {
      items: (response ?? []).map((service) => ({
        id: service.id,
        label: `${service.code} · ${service.name}`,
        code: service.code,
        name: service.name,
        description: service.description,
        sac_code: service.sac_code,
        hsn_sac: service.sac_code,
        gst_rate_bp: service.gst_rate_bp,
        standard_charge_paise: service.standard_charge_paise,
        price_visible:
          service.standard_charge_paise !== null ||
          service.gst_rate_bp !== null,
      })),
      error: null,
      code: null,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        items: [],
        error:
          error.message ||
          "Service search failed. Check your connection and try again.",
        code: error.code,
      };
    }
    return {
      items: [],
      error: "Service search failed. Check your connection and try again.",
      code: "UNKNOWN",
    };
  }
}
