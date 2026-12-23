"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Sprout, Store, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/components/ui/use-toast";

interface RoleSelectionModalProps {
  isOpen: boolean;
  onSelectRole: (role: "Farmer" | "Buyer / Industrialist") => void;
}

export function RoleSelectionModal({ isOpen, onSelectRole }: RoleSelectionModalProps) {
  const [selected, setSelected] = useState<"Farmer" | "Buyer / Industrialist">("Farmer");

  return (
    <Dialog open={isOpen}>
      <DialogContent className="sm:max-w-md bg-background/95 backdrop-blur-xl border border-border">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <DialogTitle className="text-xl font-bold">Select Your Role</DialogTitle>
          </div>
          <DialogDescription>
            Choose whether you are joining as a Farmer/Producer or a Buyer/Industrialist (Cold Storage, Logistics, Equipment Rental, Soil Labs).
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-4 py-4">
          <button
            type="button"
            onClick={() => setSelected("Farmer")}
            className={`flex flex-col items-center justify-center p-5 rounded-2xl border-2 transition-all cursor-pointer ${
              selected === "Farmer"
                ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 shadow-md"
                : "border-border hover:border-border/80 bg-card text-muted-foreground"
            }`}
          >
            <Sprout className="w-8 h-8 mb-2 text-emerald-600" />
            <span className="font-semibold text-foreground">Farmer / Producer</span>
            <span className="text-xs text-muted-foreground mt-1 text-center">Crops, Mandi Rates, AI Doctor</span>
          </button>

          <button
            type="button"
            onClick={() => setSelected("Buyer / Industrialist")}
            className={`flex flex-col items-center justify-center p-5 rounded-2xl border-2 transition-all cursor-pointer ${
              selected === "Buyer / Industrialist"
                ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 shadow-md"
                : "border-border hover:border-border/80 bg-card text-muted-foreground"
            }`}
          >
            <Store className="w-8 h-8 mb-2 text-emerald-600" />
            <span className="font-semibold text-foreground">Buyer / Industrialist</span>
            <span className="text-xs text-muted-foreground mt-1 text-center">Cold Storage, Freight, Equipment</span>
          </button>
        </div>

        <Button
          onClick={() => onSelectRole(selected)}
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-xl shadow-lg"
        >
          Continue to Verification & Portal
        </Button>
      </DialogContent>
    </Dialog>
  );
}
