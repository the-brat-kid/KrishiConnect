"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { getUserRole, ROLE_MAP, UserRole, isKycVerified, getKycBadgeText } from "@/lib/roles";
import {
  LayoutDashboard,
  Users,
  Package,
  FileText,
  Truck,
  LineChart,
  Settings,
  TrendingUp,
  Sprout,
  LogOut,
  CloudSun,
  Warehouse,
  Phone,
  Copyright,
  FlaskConical,
  Sparkles,
  Tractor,
  Wallet,
  BarChart3,
  Brain,
  Gavel,
  Snowflake,
  Factory,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";

interface SidebarProps {
  isMobile?: boolean;
  onNavigate?: () => void;
}

interface SidebarRoute {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

function getRoleMenuGroups(role: UserRole, t: (key: string) => string): { title: string; routes: SidebarRoute[] }[] {
  const supportGroup = {
    title: t("nav.supportLegal"),
    routes: [
      { href: "/contact", label: t("nav.contact"), icon: Phone },
      { href: "/copyright", label: t("nav.copyright"), icon: Copyright },
    ],
  };

  if (role === "fno_buyer") {
    return [
      {
        title: "F&O Buyer Exchange",
        routes: [
          { href: "/fno-buyer", label: "Demand & Bidding Hub", icon: Gavel, badge: "Live" },
          { href: "/crop-rates", label: t("nav.dailyCropRates"), icon: TrendingUp, badge: t("common.live") },
          { href: "/rate-trends", label: t("nav.rateTrends"), icon: LineChart },
        ],
      },
      {
        title: "Procurement & Logistics",
        routes: [
          { href: "/transportation", label: "Book Freight", icon: Truck },
          { href: "/cold-storage", label: "Cold Storage Vaults", icon: Warehouse },
          { href: "/invoices", label: "Trade Invoices", icon: FileText },
          { href: "/settings", label: "Settings & KYC", icon: Settings },
        ],
      },
      supportGroup,
    ];
  }

  if (role === "equipment_renter") {
    return [
      {
        title: "Equipment Rental Portal",
        routes: [
          { href: "/renter", label: "Fleet & Rental Orders", icon: Tractor, badge: "Portal" },
          { href: "/equipment", label: "Marketplace View", icon: Sparkles },
        ],
      },
      {
        title: "Billing & Compliance",
        routes: [
          { href: "/invoices", label: "Rental Invoices", icon: FileText },
          { href: "/settings", label: "Shop Profile & KYC", icon: Settings },
        ],
      },
      supportGroup,
    ];
  }

  if (role === "transporter") {
    return [
      {
        title: "Transporter Operations",
        routes: [
          { href: "/transporter", label: "Fleet & Load Board", icon: Truck, badge: "Live" },
          { href: "/transportation", label: "Freight Rate Calculator", icon: LineChart },
        ],
      },
      {
        title: "Billing & Compliance",
        routes: [
          { href: "/invoices", label: "Freight Invoices", icon: FileText },
          { href: "/settings", label: "Fleet Profile & KYC", icon: Settings },
        ],
      },
      supportGroup,
    ];
  }

  if (role === "cold_storage") {
    return [
      {
        title: "Cold Storage Hub",
        routes: [
          { href: "/cold-storage-operator", label: "Vaults & Bookings", icon: Snowflake, badge: "Portal" },
          { href: "/crop-rates", label: "Mandi Price Index", icon: TrendingUp },
        ],
      },
      {
        title: "Billing & Compliance",
        routes: [
          { href: "/invoices", label: "Storage Invoices", icon: FileText },
          { href: "/settings", label: "Facility Profile & KYC", icon: Settings },
        ],
      },
      supportGroup,
    ];
  }

  if (role === "soil_lab") {
    return [
      {
        title: "Soil Lab Partner Hub",
        routes: [
          { href: "/soil-labs", label: "Lab Shop & Appointments", icon: FlaskConical, badge: "Portal" },
        ],
      },
      {
        title: "Billing & Compliance",
        routes: [
          { href: "/invoices", label: "Lab Test Invoices", icon: FileText },
          { href: "/settings", label: "Lab Profile & KYC", icon: Settings },
        ],
      },
      supportGroup,
    ];
  }

  if (role === "industrialist") {
    return [
      {
        title: "Industrialist Hub",
        routes: [
          { href: "/industrialist", label: "Processing & Sourcing", icon: Factory, badge: "Portal" },
          { href: "/fno-buyer", label: "Location Crop Demand", icon: Gavel },
          { href: "/crop-rates", label: t("nav.dailyCropRates"), icon: TrendingUp, badge: t("common.live") },
        ],
      },
      {
        title: "Supply Chain & Finance",
        routes: [
          { href: "/transportation", label: "Freight Dispatch", icon: Truck },
          { href: "/cold-storage", label: "Cold Storage", icon: Warehouse },
          { href: "/invoices", label: "GST Invoices", icon: FileText },
          { href: "/settings", label: "Unit Profile & KYC", icon: Settings },
        ],
      },
      supportGroup,
    ];
  }

  // Default: Farmer / Producer Portal
  return [
    {
      title: t("nav.mandiIntelligence"),
      routes: [
        { href: "/ai", label: t("nav.aiHub"), icon: Brain },
        { href: "/crop-rates", label: t("nav.dailyCropRates"), icon: TrendingUp, badge: t("common.live") },
        { href: "/mandi-bids", label: "Buyer Demands & Bids", icon: Gavel, badge: "Live" },
        { href: "/rate-trends", label: t("nav.rateTrends"), icon: LineChart },
        { href: "/transportation", label: t("nav.transportation"), icon: Truck },
        { href: "/customers", label: t("nav.buyers"), icon: Users },
      ],
    },
    {
      title: t("nav.farmOperations"),
      routes: [
        { href: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
        { href: "/expenses", label: t("nav.expenses"), icon: Wallet },
        { href: "/reports", label: t("nav.reports"), icon: BarChart3 },
        { href: "/soil-health", label: t("nav.soilHealth"), icon: FlaskConical },
        { href: "/equipment", label: t("nav.equipment"), icon: Tractor },
        { href: "/fertilizer", label: t("nav.fertilizer"), icon: Sparkles },
        { href: "/cold-storage", label: t("nav.coldStorage"), icon: Warehouse },
        { href: "/crop-planner", label: t("nav.cropPlanner"), icon: Sprout },
        { href: "/weather", label: t("nav.weather"), icon: CloudSun, badge: t("common.live") },
        { href: "/products", label: t("nav.products"), icon: Package },
        { href: "/invoices", label: t("nav.invoices"), icon: FileText },
        { href: "/settings", label: t("nav.settings"), icon: Settings },
      ],
    },
    supportGroup,
  ];
}

export function Sidebar({ isMobile = false, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const { user, businessProfile, logout } = useAuth();
  const { t } = useLanguage();

  const role = getUserRole(user, businessProfile);
  const roleDef = ROLE_MAP[role];
  const menuGroups = getRoleMenuGroups(role, t);
  const verified = isKycVerified(user);

  const displayName = user?.full_name || user?.name || businessProfile?.business_name || roleDef.shortLabel;
  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside
      className={cn(
        "flex h-full flex-col select-none transition-all duration-300 relative",
        "bg-[#080808]/82 backdrop-blur-3xl backdrop-saturate-[190%]",
        "border-r border-white/[0.09]",
        "shadow-[inset_-1px_0_1px_rgba(255,255,255,0.06),inset_0_1px_1.5px_rgba(255,255,255,0.12),16px_0_48px_rgba(0,0,0,0.6)]",
        isMobile ? "w-full" : "w-64"
      )}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-white/[0.04] to-transparent" />

      {/* Brand Header */}
      <div className="relative z-10 flex h-16 items-center justify-between px-5 border-b border-white/[0.08]">
        <Link href={roleDef.portalPath} className="flex items-center gap-3 group" onClick={onNavigate}>
          <div className="relative w-8 h-8 rounded-xl bg-gradient-to-b from-white/[0.14] to-white/[0.03] backdrop-blur-2xl flex items-center justify-center text-emerald-400 border border-white/25 group-hover:scale-105 transition-all duration-200">
            <Sprout className="h-4.5 w-4.5 text-emerald-400" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight text-[#CDCBCA] leading-none group-hover:text-white transition-colors">
              KrishiConnect
            </span>
            <span className="text-[10px] font-semibold text-emerald-400 mt-0.5 tracking-tight">
              {roleDef.shortLabel} Portal
            </span>
          </div>
        </Link>
        <span className="flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
      </div>

      {/* Role-Specific Nav Groups */}
      <nav className="relative z-10 flex-1 space-y-6 px-3 py-4 overflow-y-auto">
        {menuGroups.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#8A8987] flex items-center justify-between">
              <span>{group.title}</span>
              <span className="h-px flex-1 ml-2 bg-gradient-to-r from-white/[0.08] to-transparent" />
            </div>

            <div className="space-y-1 rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-white/[0.008] p-1.5 backdrop-blur-2xl">
              {group.routes.map((route) => {
                const active =
                  pathname === route.href ||
                  (route.href !== "/dashboard" && pathname.startsWith(route.href));
                const Icon = route.icon;

                return (
                  <Link
                    key={route.href}
                    href={route.href}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-xs transition-all duration-200 outline-none overflow-hidden",
                      active
                        ? "bg-gradient-to-b from-white/[0.12] via-white/[0.05] to-white/[0.02] border border-white/25 font-bold"
                        : "text-[#CDCBCA] font-medium border border-transparent hover:bg-white/[0.06] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 z-10">
                      {active && (
                        <span className="w-1 h-4 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399] -ml-0.5 flex-shrink-0" />
                      )}
                      <Icon
                        className={cn(
                          "h-4 w-4 flex-shrink-0 transition-all duration-200",
                          active ? "text-emerald-400 scale-110" : "text-[#CDCBCA] group-hover:text-white"
                        )}
                      />
                      <span className={cn("truncate", active ? "text-white font-bold" : "text-[#CDCBCA] group-hover:text-white")}>
                        {route.label}
                      </span>
                    </div>

                    {route.badge && (
                      <span className="z-10 text-[10px] px-1.5 py-0.5 rounded-md font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {route.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User Profile Pod */}
      <div className="relative z-10 p-3 border-t border-white/[0.08] space-y-2">
        <Link
          href="/settings?tab=kyc"
          onClick={onNavigate}
          className={cn(
            "flex items-center justify-between px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors",
            verified
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25"
          )}
        >
          <span className="flex items-center gap-1.5">
            {verified ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            <span>{getKycBadgeText(user)}</span>
          </span>
        </Link>

        <div className="flex items-center justify-between p-2.5 rounded-2xl border border-white/[0.12] bg-white/[0.03]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-black text-xs flex-shrink-0">
              {initials || "K"}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold text-[#CDCBCA] truncate">{displayName}</span>
              <span className="text-[10px] text-[#807F7D] truncate font-medium">{roleDef.shortLabel}</span>
            </div>
          </div>
          <button
            onClick={logout}
            className="p-1.5 rounded-xl hover:bg-rose-500/20 text-[#CDCBCA] hover:text-rose-400 transition-colors"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
