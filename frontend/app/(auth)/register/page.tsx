"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { RegionLanguageSelector } from "@/components/ui/region-language-selector";
import { RolePicker } from "@/components/auth/role-picker";
import { ROLE_MAP, UserRole } from "@/lib/roles";
import { STATE_NAMES, getMandisForState } from "@/lib/mandi-regions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import Link from "next/link";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import {
  Loader2,
  Lock,
  User,
  MapPin,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Building2,
} from "lucide-react";

export default function RegisterPage() {
  const { currentRegionDef } = useLanguage();
  const initialRegion =
    currentRegionDef?.name && STATE_NAMES.includes(currentRegionDef.name)
      ? currentRegionDef.name
      : "Odisha";

  const [role, setRole] = useState<UserRole>("farmer");
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [userState, setUserState] = useState(initialRegion);
  const [district, setDistrict] = useState(getMandisForState(initialRegion)[0]?.district || "Khordha");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (currentRegionDef?.name && STATE_NAMES.includes(currentRegionDef.name)) {
      setUserState(currentRegionDef.name);
      const mandis = getMandisForState(currentRegionDef.name);
      if (mandis[0]) setDistrict(mandis[0].district);
    }
  }, [currentRegionDef?.name]);

  const [showOptional, setShowOptional] = useState(false);
  const [gstNumber, setGstNumber] = useState("");
  const [upiId, setUpiId] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const { register } = useAuth();
  const { toast } = useToast();

  const roleDef = ROLE_MAP[role];
  const mandisForState = getMandisForState(userState);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);

    if (cleanPhone.length !== 10) {
      toast({
        title: "Invalid Mobile",
        description: "Please enter a valid 10-digit mobile number.",
        variant: "destructive",
      });
      return;
    }

    if (password.length < 6) {
      toast({
        title: "Weak Password",
        description: "Password must be at least 6 characters.",
        variant: "destructive",
      });
      return;
    }

    const finalEmail = email.trim() || `user_${cleanPhone}@krishiconnect.in`;
    const finalAddress = address.trim() ? `${address.trim()}, ${district}, ${userState}` : `${district}, ${userState}`;

    try {
      setIsLoading(true);
      await register({
        full_name: name.trim(),
        email: finalEmail,
        password: password,
        phone: cleanPhone,
        business_name: (businessName || name).trim(),
        business_type: role,
        state: userState,
        district: district,
        address: finalAddress,
        gst_number: gstNumber.trim() || undefined,
        upi_id: upiId.trim() || undefined,
      });

      toast({
        title: "Account Created!",
        description: `Welcome to your ${roleDef.label} portal. Please verify Aadhaar or PAN to unlock verified actions.`,
      });
    } catch (error: any) {
      toast({
        title: "Registration Failed",
        description: error.response?.data?.detail || error.message || "Failed to create account",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 mb-1">
          <Badge variant="outline" className="text-emerald-400 bg-emerald-500/10 border-emerald-500/30 text-xs font-semibold">
            <ShieldCheck className="h-3 w-3 mr-1 text-emerald-400" /> Dedicated Multi-Role Portal
          </Badge>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Join KrishiConnect</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Choose your role to get a dedicated portal. Verify Aadhaar or PAN after signup to activate your verified badge.
        </p>
      </div>

      <RegionLanguageSelector variant="login" />

      {/* Google Sign Up (routes to /onboarding to confirm role & basic details!) */}
      <div className="space-y-3">
        <GoogleSignInButton text="signup_with" roleHint={role} />

        <div className="relative flex items-center justify-center pt-1">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <span className="relative bg-background px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            or register manually
          </span>
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {/* Step 1: Select Your Role (All 7 Roles) */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold uppercase text-muted-foreground">
            I am joining as: <strong className="text-emerald-400">{roleDef.label}</strong>
          </Label>
          <RolePicker selectedRole={role} onSelect={setRole} compact />
        </div>

        {/* Full Name */}
        <div className="space-y-1.5">
          <Label htmlFor="name" className="text-xs font-semibold uppercase text-muted-foreground">
            Full Name *
          </Label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="name"
              type="text"
              placeholder="e.g. Ramesh Sahoo"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="pl-9 text-sm"
              required
            />
          </div>
        </div>

        {/* Business / Shop / Farm Name */}
        <div className="space-y-1.5">
          <Label htmlFor="businessName" className="text-xs font-semibold uppercase text-muted-foreground">
            {roleDef.businessNameLabel}
          </Label>
          <div className="relative">
            <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="businessName"
              type="text"
              placeholder={roleDef.businessNamePlaceholder}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="pl-9 text-sm"
            />
          </div>
        </div>

        {/* Mobile Number */}
        <div className="space-y-1.5">
          <Label htmlFor="phone" className="text-xs font-semibold uppercase text-muted-foreground">
            Mobile Number *
          </Label>
          <div className="flex gap-2">
            <div className="flex items-center px-3 border rounded-md bg-muted/40 text-sm font-semibold text-foreground select-none">
              +91
            </div>
            <Input
              id="phone"
              type="tel"
              placeholder="9876543210"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
              className="text-sm font-medium tracking-wider flex-1"
              required
            />
          </div>
        </div>

        {/* State & District */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="state" className="text-xs font-semibold uppercase text-muted-foreground">
              State / Region
            </Label>
            <select
              id="state"
              value={userState}
              onChange={(e) => {
                const newState = e.target.value;
                setUserState(newState);
                const list = getMandisForState(newState);
                if (list[0]) setDistrict(list[0].district);
              }}
              className="w-full h-10 px-3 rounded-md border border-input bg-card text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring font-medium"
            >
              {STATE_NAMES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="district" className="text-xs font-semibold uppercase text-muted-foreground">
              District / Mandi Hub
            </Label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-600" />
              <select
                id="district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-md border border-input bg-card text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring font-medium"
              >
                {mandisForState.map((m) => (
                  <option key={m.id} value={m.district}>
                    {m.district} ({m.name})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Email & Password */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-semibold uppercase text-muted-foreground">
              Email (For Login)
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-xs font-semibold uppercase text-muted-foreground">
              Set Password *
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Min 6 chars"
                className="pl-9 pr-9 text-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Optional Section */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="text-xs text-primary font-semibold hover:underline flex items-center gap-1"
          >
            {showOptional ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>Additional Details: Address, GSTIN, UPI ID (Optional)</span>
          </button>

          {showOptional && (
            <div className="mt-3 p-3.5 rounded-lg bg-muted/40 border space-y-3">
              <div className="space-y-1">
                <Label htmlFor="address" className="text-xs text-muted-foreground">
                  Village / Shop / Market Address
                </Label>
                <Input
                  id="address"
                  type="text"
                  placeholder="e.g. Unit-1 Mandi, Rasulgarh"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-8 text-xs bg-card"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="gstNumber" className="text-xs text-muted-foreground">
                    GST Number
                  </Label>
                  <Input
                    id="gstNumber"
                    type="text"
                    placeholder="21AAAAA0000A1Z5"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    className="h-8 text-xs bg-card font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="upiId" className="text-xs text-muted-foreground">
                    UPI ID
                  </Label>
                  <Input
                    id="upiId"
                    type="text"
                    placeholder="name@upi"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="h-8 text-xs bg-card"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <Button
          type="submit"
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-11 text-sm shadow-sm"
          disabled={isLoading}
        >
          {isLoading ? (
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Creating {roleDef.shortLabel} Account...
            </span>
          ) : (
            `Create ${roleDef.shortLabel} Account`
          )}
        </Button>
      </form>

      <p className="text-sm text-center text-muted-foreground">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
