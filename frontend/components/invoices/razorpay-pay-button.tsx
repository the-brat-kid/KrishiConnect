"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";
import {
  executeRazorpayCheckout,
  RazorpayVerifyResponse,
} from "@/hooks/use-payments";
import { useToast } from "@/components/ui/use-toast";
import { formatCurrency } from "@/lib/utils";

interface RazorpayPayButtonProps {
  invoiceId: string;
  invoiceNumber?: string;
  amount: number;
  isPublic?: boolean;
  label?: string;
  sublabel?: string;
  className?: string;
  disabled?: boolean;
  onSuccess?: (result: RazorpayVerifyResponse) => void;
  onError?: (message: string) => void;
  onDismiss?: () => void;
}

export function RazorpayPayButton({
  invoiceId,
  invoiceNumber,
  amount,
  isPublic = false,
  label,
  sublabel,
  className,
  disabled = false,
  onSuccess,
  onError,
  onDismiss,
}: RazorpayPayButtonProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<"idle" | "creating" | "checkout" | "verifying">("idle");

  const isBusy = stage !== "idle";

  const handleClick = async () => {
    if (!invoiceId || isBusy || disabled) return;

    await executeRazorpayCheckout({
      invoiceId,
      invoiceNumber,
      amount,
      isPublic,
      onStageChange: setStage,
      onSuccess: async (verifyRes) => {
        if (!isPublic) {
          queryClient.invalidateQueries({ queryKey: ["invoices"] });
          queryClient.invalidateQueries({ queryKey: ["invoices", invoiceId] });
        }
        toast({
          title: "Payment Verified via Razorpay",
          description:
            verifyRes.message ||
            `Invoice #${invoiceNumber || ""} marked as Paid.`,
        });
        await onSuccess?.(verifyRes);
      },
      onError: (msg) => {
        toast({
          title: "Razorpay Payment Notice",
          description: msg,
          variant: "destructive",
        });
        onError?.(msg);
      },
      onDismiss,
    });
  };

  const buttonText =
    stage === "creating"
      ? "Creating Razorpay Order..."
      : stage === "checkout"
      ? "Complete Payment in Razorpay..."
      : stage === "verifying"
      ? "Verifying Payment Signature..."
      : label || `Pay ${formatCurrency(amount)} via Razorpay`;

  return (
    <div className="space-y-2 w-full">
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy || disabled}
        className={
          className ||
          "btn-liquid-glass w-full h-12 rounded-2xl border border-indigo-400/35 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-100 hover:text-white flex items-center justify-center gap-2.5 font-bold text-xs shadow-[0_0_20px_rgba(99,102,241,0.22)] transition-all cursor-pointer disabled:opacity-60"
        }
      >
        {isBusy ? (
          <Loader2 className="h-4 w-4 animate-spin text-indigo-300 shrink-0" />
        ) : (
          <CreditCard className="h-4 w-4 text-indigo-300 shrink-0" />
        )}
        <span>{buttonText}</span>
      </button>
      {sublabel && (
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>{sublabel}</span>
        </div>
      )}
    </div>
  );
}
