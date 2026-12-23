"use client";

import Link from "next/link";
import {
  TrendingUp,
  Sprout,
  CloudSun,
  Truck,
  FileText,
  LogOut,
  Phone,
  Settings,
  ShieldCheck,
  ShieldAlert,
  ChevronRight,
  Building2,
  MapPin,
  Sparkles,
  Compass,
  Tractor,
  Search,
  Brain,
  Wallet,
  BarChart3,
  Gavel,
  Snowflake,
  FlaskConical,
  Factory,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "./notification-bell";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { STATE_NAMES, getMandisForState } from "@/lib/mandi-regions";
import { RegionLanguageSelector } from "@/components/ui/region-language-selector";
import { SwitchMode } from "@/components/ui/switch-mode";
import { TooltipNavbar, TooltipItem } from "@/components/ui/tooltip-navbar";
import { GlowEffect } from "@/components/core/glow-effect";
import { getUserRole, ROLE_MAP, isKycVerified, getKycBadgeText, UserRole } from "@/lib/roles";

interface HeaderProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

function getQuickNavForRole(role: UserRole, t: (k: string) => string): TooltipItem[] {
  if (role === "fno_buyer") {
    return [
      { icon: <Gavel className="h-full w-full text-emerald-400" />, label: "Bidding Hub", labelHasKeyword: ["B"], hasBadge: false, href: "/fno-buyer" },
      { icon: <TrendingUp className="h-full w-full" />, label: t("nav.dailyCropRates"), labelHasKeyword: ["R"], hasBadge: false, href: "/crop-rates" },
      { icon: <Truck className="h-full w-full" />, label: "Freight", labelHasKeyword: ["F"], hasBadge: false, href: "/transportation" },
      { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
    ];
  }
  if (role === "equipment_renter") {
    return [
      { icon: <Tractor className="h-full w-full text-emerald-400" />, label: "My Fleet", labelHasKeyword: ["F"], hasBadge: false, href: "/renter" },
      { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
      { icon: <Settings className="h-full w-full" />, label: "KYC", labelHasKeyword: ["K"], hasBadge: false, href: "/settings?tab=kyc" },
    ];
  }
  if (role === "transporter") {
    return [
      { icon: <Truck className="h-full w-full text-emerald-400" />, label: "Load Board", labelHasKeyword: ["L"], hasBadge: false, href: "/transporter" },
      { icon: <TrendingUp className="h-full w-full" />, label: "Rates", labelHasKeyword: ["R"], hasBadge: false, href: "/transportation" },
      { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
    ];
  }
  if (role === "cold_storage") {
    return [
      { icon: <Snowflake className="h-full w-full text-cyan-400" />, label: "Vaults", labelHasKeyword: ["V"], hasBadge: false, href: "/cold-storage-operator" },
      { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
    ];
  }
  if (role === "soil_lab") {
    return [
      { icon: <FlaskConical className="h-full w-full text-teal-400" />, label: "Lab Desk", labelHasKeyword: ["L"], hasBadge: false, href: "/soil-labs" },
      { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
    ];
  }
  if (role === "industrialist") {
    return [
      { icon: <Factory className="h-full w-full text-orange-400" />, label: "Plant Hub", labelHasKeyword: ["P"], hasBadge: false, href: "/industrialist" },
      { icon: <Gavel className="h-full w-full" />, label: "F&O Demand", labelHasKeyword: ["D"], hasBadge: false, href: "/fno-buyer" },
      { icon: <TrendingUp className="h-full w-full" />, label: "Rates", labelHasKeyword: ["R"], hasBadge: false, href: "/crop-rates" },
      { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
    ];
  }

  return [
    { icon: <Brain className="h-full w-full text-emerald-400" />, label: t("nav.aiHub"), labelHasKeyword: ["C"], hasBadge: false, href: "/ai" },
    { icon: <TrendingUp className="h-full w-full" />, label: t("nav.dailyCropRates"), labelHasKeyword: ["R"], hasBadge: false, href: "/crop-rates" },
    { icon: <Gavel className="h-full w-full" />, label: "Bids", labelHasKeyword: ["B"], hasBadge: false, href: "/mandi-bids" },
    { icon: <Sprout className="h-full w-full" />, label: t("nav.cropPlanner"), labelHasKeyword: ["P"], hasBadge: false, href: "/crop-planner" },
    { icon: <Wallet className="h-full w-full" />, label: t("nav.expenses") || "Expenses", labelHasKeyword: ["E"], hasBadge: false, href: "/expenses" },
    { icon: <BarChart3 className="h-full w-full" />, label: t("nav.reports") || "Reports", labelHasKeyword: ["G"], hasBadge: false, href: "/reports" },
    { icon: <CloudSun className="h-full w-full" />, label: t("nav.weather"), labelHasKeyword: ["W"], hasBadge: false, href: "/weather" },
    { icon: <FileText className="h-full w-full" />, label: t("nav.invoices"), labelHasKeyword: ["I"], hasBadge: false, href: "/invoices" },
  ];
}

export function Header({}: HeaderProps) {
  const { user, businessProfile, logout } = useAuth();
  const {
    currentRegionDef,
    t,
    selectedState,
    selectedPlaceId,
    selectedMandiObj,
    setRegionAndPlace,
  } = useLanguage();

  const currentPlaces = getMandisForState(selectedState);
  const role = getUserRole(user, businessProfile);
  const roleDef = ROLE_MAP[role];
  const verified = isKycVerified(user);
  const kycBadgeText = getKycBadgeText(user);

  const displayName = user?.full_name || user?.name || businessProfile?.business_name || roleDef.shortLabel;
  const userInitials = (displayName || "KC")
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "KC";

  const quickNavItems = getQuickNavForRole(role, t);

  return (
    <header className="flex h-16 w-full items-center justify-between px-1 sm:px-4 md:px-5 min-w-0">
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <div className="relative group flex items-center">
          <GlowEffect
            colors={["#FF5733", "#33FF57", "#3357FF", "#F1C40F"]}
            mode="colorShift"
            blur="soft"
            duration={3}
            scale={0.92}
          />
          <Link
            href={roleDef.portalPath}
            className="relative z-10 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-background/80 dark:bg-black/60 backdrop-blur-md border border-border/50 hover:border-primary/50 shadow-xs transition-all cursor-pointer"
          >
            <span className="font-extrabold text-base sm:text-lg md:text-xl text-foreground tracking-tight font-plus-jakarta group-hover:text-primary transition-colors">
              KrishiConnect
            </span>
          </Link>
        </div>
        <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#242424] border border-[#3D3D3D] text-[11px] font-semibold text-[#C0C0C0] max-w-[260px]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="truncate">
            {roleDef.shortLabel} • {selectedMandiObj ? selectedMandiObj.name : `${currentRegionDef.primaryHubs[0]} APMC`}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
          className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-xs text-muted-foreground hover:text-white transition-all cursor-pointer"
          title="Quick jump to any module (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden xl:inline">{t("common.search")}</span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 border border-white/15 text-gray-300">
            ⌘K
          </kbd>
        </button>

        <div className="hidden md:block">
          <TooltipNavbar items={quickNavItems} tooltipPosition="bottom" tooltipDelay={100} />
        </div>

        <RegionLanguageSelector variant="compact" />
        <NotificationBell />
        <SwitchMode width={52} height={26} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              data-testid="user-menu-trigger"
              className="relative flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-full border border-white/20 bg-white/[0.05] dark:bg-black/40 hover:bg-white/[0.1] backdrop-blur-xl transition-all duration-200 cursor-pointer shadow-xs group focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              aria-label="User account menu"
            >
              <div className="relative flex h-7 w-7 items-center justify-center rounded-full bg-linear-to-br from-emerald-500 to-teal-600 text-white font-bold text-xs">
                {userInitials}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-black ${
                    verified ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </div>
              <span className="hidden xl:inline-block max-w-[100px] truncate text-xs font-semibold text-foreground/90">
                {displayName.split(" ")[0]}
              </span>
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="w-[330px] sm:w-[370px] p-0 rounded-2xl border border-white/20 bg-neutral-950/95 backdrop-blur-2xl shadow-2xl text-foreground overflow-hidden"
          >
            <div className="p-4 bg-linear-to-b from-emerald-950/40 via-emerald-950/15 to-transparent border-b border-white/10">
              <div className="flex items-start gap-3">
                <div className="h-12 w-12 rounded-2xl bg-linear-to-tr from-emerald-500 via-teal-500 to-emerald-400 flex items-center justify-center text-white text-base font-extrabold shrink-0">
                  {userInitials}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm sm:text-base text-foreground truncate tracking-tight">
                      {displayName}
                    </h3>
                    {verified ? (
                      <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate font-mono mt-0.5">
                    {user?.email || "KrishiConnect Account"}
                  </p>

                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    <span className="badge-liquid-glass-emerald text-[10px] py-0.5 px-2">
                      <span>{roleDef.label}</span>
                    </span>
                    <Link
                      href="/settings?tab=kyc"
                      data-testid="header-kyc-badge"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                        verified
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-400"
                          : "bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${verified ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`}
                      />
                      <span>{kycBadgeText}</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 mx-3 mt-3 rounded-2xl bg-white/[0.04] border border-white/12 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Region &amp; Mandi Hub</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground block">State</label>
                  <select
                    value={selectedState}
                    onChange={(e) => setRegionAndPlace(e.target.value)}
                    className="w-full h-8 rounded-xl bg-black/80 border border-white/15 px-2 text-[11px] font-bold text-white"
                  >
                    {STATE_NAMES.map((st) => (
                      <option key={st} value={st} className="bg-neutral-900 text-white">{st}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground block">Mandi Hub</label>
                  <select
                    value={selectedPlaceId}
                    onChange={(e) => setRegionAndPlace(selectedState, e.target.value)}
                    className="w-full h-8 rounded-xl bg-black/80 border border-white/15 px-2 text-[11px] font-bold text-white truncate"
                  >
                    {currentPlaces.map((pl) => (
                      <option key={pl.id} value={pl.id} className="bg-neutral-900 text-white">{pl.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="p-3 mx-3 mt-2 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                <span className="flex items-center gap-1.5 text-muted-foreground text-[11px]">
                  <Building2 className="h-3.5 w-3.5 text-primary" />
                  <span>{roleDef.shortLabel} Entity</span>
                </span>
                <span className={`text-[11px] font-mono ${verified ? "text-emerald-400" : "text-amber-300"}`}>
                  {verified ? "KYC Verified" : "Unverified"}
                </span>
              </div>
              <p className="text-xs font-semibold text-foreground truncate">
                {businessProfile?.business_name || displayName}
              </p>
            </div>

            <div className="p-2 space-y-1 mt-1">
              <DropdownMenuItem asChild className="cursor-pointer rounded-xl p-2.5 hover:bg-white/[0.08]">
                <Link href="/settings?tab=kyc" className="flex items-center justify-between w-full group">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        {verified ? "KYC Verification Details" : "Verify Aadhaar or PAN"}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {verified ? `${user?.kyc_method || "KYC"} • ${user?.kyc_masked_id || "Verified"}` : "Required to unlock verified actions"}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild className="cursor-pointer rounded-xl p-2.5 hover:bg-white/[0.08]">
                <Link href="/settings" className="flex items-center justify-between w-full group">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                      <Settings className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">Switch Role / Business Tax</div>
                      <div className="text-[11px] text-muted-foreground truncate">Switch portal, UPI QR &amp; GST profile</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild className="cursor-pointer rounded-xl p-2.5 hover:bg-white/[0.08]">
                <Link href="/contact" className="flex items-center justify-between w-full group">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                      <Phone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">Helpdesk &amp; Support</div>
                      <div className="text-[11px] text-muted-foreground truncate">24/7 helpline &amp; support</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </Link>
              </DropdownMenuItem>
            </div>

            <div className="p-3 bg-white/[0.02] border-t border-white/10 flex items-center justify-between gap-2 mt-1">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span>KrishiConnect Multi-Portal</span>
              </div>

              <DropdownMenuItem
                onClick={logout}
                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </DropdownMenuItem>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
