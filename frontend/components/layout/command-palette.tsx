"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Sparkles,
  TrendingUp,
  LineChart,
  Truck,
  Users,
  LayoutDashboard,
  FlaskConical,
  Tractor,
  Warehouse,
  Sprout,
  CloudSun,
  Package,
  FileText,
  Wallet,
  BarChart3,
  Settings,
  CornerDownLeft,
  X,
} from "lucide-react";

interface QuickCommand {
  title: string;
  subtitle: string;
  href: string;
  keywords: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const COMMANDS: QuickCommand[] = [
  {
    title: "KrishiAI Command Hub",
    subtitle: "AI Crop Doctor, Mandi Arbitrage & Govt Schemes",
    href: "/ai",
    keywords: "ai doctor disease leaf arbitrage schemes subsidy gemini",
    badge: "AI",
    icon: Sparkles,
  },
  {
    title: "Daily Crop Rates",
    subtitle: "Live Pan-India APMC wholesale & retail mandi prices",
    href: "/crop-rates",
    keywords: "mandi prices rates onion tomato paddy potato wheat",
    badge: "Live",
    icon: TrendingUp,
  },
  {
    title: "Farm Expense Ledger",
    subtitle: "Log seeds, fertilizer, labour, tractor & freight costs",
    href: "/expenses",
    keywords: "expenses cost ledger money spend input",
    badge: "New",
    icon: Wallet,
  },
  {
    title: "Financial & GST Reports",
    subtitle: "Net P&L, GST slabs, receivables aging & CSV exports",
    href: "/reports",
    keywords: "reports pnl profit loss gst csv tax",
    badge: "New",
    icon: BarChart3,
  },
  {
    title: "Farmer Dashboard",
    subtitle: "Overview of revenue, weather, live staples & orders",
    href: "/dashboard",
    keywords: "home overview dashboard kpi",
    icon: LayoutDashboard,
  },
  {
    title: "7-Day Rate Trends",
    subtitle: "Price momentum charts & historical market swings",
    href: "/rate-trends",
    keywords: "trends chart history graph price",
    icon: LineChart,
  },
  {
    title: "Soil Health Check",
    subtitle: "AI Soil Card scanner & ICAR lab sample booking",
    href: "/soil-health",
    keywords: "soil npk ph lab test health card",
    icon: FlaskConical,
  },
  {
    title: "Season Crop Planner",
    subtitle: "Rabi profitability simulator & ROI per acre",
    href: "/crop-planner",
    keywords: "planner roi acre profit msp rabi",
    icon: Sprout,
  },
  {
    title: "Farm Weather & Rain Radar",
    subtitle: "Live rainfall alerts, spray windows & grain drying",
    href: "/weather",
    keywords: "weather rain forecast spray wind temperature",
    badge: "Live",
    icon: CloudSun,
  },
  {
    title: "Transportation & Freight",
    subtitle: "Book agricultural haulage trucks & calculate freight",
    href: "/transportation",
    keywords: "truck freight transport logistics delivery",
    icon: Truck,
  },
  {
    title: "Cold Storage Near You",
    subtitle: "Reserve temperature-controlled storage chambers",
    href: "/cold-storage",
    keywords: "cold storage warehouse vault potato onion",
    icon: Warehouse,
  },
  {
    title: "Farm Equipment & Machinery",
    subtitle: "Rent tractors, harvesters, rotavators & agri-drones",
    href: "/equipment",
    keywords: "tractor harvester drone equipment rent",
    icon: Tractor,
  },
  {
    title: "Invoices & GST Billing",
    subtitle: "Create GST invoices, UPI QR codes & PDFs",
    href: "/invoices",
    keywords: "invoice gst bill pdf upi payment",
    icon: FileText,
  },
  {
    title: "Crops & Produce Inventory",
    subtitle: "Manage commodities, HSN codes & stock quantities",
    href: "/products",
    keywords: "products inventory stock hsn",
    icon: Package,
  },
  {
    title: "Crop Buyers Directory",
    subtitle: "Manage mandi traders, buyers & receivables",
    href: "/customers",
    keywords: "buyers customers traders directory",
    icon: Users,
  },
  {
    title: "Settings & Aadhaar KYC",
    subtitle: "Business profile, GSTIN, UPI ID & Offline Aadhaar KYC",
    href: "/settings",
    keywords: "settings profile kyc aadhaar upi",
    icon: Settings,
  },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("open-command-palette", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("open-command-palette", onCustomOpen);
    };
  }, []);

  const results = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return COMMANDS;
    return COMMANDS.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const navigateTo = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-150"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-white/20 bg-[#0b0c0e]/95 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
          <Search className="w-4 h-4 text-emerald-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && results[selectedIndex]) {
                e.preventDefault();
                navigateTo(results[selectedIndex].href);
              }
            }}
            placeholder="Jump to any KrishiConnect tool (Crop Doctor, Expenses, Reports, Mandi Rates...)"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 rounded-lg text-muted-foreground hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No matching pages found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((cmd, idx) => {
              const Icon = cmd.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={cmd.href}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => navigateTo(cmd.href)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-all ${
                    active
                      ? "bg-emerald-500/20 border border-emerald-500/35 text-white"
                      : "border border-transparent text-gray-300 hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                      <Icon className={`w-4 h-4 ${active ? "text-emerald-400" : "text-gray-300"}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{cmd.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{cmd.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {cmd.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                        {cmd.badge}
                      </span>
                    )}
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/10 bg-black/40 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Use ↑ ↓ to navigate, Enter to open</span>
          <span className="font-mono">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
