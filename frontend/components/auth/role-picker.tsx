"use client";

import React from "react";
import {
  Sprout,
  TrendingUp,
  Truck,
  Snowflake,
  Tractor,
  FlaskConical,
  Factory,
} from "lucide-react";
import { ROLE_DEFINITIONS, UserRole } from "@/lib/roles";

const ROLE_ICONS: Record<UserRole, React.ComponentType<{ className?: string }>> = {
  farmer: Sprout,
  fno_buyer: TrendingUp,
  transporter: Truck,
  cold_storage: Snowflake,
  equipment_renter: Tractor,
  soil_lab: FlaskConical,
  industrialist: Factory,
};

interface RolePickerProps {
  selectedRole: UserRole;
  onSelect: (role: UserRole) => void;
  compact?: boolean;
}

export function RolePicker({ selectedRole, onSelect, compact = false }: RolePickerProps) {
  return (
    <div className={compact ? "grid grid-cols-2 sm:grid-cols-3 gap-2" : "grid grid-cols-1 sm:grid-cols-2 gap-2.5"}>
      {ROLE_DEFINITIONS.map((role) => {
        const Icon = ROLE_ICONS[role.id];
        const active = selectedRole === role.id;
        return (
          <button
            key={role.id}
            type="button"
            data-testid={`role-option-${role.id}`}
            onClick={() => onSelect(role.id)}
            className={`group text-left rounded-xl border transition-all cursor-pointer ${
              compact ? "p-2.5" : "p-3.5"
            } ${
              active
                ? "border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_20px_rgba(16,185,129,0.2)] ring-1 ring-emerald-400/50"
                : "border-white/15 bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/25 text-zinc-300"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  active ? "bg-emerald-500 text-black" : "bg-white/[0.08] text-emerald-400"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className={`font-bold leading-tight truncate ${compact ? "text-xs" : "text-sm"} ${active ? "text-white" : "text-foreground"}`}>
                  {role.shortLabel}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                  {role.tagline}
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
