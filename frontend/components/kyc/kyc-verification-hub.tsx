"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  CreditCard,
  FileText,
  QrCode,
  Upload,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Lock,
  BadgeCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/auth-context";
import { isKycVerified } from "@/lib/roles";
import { AadhaarKycWidget } from "./aadhaar-kyc-widget";
import api from "@/lib/api";

interface KycVerificationHubProps {
  onVerified?: () => void;
  className?: string;
}

export function KycVerificationHub({ onVerified, className = "" }: KycVerificationHubProps) {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<"pan" | "aadhaar_doc" | "aadhaar_qr">("pan");
  const [statusData, setStatusData] = useState<any>(null);

  // PAN state
  const [panNumber, setPanNumber] = useState("");
  const [panName, setPanName] = useState(user?.full_name || "");
  const [panDob, setPanDob] = useState("");
  const [panFile, setPanFile] = useState<File | null>(null);
  const [isVerifyingPan, setIsVerifyingPan] = useState(false);
  const panFileRef = useRef<HTMLInputElement>(null);

  // Aadhaar Number + Document state
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [aadhaarName, setAadhaarName] = useState(user?.full_name || "");
  const [aadhaarDob, setAadhaarDob] = useState("");
  const [aadhaarPincode, setAadhaarPincode] = useState("");
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [isVerifyingAadhaar, setIsVerifyingAadhaar] = useState(false);
  const aadhaarFileRef = useRef<HTMLInputElement>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.full_name) {
      if (!panName) setPanName(user.full_name);
      if (!aadhaarName) setAadhaarName(user.full_name);
    }
  }, [user?.full_name]);

  const fetchStatus = async () => {
    try {
      const res = await api.get("/kyc/status");
      setStatusData(res.data);
    } catch {
      // ignore if guest
    }
  };

  useEffect(() => {
    fetchStatus();
  }, [user?.kyc_status]);

  const verified = isKycVerified(user) || statusData?.is_verified === true;

  const handlePanVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!panFile) {
      setErrorMsg("Please upload your PAN card image or PDF document.");
      return;
    }

    try {
      setIsVerifyingPan(true);
      const fd = new FormData();
      fd.append("pan_number", panNumber.trim().toUpperCase());
      fd.append("full_name", panName.trim());
      fd.append("dob", panDob.trim());
      fd.append("file", panFile);

      const res = await api.post("/kyc/pan/verify", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      await refreshUser();
      await fetchStatus();
      toast({
        title: "PAN Card Verified!",
        description: res.data?.message || "Your account is now KYC Verified.",
      });
      if (onVerified) onVerified();
    } catch (err: any) {
      const detail = err?.response?.data?.detail || err?.message || "PAN verification failed.";
      setErrorMsg(typeof detail === "string" ? detail : JSON.stringify(detail));
    } finally {
      setIsVerifyingPan(false);
    }
  };

  const handleAadhaarDocVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!aadhaarFile) {
      setErrorMsg("Please upload your Aadhaar card image or e-Aadhaar PDF.");
      return;
    }

    try {
      setIsVerifyingAadhaar(true);
      const fd = new FormData();
      fd.append("aadhaar_number", aadhaarNumber.replace(/\D/g, ""));
      fd.append("full_name", aadhaarName.trim());
      fd.append("dob", aadhaarDob.trim());
      fd.append("pincode", aadhaarPincode.replace(/\D/g, ""));
      fd.append("file", aadhaarFile);

      const res = await api.post("/kyc/aadhaar/verify-document", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      await refreshUser();
      await fetchStatus();
      toast({
        title: "Aadhaar Verified!",
        description: res.data?.message || "Your account is now KYC Verified.",
      });
      if (onVerified) onVerified();
    } catch (err: any) {
      const detail = err?.response?.data?.detail || err?.message || "Aadhaar verification failed.";
      setErrorMsg(typeof detail === "string" ? detail : JSON.stringify(detail));
    } finally {
      setIsVerifyingAadhaar(false);
    }
  };

  return (
    <div className={`space-y-5 ${className}`}>
      {/* Live Status Banner */}
      {verified ? (
        <div className="p-5 rounded-2xl border border-emerald-500/40 bg-[#07140e]/95 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_12px_32px_rgba(16,185,129,0.18)]">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <BadgeCheck className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-white">Identity Verified</h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                  {user?.kyc_method || statusData?.kyc_method || "KYC"} • {user?.kyc_masked_id || statusData?.kyc_masked_id || "VERIFIED"}
                </span>
              </div>
              <p className="text-xs text-zinc-300 mt-0.5">
                Verified Name: <strong className="text-white">{user?.kyc_name || statusData?.kyc_name || user?.full_name}</strong>
                {statusData?.kyc_document_filename ? ` • Document: ${statusData.kyc_document_filename}` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>All Marketplace &amp; Portal Actions Unlocked</span>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-2xl border border-amber-500/40 bg-amber-950/35 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Account Unverified — KYC Pending</h3>
              <p className="text-xs text-amber-200/90 mt-0.5">
                You will not be marked as verified until you verify either your <strong>Aadhaar Card</strong> or <strong>PAN Card</strong>.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 border border-amber-500/40 text-amber-300 shrink-0">
            Status: PENDING
          </span>
        </div>
      )}

      {!verified && (
        <div className="p-5 sm:p-6 rounded-3xl border border-white/15 bg-black/60 backdrop-blur-2xl space-y-5">
          {/* Verification Method Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-white/[0.04] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setTab("pan");
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === "pan"
                  ? "bg-emerald-600 text-white shadow-[0_4px_16px_rgba(16,185,129,0.35)]"
                  : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>PAN Card Verify</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("aadhaar_doc");
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === "aadhaar_doc"
                  ? "bg-emerald-600 text-white shadow-[0_4px_16px_rgba(16,185,129,0.35)]"
                  : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>Aadhaar + Document</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("aadhaar_qr");
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === "aadhaar_qr"
                  ? "bg-emerald-600 text-white shadow-[0_4px_16px_rgba(16,185,129,0.35)]"
                  : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
              }`}
            >
              <QrCode className="h-4 w-4" />
              <span>Aadhaar Secure QR</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: PAN CARD VERIFICATION */}
          {tab === "pan" && (
            <form onSubmit={handlePanVerify} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-200">PAN Card Number *</Label>
                  <Input
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase().slice(0, 10))}
                    placeholder="ABCDE1234F"
                    maxLength={10}
                    required
                    className="h-10 bg-black/50 border-white/15 font-mono uppercase text-sm text-white"
                  />
                  <span className="text-[10px] text-zinc-400 block">Format: 5 Letters + 4 Digits + 1 Letter</span>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-200">Date of Birth / Incorporation *</Label>
                  <Input
                    type="date"
                    value={panDob}
                    onChange={(e) => setPanDob(e.target.value)}
                    required
                    className="h-10 bg-black/50 border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">Full Name as printed on PAN Card *</Label>
                <Input
                  value={panName}
                  onChange={(e) => setPanName(e.target.value)}
                  placeholder="Enter exact name as on PAN"
                  required
                  className="h-10 bg-black/50 border-white/15 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">Upload PAN Card Image / PDF *</Label>
                <input
                  ref={panFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => setPanFile(e.target.files?.[0] || null)}
                />
                <div
                  onClick={() => panFileRef.current?.click()}
                  className="p-5 rounded-2xl border-2 border-dashed border-emerald-500/35 hover:border-emerald-400/70 bg-black/40 cursor-pointer text-center space-y-1.5 transition-all"
                >
                  <Upload className="h-6 w-6 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold text-white">
                    {panFile ? `Selected: ${panFile.name} (${(panFile.size / 1024).toFixed(1)} KB)` : "Click to upload PAN Card (JPG, PNG, WebP, or PDF)"}
                  </p>
                </div>
              </div>

              <Button
                type="submit"
                disabled={isVerifyingPan}
                className="w-full h-11 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl"
              >
                {isVerifyingPan ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Verifying PAN Card...</span>
                ) : (
                  <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Verify PAN Card Now</span>
                )}
              </Button>
            </form>
          )}

          {/* TAB 2: AADHAAR NUMBER + DOCUMENT */}
          {tab === "aadhaar_doc" && (
            <form onSubmit={handleAadhaarDocVerify} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-200">12-Digit Aadhaar Number *</Label>
                  <Input
                    value={aadhaarNumber}
                    onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, "").slice(0, 12))}
                    placeholder="12-digit UIDAI Aadhaar"
                    maxLength={12}
                    required
                    className="h-10 bg-black/50 border-white/15 font-mono text-sm text-white"
                  />
                  <span className="text-[10px] text-zinc-400 block">Validated via UIDAI Verhoeff checksum (never stored in raw form)</span>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-200">6-Digit Pincode *</Label>
                  <Input
                    value={aadhaarPincode}
                    onChange={(e) => setAadhaarPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="751001"
                    maxLength={6}
                    required
                    className="h-10 bg-black/50 border-white/15 font-mono text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-200">Full Name as on Aadhaar *</Label>
                  <Input
                    value={aadhaarName}
                    onChange={(e) => setAadhaarName(e.target.value)}
                    placeholder="Enter exact name as on Aadhaar"
                    required
                    className="h-10 bg-black/50 border-white/15 text-sm text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-200">Date of Birth *</Label>
                  <Input
                    type="date"
                    value={aadhaarDob}
                    onChange={(e) => setAadhaarDob(e.target.value)}
                    required
                    className="h-10 bg-black/50 border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">Upload Aadhaar / e-Aadhaar Document *</Label>
                <input
                  ref={aadhaarFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => setAadhaarFile(e.target.files?.[0] || null)}
                />
                <div
                  onClick={() => aadhaarFileRef.current?.click()}
                  className="p-5 rounded-2xl border-2 border-dashed border-emerald-500/35 hover:border-emerald-400/70 bg-black/40 cursor-pointer text-center space-y-1.5 transition-all"
                >
                  <Upload className="h-6 w-6 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold text-white">
                    {aadhaarFile ? `Selected: ${aadhaarFile.name} (${(aadhaarFile.size / 1024).toFixed(1)} KB)` : "Click to upload Aadhaar Card (JPG, PNG, WebP, or PDF)"}
                  </p>
                </div>
              </div>

              <Button
                type="submit"
                disabled={isVerifyingAadhaar}
                className="w-full h-11 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl"
              >
                {isVerifyingAadhaar ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Verifying Aadhaar...</span>
                ) : (
                  <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Verify Aadhaar &amp; Document</span>
                )}
              </Button>
            </form>
          )}

          {/* TAB 3: OFFLINE AADHAAR SECURE QR */}
          {tab === "aadhaar_qr" && (
            <AadhaarKycWidget
              onVerified={async () => {
                await refreshUser();
                await fetchStatus();
                if (onVerified) onVerified();
              }}
            />
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
              <Lock className="h-3.5 w-3.5" /> Only masked ID &amp; salted hash stored
            </span>
            <span>Mandatory before verified marketplace actions</span>
          </div>
        </div>
      )}
    </div>
  );
}
