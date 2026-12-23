"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  TrendingUp,
  Truck,
  FileText,
  Menu,
  Phone,
  Gavel,
  Tractor,
  Snowflake,
  FlaskConical,
  Factory,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { getUserRole } from "@/lib/roles";

interface MobileBottomBarProps {
  onOpenMenu: () => void;
}

export function MobileBottomBar({ onOpenMenu }: MobileBottomBarProps) {
  const pathname = usePathname();
  const { user, businessProfile } = useAuth();
  const role = getUserRole(user, businessProfile);

  const navItemsByRole = () => {
    if (role === "fno_buyer") {
      return [
        { href: "/fno-buyer", label: "Bidding", icon: Gavel, active: pathname.startsWith("/fno-buyer") },
        { href: "/crop-rates", label: "Rates", icon: TrendingUp, active: pathname.startsWith("/crop-rates") },
        { href: "/transportation", label: "Freight", icon: Truck, active: pathname.startsWith("/transportation") },
        { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
      ];
    }
    if (role === "equipment_renter") {
      return [
        { href: "/renter", label: "My Fleet", icon: Tractor, active: pathname.startsWith("/renter") },
        { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
        { href: "/settings", label: "KYC", icon: Settings, active: pathname.startsWith("/settings") },
        { href: "/contact", label: "Help", icon: Phone, active: pathname === "/contact" },
      ];
    }
    if (role === "transporter") {
      return [
        { href: "/transporter", label: "Loads", icon: Truck, active: pathname.startsWith("/transporter") },
        { href: "/transportation", label: "Calc", icon: TrendingUp, active: pathname.startsWith("/transportation") },
        { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
        { href: "/settings", label: "KYC", icon: Settings, active: pathname.startsWith("/settings") },
      ];
    }
    if (role === "cold_storage") {
      return [
        { href: "/cold-storage-operator", label: "Vaults", icon: Snowflake, active: pathname.startsWith("/cold-storage-operator") },
        { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
        { href: "/settings", label: "KYC", icon: Settings, active: pathname.startsWith("/settings") },
        { href: "/contact", label: "Help", icon: Phone, active: pathname === "/contact" },
      ];
    }
    if (role === "soil_lab") {
      return [
        { href: "/soil-labs", label: "My Lab", icon: FlaskConical, active: pathname.startsWith("/soil-labs") },
        { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
        { href: "/settings", label: "KYC", icon: Settings, active: pathname.startsWith("/settings") },
        { href: "/contact", label: "Help", icon: Phone, active: pathname === "/contact" },
      ];
    }
    if (role === "industrialist") {
      return [
        { href: "/industrialist", label: "Plant", icon: Factory, active: pathname.startsWith("/industrialist") },
        { href: "/fno-buyer", label: "Demand", icon: Gavel, active: pathname.startsWith("/fno-buyer") },
        { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
        { href: "/settings", label: "KYC", icon: Settings, active: pathname.startsWith("/settings") },
      ];
    }
    return [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, active: pathname === "/dashboard" },
      { href: "/crop-rates", label: "Rates", icon: TrendingUp, active: pathname.startsWith("/crop-rates") },
      { href: "/mandi-bids", label: "Bids", icon: Gavel, active: pathname.startsWith("/mandi-bids") },
      { href: "/invoices", label: "Invoices", icon: FileText, active: pathname.startsWith("/invoices") },
    ];
  };

  const navItems = navItemsByRole();

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-safe pt-1 bg-[#080808]/92 backdrop-blur-2xl border-t border-white/[0.12] shadow-[0_-8px_24px_rgba(0,0,0,0.5)] select-none no-tap-highlight"
    >
      <div className="flex items-center justify-around h-14 max-w-md mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all relative",
                item.active ? "text-primary font-bold" : "text-[#8E8D8A] hover:text-[#CDCBCA]"
              )}
            >
              {item.active && (
                <span className="absolute -top-1 w-6 h-0.5 rounded-full bg-primary shadow-[0_0_8px_currentColor]" />
              )}
              <Icon className={cn("h-5 w-5 mb-0.5 transition-transform", item.active && "scale-110")} />
              <span className="text-[10px] leading-tight truncate font-medium">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl text-[#8E8D8A] hover:text-[#CDCBCA]"
          aria-label="Open full menu"
        >
          <Menu className="h-5 w-5 mb-0.5" />
          <span className="text-[10px] leading-tight font-medium">Menu</span>
        </button>
      </div>
    </nav>
  );
}
