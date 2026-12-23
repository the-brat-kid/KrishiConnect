import { User, BusinessProfile } from "@/types";

export type UserRole =
  | "farmer"
  | "fno_buyer"
  | "transporter"
  | "cold_storage"
  | "equipment_renter"
  | "soil_lab"
  | "industrialist";

export interface RoleDefinition {
  id: UserRole;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  businessNameLabel: string;
  businessNamePlaceholder: string;
  portalPath: string;
  badgeColor: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: "farmer",
    label: "Farmer / Producer",
    shortLabel: "Farmer",
    tagline: "Crops, Mandi Rates & Bidding",
    description: "Sell harvests, view mandi rates, book equipment/cold storage & soil checks.",
    businessNameLabel: "Farm / Kisan Name",
    businessNamePlaceholder: "e.g. Sahoo Krishi Farm",
    portalPath: "/dashboard",
    badgeColor: "emerald",
  },
  {
    id: "fno_buyer",
    label: "F&O / Bulk Buyer",
    shortLabel: "F&O Buyer",
    tagline: "Location Demand & Live Auctions",
    description: "View location-wise crop demand, browse verified farmers & bid on harvest lots.",
    businessNameLabel: "Trading / Company Name",
    businessNamePlaceholder: "e.g. Apex Agro Commodities Ltd",
    portalPath: "/fno-buyer",
    badgeColor: "sky",
  },
  {
    id: "transporter",
    label: "Transporter / Fleet",
    shortLabel: "Transporter",
    tagline: "Agri Freight & Truck Loads",
    description: "Register commercial trucks, quote corridor rates & accept haulage bookings.",
    businessNameLabel: "Transport / Fleet Name",
    businessNamePlaceholder: "e.g. Kalinga Agri Logistics",
    portalPath: "/transporter",
    badgeColor: "amber",
  },
  {
    id: "cold_storage",
    label: "Cold Storage Operator",
    shortLabel: "Cold Storage",
    tagline: "Climate Chambers & Vaults",
    description: "Register cold storage warehouses, track capacity & accept produce bookings.",
    businessNameLabel: "Cold Storage Facility Name",
    businessNamePlaceholder: "e.g. Utkal Mega Cold Chain",
    portalPath: "/cold-storage-operator",
    badgeColor: "cyan",
  },
  {
    id: "equipment_renter",
    label: "Farm Equipment Renter",
    shortLabel: "Equipment Renter",
    tagline: "Tractors, Harvesters & Drones",
    description: "List machinery for rent by hour/acre/day and manage farmer rental bookings.",
    businessNameLabel: "Rental Hub / Shop Name",
    businessNamePlaceholder: "e.g. KhetiSetu Farm Rentals",
    portalPath: "/renter",
    badgeColor: "violet",
  },
  {
    id: "soil_lab",
    label: "Soil Testing Lab",
    shortLabel: "Soil Lab",
    tagline: "Soil Check Shop & Reports",
    description: "Register your soil testing shop, manage packages & submit NPK/pH reports.",
    businessNameLabel: "Soil Testing Shop / Lab Name",
    businessNamePlaceholder: "e.g. AgriTest Pro Soil Lab",
    portalPath: "/soil-labs",
    badgeColor: "teal",
  },
  {
    id: "industrialist",
    label: "Small Scale Industrialist",
    shortLabel: "Industrialist",
    tagline: "Mills, Processing & Bulk Supply",
    description: "Source raw produce from farmers, dispatch freight & manage agro processing.",
    businessNameLabel: "Mill / Industry Name",
    businessNamePlaceholder: "e.g. Kalinga Rice & Dal Mills",
    portalPath: "/industrialist",
    badgeColor: "orange",
  },
];

export const ROLE_MAP: Record<UserRole, RoleDefinition> = ROLE_DEFINITIONS.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<UserRole, RoleDefinition>
);

export function normalizeRole(raw?: string | null, fallback: UserRole = "farmer"): UserRole {
  if (!raw) return fallback;
  const val = raw.trim().toLowerCase();

  if (val in ROLE_MAP) return val as UserRole;
  if (val.includes("f&o") || val.includes("fno") || val.includes("buyer") || val.includes("trader") || val.includes("vyapari") || val.includes("wholesaler") || val.includes("exporter")) {
    if (val.includes("industrialist") && !val.includes("buyer")) return "industrialist";
    return "fno_buyer";
  }
  if (val.includes("transporter") || val.includes("transport") || val.includes("logistics") || val.includes("freight") || val.includes("fleet")) {
    return "transporter";
  }
  if (val.includes("cold_storage") || val.includes("cold storage") || val.includes("cold-storage") || val.includes("cold chain") || val.includes("vault")) {
    return "cold_storage";
  }
  if (val.includes("equipment") || val.includes("renter") || val.includes("rental") || val.includes("machinery")) {
    return "equipment_renter";
  }
  if (val.includes("soil") || val.includes("lab")) {
    return "soil_lab";
  }
  if (val.includes("industrialist") || val.includes("mill") || val.includes("processor") || val.includes("kirana")) {
    return "industrialist";
  }
  if (val.includes("farmer") || val.includes("individual") || val.includes("kisan") || val.includes("producer") || val.includes("merchant") || val.includes("fpo")) {
    return "farmer";
  }
  return fallback;
}

export function getUserRole(user?: User | null, profile?: BusinessProfile | null): UserRole {
  if (user?.role && user.role !== "pending") {
    return normalizeRole(user.role, "farmer");
  }
  if (profile?.business_type && profile.business_type !== "Pending") {
    return normalizeRole(profile.business_type, "farmer");
  }
  return "farmer";
}

export function getPortalHomePath(user?: User | null, profile?: BusinessProfile | null): string {
  if (user && user.onboarding_completed === false) {
    return "/onboarding";
  }
  const role = getUserRole(user, profile);
  return ROLE_MAP[role]?.portalPath || "/dashboard";
}

export function isKycVerified(user?: User | null): boolean {
  return (user?.kyc_status || "PENDING").toUpperCase() === "VERIFIED";
}

export function getKycBadgeText(user?: User | null): string {
  if (!isKycVerified(user)) return "Unverified • Verify KYC";
  const method = (user?.kyc_method || "").toUpperCase();
  if (method === "PAN") return "PAN Verified";
  if (method.startsWith("AADHAAR")) return "Aadhaar Verified";
  return "KYC Verified";
}
