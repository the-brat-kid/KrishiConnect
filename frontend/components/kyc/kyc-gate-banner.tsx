"use client";

import React, { useState } from "react";
import { ShieldAlert, ShieldCheck, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
import { isKycVerified } from "@/lib/roles";
import { KycVerificationHub } from "./kyc-verification-hub";

interface KycGateBannerProps {
  actionLabel?: string;
}

export function KycGateBanner({ actionLabel = "publish listings, participate in bids, or accept orders" }: KycGateBannerProps) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  if (isKycVerified(user)) {
    return null;
  }

  return (
    <>
      <div className="p-4 sm:p-5 rounded-2xl border border-amber-500/45 bg-gradient-to-r from-amber-950/60 via-amber-900/30 to-black/50 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">Verification Required (Aadhaar or PAN)</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/25 text-amber-200 border border-amber-500/40">
                UNVERIFIED
              </span>
            </div>
            <p className="text-xs text-amber-100/80 mt-0.5">
              Your account is currently unverified. Complete Aadhaar or PAN verification to {actionLabel}.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs px-4 h-10 rounded-xl shrink-0 flex items-center gap-1.5"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Verify Aadhaar / PAN Now</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0a0b0d]/95 border-white/15 text-foreground">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <span>Aadhaar or PAN Verification</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Complete either PAN or Aadhaar verification to unlock your verified partner badge and portal actions.
            </DialogDescription>
          </DialogHeader>
          <KycVerificationHub onVerified={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
