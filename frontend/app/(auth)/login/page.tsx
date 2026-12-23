"use client";

import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { RegionLanguageSelector } from "@/components/ui/region-language-selector";
import { RolePicker } from "@/components/auth/role-picker";
import { ROLE_MAP, UserRole } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import Link from "next/link";
import api from "@/lib/api";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import {
  TypingText,
  TypingTextCursor,
} from "@/components/ui/typing-text";
import { auth } from "@/lib/firebase";
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from "firebase/auth";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
  InputOTPSeparator,
  REGEXP_ONLY_DIGITS,
} from "@/components/ui/input-otp";
import {
  Phone,
  Mail,
  Lock,
  Loader2,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Sprout,
  TrendingUp,
  Tractor,
  Truck,
  Snowflake,
  FlaskConical,
  Factory,
  RefreshCw,
} from "lucide-react";

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
    confirmationResult?: ConfirmationResult;
  }
}

export default function LoginPage() {
  const { login, loginWithOtp, loginWithFirebasePhone, demoLogin } = useAuth();
  const { t } = useLanguage();
  const { toast } = useToast();

  // Who is signing in? (Asked right at login!)
  const [selectedRole, setSelectedRole] = useState<UserRole>("farmer");
  const [roleChangedByUser, setRoleChangedByUser] = useState(false);

  // Auth Channel: Email OTP vs Mobile SMS vs Email Password
  const [otpChannel, setOtpChannel] = useState<"email" | "phone" | "password">("email");
  const [emailOtp, setEmailOtp] = useState("");
  const [passwordEmail, setPasswordEmail] = useState("");
  const [passwordValue, setPasswordValue] = useState("");
  const [isLoggingInPassword, setIsLoggingInPassword] = useState(false);

  const [phone, setPhone] = useState("");
  const [sentOtpTarget, setSentOtpTarget] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [isFirebaseMode, setIsFirebaseMode] = useState(false);
  const verifyingRef = useRef(false);

  useEffect(() => {
    if (!otpSent || isVerifyingOtp || verifyingRef.current) return;
    const trimmed = otp.trim();
    if (trimmed.length === 6) {
      handleVerifyOtp(undefined, trimmed);
    }
  }, [otp, otpSent, isVerifyingOtp]);

  useEffect(() => {
    if (!otpSent || typeof window === "undefined" || !("OTPCredential" in window)) return;
    const ac = new AbortController();
    (navigator as any).credentials
      ?.get({ otp: { transport: ["sms"] }, signal: ac.signal })
      .then((otpCredential: any) => {
        if (otpCredential?.code) {
          setOtp(otpCredential.code);
          handleVerifyOtp(undefined, otpCredential.code);
        }
      })
      .catch(() => {});
    return () => ac.abort();
  }, [otpSent]);

  const [isDemoLoading, setIsDemoLoading] = useState<string | null>(null);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsLoggingInPassword(true);
      await login({
        email: passwordEmail.trim().toLowerCase(),
        password: passwordValue,
        role: selectedRole,
        switch_role: roleChangedByUser,
      });
      toast({
        title: "Welcome to KrishiConnect!",
        description: "Signed in successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Login Failed",
        description: error?.response?.data?.detail || error?.message || "Invalid email or password",
        variant: "destructive",
      });
    } finally {
      setIsLoggingInPassword(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (otpChannel === "email") {
      const cleanEmail = emailOtp.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes("@")) {
        toast({
          title: "Invalid Email",
          description: "Please enter a valid email address.",
          variant: "destructive",
        });
        return;
      }

      try {
        setIsSendingOtp(true);
        await api.post("/auth/otp/send", { email: cleanEmail, role: selectedRole });
        setSentOtpTarget(cleanEmail);
        setOtpSent(true);
        setResendTimer(60);
        setIsFirebaseMode(false);
        toast({
          title: "OTP Dispatched!",
          description: `6-digit verification code sent to ${cleanEmail}. Check Inbox & Spam!`,
        });

        const interval = setInterval(() => {
          setResendTimer((prev) => {
            if (prev <= 1) {
              clearInterval(interval);
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      } catch (error: any) {
        toast({
          title: "Error Sending OTP",
          description: error.response?.data?.detail || error.message || "Failed to send OTP",
          variant: "destructive",
        });
      } finally {
        setIsSendingOtp(false);
      }
      return;
    }

    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      toast({
        title: "Invalid Number",
        description: "Please enter a valid 10-digit Indian mobile number.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSendingOtp(true);
      try {
        if (!window.recaptchaVerifier) {
          window.recaptchaVerifier = new RecaptchaVerifier(auth, "recaptcha-container", {
            size: "invisible",
            callback: () => {},
            "expired-callback": () => {
              if (window.recaptchaVerifier) {
                window.recaptchaVerifier.clear();
                window.recaptchaVerifier = undefined;
              }
            },
          });
        }

        const formattedPhone = `+91${cleanPhone}`;
        const confirmation = await signInWithPhoneNumber(auth, formattedPhone, window.recaptchaVerifier);
        setConfirmationResult(confirmation);
        window.confirmationResult = confirmation;
        setIsFirebaseMode(true);

        toast({
          title: "Real SMS OTP Dispatched!",
          description: `Google Firebase has sent a 6-digit SMS code to +91 ${cleanPhone}.`,
        });
      } catch {
        await api.post("/auth/otp/send", { phone: cleanPhone, role: selectedRole });
        setIsFirebaseMode(false);
        toast({
          title: "OTP Dispatched",
          description: `Verification code has been dispatched to +91 ${cleanPhone}.`,
        });
      }

      setSentOtpTarget(cleanPhone);
      setOtpSent(true);
      setResendTimer(60);

      const interval = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (error: any) {
      toast({
        title: "Error sending OTP",
        description: error.message || error.response?.data?.detail || "Failed to send OTP",
        variant: "destructive",
      });
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent, explicitCode?: string) => {
    if (e) e.preventDefault();
    if (verifyingRef.current) return;

    const code = (explicitCode || otp).trim();
    if (!code) {
      toast({ title: "OTP Required", description: "Please enter the OTP code", variant: "destructive" });
      return;
    }

    try {
      verifyingRef.current = true;
      setIsVerifyingOtp(true);
      if (otpChannel === "email") {
        const cleanEmail = (sentOtpTarget || emailOtp).trim().toLowerCase();
        await loginWithOtp({ email: cleanEmail }, code, undefined, selectedRole, roleChangedByUser);
        toast({ title: "Welcome to KrishiConnect!", description: "Successfully verified via Email OTP." });
      } else {
        const cleanPhone = (sentOtpTarget || phone).replace(/\D/g, "").slice(-10);
        const activeConfirmation = confirmationResult || window.confirmationResult;

        if (activeConfirmation && isFirebaseMode) {
          const credential = await activeConfirmation.confirm(code);
          const idToken = await credential.user.getIdToken();
          await loginWithFirebasePhone(idToken, cleanPhone, undefined, selectedRole, roleChangedByUser);
          toast({ title: "Welcome to KrishiConnect!", description: "Phone successfully verified via Firebase." });
        } else {
          await loginWithOtp({ phone: cleanPhone }, code, undefined, selectedRole, roleChangedByUser);
          toast({ title: "Welcome to KrishiConnect!", description: "Successfully verified and logged in." });
        }
      }
    } catch (error: any) {
      verifyingRef.current = false;
      setIsVerifyingOtp(false);
      setOtp("");
      toast({
        title: "Verification Failed",
        description: error.response?.data?.detail || error.message || "Invalid OTP entered. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    try {
      setIsDemoLoading(role);
      await demoLogin(role);
      toast({
        title: `Logged in as ${ROLE_MAP[role].shortLabel}`,
        description: `Opening dedicated ${ROLE_MAP[role].label} portal.`,
      });
    } catch (error: any) {
      toast({
        title: "Demo login failed",
        description: error.response?.data?.detail || "Could not log in with demo account",
        variant: "destructive",
      });
    } finally {
      setIsDemoLoading(null);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/20 dark:border-white/12 bg-gradient-to-b from-white/[0.12] via-white/[0.05] to-white/[0.02] dark:from-white/[0.08] dark:via-black/45 dark:to-black/65 backdrop-blur-3xl shadow-[inset_0_1px_2.5px_rgba(255,255,255,0.4),0_24px_64px_rgba(0,0,0,0.5),0_0_45px_rgba(16,185,129,0.08)] p-6 sm:p-8 space-y-5">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/[0.18] via-emerald-500/[0.05] to-transparent" />
      <div className="pointer-events-none absolute -top-20 -right-20 w-48 h-48 rounded-full bg-emerald-500/15 blur-3xl" />

      <div className="relative z-10 space-y-5">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 text-emerald-400 text-xs font-bold">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t("login.secureBadge")}</span>
            </div>
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-white/15 bg-white/5 text-[11px] font-semibold text-muted-foreground">
              <Sparkles className="h-3 w-3 text-emerald-400" />
              <span>7 Dedicated Portals</span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground font-plus-jakarta">
            {t("login.title")}
          </h1>

          <div className="min-h-[22px] flex items-center overflow-hidden">
            <TypingText
              text={[
                "Separate portals for Farmers, F&O Buyers, Renters & Labs.",
                "Aadhaar & PAN KYC required before verified trade.",
                "Live location-wise crop demand & auction bidding.",
              ]}
              duration={35}
              holdDelay={1800}
              loop={true}
              className="text-xs font-semibold text-emerald-400/90 font-mono tracking-tight"
            >
              <TypingTextCursor className="ml-1 h-3.5 w-1 rounded-full bg-emerald-400" />
            </TypingText>
          </div>
        </div>

        {/* STEP 1 RIGHT AT LOGIN: WHO IS SIGNING IN? */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Who is signing in? (Select Portal)
            </Label>
            <span className="text-[11px] text-muted-foreground font-semibold">
              {ROLE_MAP[selectedRole].shortLabel}
            </span>
          </div>
          <RolePicker
            selectedRole={selectedRole}
            onSelect={(r) => {
              setSelectedRole(r);
              setRoleChangedByUser(true);
            }}
            compact
          />
        </div>

        {/* Regional & Language Calibration */}
        <RegionLanguageSelector variant="login" />

        {/* Google Sign In (Passes roleHint and opens Onboarding for basic details!) */}
        <div className="space-y-3">
          <GoogleSignInButton text="continue_with" roleHint={selectedRole} switchRole={roleChangedByUser} />

          <div className="relative flex items-center justify-center py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-white/12 dark:border-white/10" />
            </div>
            <span className="relative rounded-full border border-white/15 bg-black/60 px-3.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">
              or sign in with
            </span>
          </div>
        </div>

        {/* Auth Channels: Email OTP | Mobile SMS | Password */}
        <div className="space-y-4">
          <div id="recaptcha-container" />

          {!otpSent && (
            <div className="grid grid-cols-3 p-1 rounded-2xl border border-white/18 bg-black/45">
              <button
                type="button"
                onClick={() => {
                  verifyingRef.current = false;
                  setOtpChannel("email");
                  setOtpSent(false);
                  setOtp("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
                  otpChannel === "email"
                    ? "bg-emerald-500 text-black font-extrabold shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email OTP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  verifyingRef.current = false;
                  setOtpChannel("phone");
                  setOtpSent(false);
                  setOtp("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
                  otpChannel === "phone"
                    ? "bg-emerald-500 text-black font-extrabold shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Phone className="h-3.5 w-3.5" />
                <span>Mobile SMS</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  verifyingRef.current = false;
                  setOtpChannel("password");
                  setOtpSent(false);
                  setOtp("");
                }}
                className={`py-2 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
                  otpChannel === "password"
                    ? "bg-emerald-500 text-black font-extrabold shadow"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Password</span>
              </button>
            </div>
          )}

          {otpChannel === "password" ? (
            <form onSubmit={handlePasswordLogin} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="pwEmail" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Email Address
                </Label>
                <input
                  id="pwEmail"
                  type="email"
                  placeholder="you@example.com"
                  value={passwordEmail}
                  onChange={(e) => setPasswordEmail(e.target.value)}
                  className="w-full rounded-2xl border border-white/20 bg-black/60 px-4 py-3 text-sm font-semibold text-white placeholder:text-muted-foreground/40 focus:border-emerald-400 outline-none"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pwPass" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Password
                </Label>
                <input
                  id="pwPass"
                  type="password"
                  placeholder="Enter password"
                  value={passwordValue}
                  onChange={(e) => setPasswordValue(e.target.value)}
                  className="w-full rounded-2xl border border-white/20 bg-black/60 px-4 py-3 text-sm font-semibold text-white placeholder:text-muted-foreground/40 focus:border-emerald-400 outline-none"
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={isLoggingInPassword}
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 text-white font-bold text-sm"
              >
                {isLoggingInPassword ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Signing in...</span>
                ) : (
                  <span className="flex items-center gap-2">Sign In to {ROLE_MAP[selectedRole].shortLabel} Portal <ArrowRight className="h-4 w-4" /></span>
                )}
              </Button>
            </form>
          ) : !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              {otpChannel === "email" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="emailOtp" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Email Address
                  </Label>
                  <div className="relative flex items-center">
                    <Mail className="absolute left-4 h-4 w-4 text-emerald-400 pointer-events-none" />
                    <input
                      id="emailOtp"
                      type="email"
                      autoComplete="email"
                      placeholder="Enter your email address"
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value)}
                      className="w-full rounded-2xl border border-white/20 bg-black/60 pl-11 pr-4 py-3 text-sm font-semibold text-white placeholder:text-muted-foreground/40 focus:border-emerald-400 outline-none"
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="phone" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("login.phoneLabel")}
                  </Label>
                  <div className="relative flex items-center rounded-2xl border border-white/20 bg-black/60 overflow-hidden">
                    <div className="flex items-center gap-1.5 px-3.5 py-3 border-r border-white/10 bg-white/[0.02] text-sm font-extrabold text-foreground">
                      <span>+91</span>
                    </div>
                    <input
                      id="phone"
                      type="tel"
                      placeholder={t("login.phonePlaceholder")}
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                      className="w-full bg-transparent px-3.5 py-3 text-sm font-semibold text-white placeholder:text-muted-foreground/40 outline-none"
                      required
                    />
                  </div>
                </div>
              )}

              <Button
                type="submit"
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 text-white font-bold text-sm"
                disabled={
                  isSendingOtp ||
                  (otpChannel === "email" ? !emailOtp.includes("@") : phone.replace(/\D/g, "").length !== 10)
                }
              >
                {isSendingOtp ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {t("login.sendingOtp")}</span>
                ) : (
                  <span className="flex items-center gap-2">Send Verification Code <ArrowRight className="h-4 w-4" /></span>
                )}
              </Button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                <div className="truncate pr-2">
                  <span className="text-[11px] text-emerald-400 font-bold block uppercase">Code sent to</span>
                  <span className="text-sm font-extrabold text-foreground truncate block">
                    {otpChannel === "email" ? (sentOtpTarget || emailOtp) : `+91 ${sentOtpTarget || phone}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    verifyingRef.current = false;
                    setOtpSent(false);
                    setOtp("");
                  }}
                  className="text-xs text-emerald-400 underline font-bold shrink-0"
                >
                  Change
                </button>
              </div>

              <div className="space-y-2 text-center">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                  {t("login.enterOtp")}
                </Label>
                <div className="flex justify-center py-2">
                  <InputOTP
                    maxLength={6}
                    pattern={REGEXP_ONLY_DIGITS}
                    value={otp}
                    onChange={(val) => setOtp(val)}
                    onComplete={(completedVal) => {
                      if (!verifyingRef.current && !isVerifyingOtp) {
                        handleVerifyOtp(undefined, completedVal);
                      }
                    }}
                    autoFocus
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                    </InputOTPGroup>
                    <InputOTPSeparator />
                    <InputOTPGroup>
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              </div>

              {isVerifyingOtp && (
                <div className="flex items-center justify-center gap-2 py-2 text-xs font-bold text-emerald-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying code...</span>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Didn&apos;t receive code?</span>
                {resendTimer > 0 ? (
                  <span className="font-mono">Resend in {resendTimer}s</span>
                ) : (
                  <button type="button" onClick={handleSendOtp} className="text-emerald-400 font-bold hover:underline flex items-center gap-1">
                    <RefreshCw className="h-3 w-3" /> Resend
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 1-CLICK MULTI-ROLE DEMO LOGIN */}
        <div className="pt-2 border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-bold text-foreground flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" /> Quick Role Demo Portals:
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="demo-login-farmer"
              onClick={() => handleDemoLogin("farmer")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1.5 h-10 px-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              {isDemoLoading === "farmer" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sprout className="h-3.5 w-3.5" />}
              <span>Farmer</span>
            </button>

            <button
              type="button"
              data-testid="demo-login-fno_buyer"
              onClick={() => handleDemoLogin("fno_buyer")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1.5 h-10 px-2 rounded-xl border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              {isDemoLoading === "fno_buyer" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TrendingUp className="h-3.5 w-3.5" />}
              <span>F&amp;O Buyer</span>
            </button>

            <button
              type="button"
              data-testid="demo-login-equipment_renter"
              onClick={() => handleDemoLogin("equipment_renter")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1.5 h-10 px-2 rounded-xl border border-violet-500/35 bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              {isDemoLoading === "equipment_renter" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Tractor className="h-3.5 w-3.5" />}
              <span>Renter</span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => handleDemoLogin("transporter")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1 h-8 px-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-200 cursor-pointer"
            >
              <Truck className="h-3 w-3 text-amber-400" />
              <span>Transport</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin("cold_storage")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1 h-8 px-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-200 cursor-pointer"
            >
              <Snowflake className="h-3 w-3 text-cyan-400" />
              <span>Cold</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin("soil_lab")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1 h-8 px-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-200 cursor-pointer"
            >
              <FlaskConical className="h-3 w-3 text-teal-400" />
              <span>Soil Lab</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin("industrialist")}
              disabled={isDemoLoading !== null}
              className="flex items-center justify-center gap-1 h-8 px-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-[10px] font-semibold text-zinc-200 cursor-pointer"
            >
              <Factory className="h-3 w-3 text-orange-400" />
              <span>Industry</span>
            </button>
          </div>
        </div>

        {/* Footer link to register */}
        <p className="text-xs sm:text-sm text-center text-muted-foreground pt-1">
          {t("login.needAccount")}{" "}
          <Link href="/register" className="font-bold text-emerald-400 hover:text-emerald-300 hover:underline underline-offset-4">
            {t("login.registerNow")}
          </Link>
        </p>
      </div>
    </div>
  );
}
