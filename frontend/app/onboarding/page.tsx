"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ROLE_MAP, UserRole, isKycVerified, normalizeRole } from "@/lib/roles";
import { STATE_NAMES, getMandisForState } from "@/lib/mandi-regions";
import { RolePicker } from "@/components/auth/role-picker";
import { KycVerificationHub } from "@/components/kyc/kyc-verification-hub";
import { ParallaxBackground } from "@/components/layout/parallax-background";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import {
  ShieldCheck,
  User,
  Phone,
  MapPin,
  Building2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

export default function OnboardingPage() {
  const { user, businessProfile, completeOnboarding, logout } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const initialRole: UserRole =
    user?.role && user.role !== "pending"
      ? normalizeRole(user.role, "farmer")
      : "farmer";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [businessName, setBusinessName] = useState(businessProfile?.business_name || "");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(
    businessProfile?.district || getMandisForState("Odisha")[0]?.district || "Khordha"
  );
  const [address, setAddress] = useState(businessProfile?.address || "");
  const [gstNumber, setGstNumber] = useState(businessProfile?.gst_number || "");
  const [upiId, setUpiId] = useState(businessProfile?.upi_id || "");
  const [specialty, setSpecialty] = useState(businessProfile?.specialty || "");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user?.full_name && !fullName) setFullName(user.full_name);
    if (user?.phone && !phone) setPhone(user.phone);
    if (user?.role && user.role !== "pending") {
      setSelectedRole(normalizeRole(user.role, "farmer"));
    }
  }, [user]);

  const roleDef = ROLE_MAP[selectedRole];
  const mandisForState = getMandisForState(stateName);

  const handleStateChange = (newState: string) => {
    setStateName(newState);
    const list = getMandisForState(newState);
    if (list.length > 0) {
      setDistrict(list[0].district);
    }
  };

  const handleContinueFromDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (!fullName.trim()) {
      toast({ title: "Full name required", variant: "destructive" });
      return;
    }
    if (cleanPhone.length !== 10) {
      toast({
        title: "Valid 10-digit mobile required",
        description: "Please enter your 10-digit Indian mobile number.",
        variant: "destructive",
      });
      return;
    }
    setStep(3);
  };

  const handleFinishOnboarding = async () => {
    try {
      setIsSaving(true);
      await completeOnboarding({
        role: selectedRole,
        full_name: fullName.trim(),
        phone: phone.replace(/\D/g, "").slice(-10),
        business_name: (businessName || fullName).trim(),
        state: stateName,
        district,
        address: address.trim() || undefined,
        gst_number: gstNumber.trim() || undefined,
        upi_id: upiId.trim() || undefined,
        specialty: specialty.trim() || undefined,
      });
      toast({
        title: `Welcome to ${roleDef.label} Portal!`,
        description: isKycVerified(user)
          ? "Your verified profile is ready."
          : "Profile saved. Complete Aadhaar or PAN verification anytime to unlock verified actions.",
      });
    } catch (err: any) {
      toast({
        title: "Setup failed",
        description: err?.response?.data?.detail || err?.message || "Could not complete onboarding.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background relative flex items-center justify-center p-4 sm:p-8 overflow-y-auto">
      <ParallaxBackground intensity={0.4} showMistyCanopy={false} />

      <div className="relative z-10 w-full max-w-3xl rounded-3xl border border-white/20 bg-black/75 backdrop-blur-3xl shadow-[0_24px_64px_rgba(0,0,0,0.75)] p-6 sm:p-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/35 text-xs font-bold">
                <Sparkles className="h-3 w-3 mr-1" /> Step {step} of 3 • Account Setup
              </Badge>
              {user?.email && (
                <span className="text-xs text-muted-foreground font-mono truncate max-w-[200px]">
                  {user.email}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Complete Your KrishiConnect Profile
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 mt-1">
              Tell us who you are so we open your dedicated portal — never mixed with unrelated pages.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={logout}
            className="text-xs border-white/15 text-zinc-300 hover:text-white self-start"
          >
            Switch Account
          </Button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          {[
            { num: 1, title: "1. Select Role" },
            { num: 2, title: "2. Basic Details" },
            { num: 3, title: "3. Aadhaar / PAN KYC" },
          ].map((s) => (
            <div
              key={s.num}
              className={`p-2.5 rounded-xl border text-center font-bold transition-all ${
                step === s.num
                  ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                  : step > s.num
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                  : "border-white/10 bg-white/[0.02] text-zinc-400"
              }`}
            >
              {s.title}
            </div>
          ))}
        </div>

        {/* STEP 1: CHOOSE ROLE */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Who are you joining as?</h2>
              <p className="text-xs text-zinc-300">
                Each role unlocks its own separate dashboard &amp; specialized tools.
              </p>
            </div>

            <RolePicker selectedRole={selectedRole} onSelect={setSelectedRole} />

            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 flex items-center justify-between gap-3">
              <div>
                <span className="font-bold text-white block">{roleDef.label}</span>
                <span>{roleDef.description}</span>
              </div>
              <Button
                type="button"
                onClick={() => setStep(2)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 h-10 rounded-xl shrink-0"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: BASIC DETAILS */}
        {step === 2 && (
          <form onSubmit={handleContinueFromDetails} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">Full Name *</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    required
                    className="pl-9 bg-black/50 border-white/15 text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">10-Digit Mobile Number *</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="9876543210"
                    required
                    className="pl-9 bg-black/50 border-white/15 text-white font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">{roleDef.businessNameLabel} *</Label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={roleDef.businessNamePlaceholder}
                    required
                    className="pl-9 bg-black/50 border-white/15 text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">Primary Crops / Services Specialty (Optional)</Label>
                <Input
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="e.g. Basmati, Cold Chain, Tractors, Soil NPK"
                  className="bg-black/50 border-white/15 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">State *</Label>
                <select
                  value={stateName}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-white/15 bg-black/70 text-sm text-white"
                >
                  {STATE_NAMES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">District / Mandi Hub *</Label>
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-white/15 bg-black/70 text-sm text-white"
                >
                  {mandisForState.map((m) => (
                    <option key={m.id} value={m.district}>
                      {m.district} ({m.name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-zinc-200">Shop / Farm / Mandi Address</Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-400" />
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Plot / Village / APMC Market Yard"
                  className="pl-9 bg-black/50 border-white/15 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">GST Number (Optional)</Label>
                <Input
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="21ABCDE1234F1Z5"
                  className="bg-black/50 border-white/15 text-white font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-200">UPI ID for Settlements (Optional)</Label>
                <Input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@upi"
                  className="bg-black/50 border-white/15 text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                className="border-white/15 text-zinc-200"
              >
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Back
              </Button>
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6"
              >
                <span>Next: Identity Verification</span>
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </div>
          </form>
        )}

        {/* STEP 3: AADHAAR OR PAN VERIFICATION */}
        {step === 3 && (
          <div className="space-y-5">
            <KycVerificationHub />

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/10">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
                className="border-white/15 text-zinc-200 w-full sm:w-auto"
              >
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Edit Details
              </Button>

              <Button
                type="button"
                onClick={handleFinishOnboarding}
                disabled={isSaving}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 h-11 rounded-xl w-full sm:w-auto"
              >
                {isSaving ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Opening {roleDef.shortLabel} Portal...</span>
                ) : isKycVerified(user) ? (
                  <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> Verified! Enter {roleDef.shortLabel} Portal</span>
                ) : (
                  <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Enter {roleDef.shortLabel} Portal (Verify Later)</span>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
