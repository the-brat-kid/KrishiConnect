"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/auth-context";
import { isKycVerified } from "@/lib/roles";
import { STATE_NAMES, getMandisForState } from "@/lib/mandi-regions";
import { KycGateBanner } from "@/components/kyc/kyc-gate-banner";
import api from "@/lib/api";
import { FlaskConical, MapPin, ShieldCheck, Plus, Phone, Loader2, CheckCircle2, FileCheck, Pencil } from "lucide-react";

export default function SoilLabsPortal() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [myLabs, setMyLabs] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [labName, setLabName] = useState("");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(businessProfile?.district || "Khordha");
  const [location, setLocation] = useState(businessProfile?.address || "");
  const [accreditation, setAccreditation] = useState("ICAR / Govt Soil Testing Certified");
  const [baseFee, setBaseFee] = useState("199");
  const [turnaroundDays, setTurnaroundDays] = useState("2");
  const [doorstep, setDoorstep] = useState(true);
  const [contact, setContact] = useState(user?.phone || "");
  const [isRegistering, setIsRegistering] = useState(false);

  // Submit Report Modal
  const [reportApt, setReportApt] = useState<any | null>(null);
  const [aptStatus, setAptStatus] = useState("completed");
  const [phResult, setPhResult] = useState("6.5 (Neutral)");
  const [npkResult, setNpkResult] = useState("N: Medium, P: Adequate, K: High");
  const [reportSummary, setReportSummary] = useState("");
  const [isSavingReport, setIsSavingReport] = useState(false);

  // Edit Soil Lab Modal
  const [editLab, setEditLab] = useState<any | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDistrict, setEditDistrict] = useState("");
  const [editFee, setEditFee] = useState("");
  const [editTurnaround, setEditTurnaround] = useState("2");
  const [editPhone, setEditPhone] = useState("");
  const [editDoorstep, setEditDoorstep] = useState(true);
  const [editActive, setEditActive] = useState(true);
  const [isUpdatingLab, setIsUpdatingLab] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [labsRes, aptRes] = await Promise.all([
        api.get("/soil-health/operator/labs"),
        api.get("/soil-health/operator/appointments"),
      ]);
      setMyLabs(Array.isArray(labsRes.data) ? labsRes.data : []);
      setAppointments(Array.isArray(aptRes.data) ? aptRes.data : []);
    } catch (err) {
      console.error("Failed loading soil lab portal:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above before registering your soil testing shop/lab.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsRegistering(true);
      await api.post("/soil-health/labs", {
        name: labName.trim(),
        state: stateName,
        district,
        location: location.trim(),
        contact_phone: contact.trim() || user?.phone || "+91 90000 00000",
        accreditation: accreditation.trim(),
        turnaround_days: parseInt(turnaroundDays) || 2,
        doorstep_collection: doorstep,
        base_fee: parseFloat(baseFee) || 199,
      });

      toast({
        title: "Soil Testing Shop Registered!",
        description: `${labName} is now live for farmers in ${district}, ${stateName} to book soil check appointments.`,
      });
      setLabName("");
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Registration Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not register soil lab.",
        variant: "destructive",
      });
    } finally {
      setIsRegistering(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportApt) return;
    try {
      setIsSavingReport(true);
      await api.patch(`/soil-health/appointments/${reportApt.id}/report`, {
        status: aptStatus,
        ph_result: phResult.trim(),
        npk_result: npkResult.trim(),
        report_summary: reportSummary.trim(),
      });
      toast({ title: "Soil Report & Status Updated!" });
      setReportApt(null);
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Update Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Verify KYC to update reports.",
        variant: "destructive",
      });
    } finally {
      setIsSavingReport(false);
    }
  };

  const handleOpenEditLab = (lab: any) => {
    setEditLab(lab);
    setEditName(lab.name || "");
    setEditLocation(lab.location || "");
    setEditDistrict(lab.district || "");
    setEditFee(String(lab.base_fee || 199));
    setEditTurnaround(String(lab.turnaround_days || 2));
    setEditPhone(lab.contact_phone || "");
    setEditDoorstep(Boolean(lab.doorstep_collection));
    setEditActive(lab.is_active !== false);
  };

  const handleUpdateLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLab) return;
    try {
      setIsUpdatingLab(true);
      await api.patch(`/soil-health/labs/${editLab.id}`, {
        name: editName.trim(),
        location: editLocation.trim(),
        district: editDistrict.trim(),
        base_fee: parseFloat(editFee) || 199,
        turnaround_days: parseInt(editTurnaround) || 2,
        contact_phone: editPhone.trim(),
        doorstep_collection: editDoorstep,
        is_active: editActive,
      });
      toast({
        title: "Soil Testing Shop Updated!",
        description: "Changes saved and immediately visible on Soil Health Check.",
      });
      setEditLab(null);
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Update Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not update soil lab.",
        variant: "destructive",
      });
    } finally {
      setIsUpdatingLab(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-white/10 pb-5">
        <Badge className="bg-teal-500/15 text-teal-300 border-teal-500/35 text-xs font-bold mb-2">
          <FlaskConical className="h-3.5 w-3.5 mr-1" /> Dedicated Soil Testing Lab &amp; Shop Portal
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          Soil Lab Shop Registration &amp; Farmer Test Appointments
        </h1>
        <p className="text-xs sm:text-sm text-zinc-300 mt-1">
          Register your soil testing shop so farmers can discover your lab, book doorstep sampling, and receive NPK/pH reports.
        </p>
      </div>

      <KycGateBanner actionLabel="register your soil testing shop or submit lab test reports" />

      <Tabs defaultValue="labs" className="space-y-6">
        <TabsList className="bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="labs" className="text-xs font-bold">
            My Soil Testing Shops ({myLabs.length})
          </TabsTrigger>
          <TabsTrigger value="appointments" className="text-xs font-bold">
            Farmer Test Appointments ({appointments.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="labs">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Register Soil Testing Shop / Lab</CardTitle>
                <CardDescription>Farmers in your district will immediately see your lab on Soil Health Check.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRegisterLab} className="space-y-3.5">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Shop / Laboratory Name *</Label>
                    <Input placeholder="e.g. Apex Soil Diagnostics" value={labName} onChange={(e) => setLabName(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">State</Label>
                      <select
                        value={stateName}
                        onChange={(e) => {
                          setStateName(e.target.value);
                          const m = getMandisForState(e.target.value);
                          if (m[0]) setDistrict(m[0].district);
                        }}
                        className="w-full h-10 px-2 rounded-md border border-white/15 bg-black/70 text-xs text-white"
                      >
                        {STATE_NAMES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">District *</Label>
                      <Input value={district} onChange={(e) => setDistrict(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Shop Address / Landmark *</Label>
                    <Input placeholder="e.g. Link Road Agro Complex" value={location} onChange={(e) => setLocation(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Base Test Fee (₹) *</Label>
                      <Input type="number" value={baseFee} onChange={(e) => setBaseFee(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Report SLA (Days)</Label>
                      <Input type="number" min={1} max={14} value={turnaroundDays} onChange={(e) => setTurnaroundDays(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Certification / Accreditation</Label>
                    <Input value={accreditation} onChange={(e) => setAccreditation(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Contact Phone *</Label>
                    <Input placeholder="+91 98765 43210" value={contact} onChange={(e) => setContact(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                    <input type="checkbox" checked={doorstep} onChange={(e) => setDoorstep(e.target.checked)} className="h-4 w-4 rounded" />
                    <span>Doorstep Sample Collection Available</span>
                  </label>
                  <Button type="submit" disabled={isRegistering} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                    {isRegistering ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
                    <span>Register Soil Shop Now</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Your Registered Soil Testing Labs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {isLoading ? (
                  <p className="text-xs text-muted-foreground py-8 text-center">Loading labs...</p>
                ) : myLabs.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-8 text-center">
                    No soil testing shops registered under your account yet. Use the form on the left to register your shop.
                  </p>
                ) : (
                  myLabs.map((lab) => (
                    <div key={lab.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-white">{lab.name}</h3>
                          <Badge className={lab.is_active ? "bg-emerald-500/15 text-emerald-300 text-[10px]" : "bg-amber-500/15 text-amber-300 text-[10px]"}>
                            <ShieldCheck className="h-3 w-3 mr-1" /> {lab.is_active ? "Live on Farmer Directory" : "Paused"}
                          </Badge>
                        </div>
                        <div className="text-xs text-zinc-300 flex flex-wrap gap-3">
                          <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-emerald-400" /> {lab.location}, {lab.district} ({lab.state})</span>
                          <span>Fee: ₹{lab.base_fee}</span>
                          <span>SLA: {lab.turnaround_days} days</span>
                          <span><Phone className="inline h-3 w-3 mr-1" />{lab.contact_phone}</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenEditLab(lab)}
                        className="text-xs border-white/20 text-zinc-200 hover:text-white shrink-0"
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit Shop
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="appointments">
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white">Farmer Soil Check Appointments</CardTitle>
              <CardDescription>Record sample collection and publish NPK / pH lab results.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {appointments.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">No farmer appointments received at your labs yet.</p>
              ) : (
                appointments.map((apt) => (
                  <div key={apt.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-white">{apt.farmer_name} — {apt.crop_planned} ({apt.farm_size_acres} Acres)</h4>
                        <Badge className="text-[10px]">{apt.status.toUpperCase()}</Badge>
                      </div>
                      <p className="text-xs text-zinc-300">
                        {apt.village_or_area}, {apt.farm_district} • {apt.test_package} • {apt.appointment_mode} ({apt.time_slot})
                      </p>
                      {apt.ph_result && (
                        <p className="text-xs text-emerald-400 font-semibold">
                          pH: {apt.ph_result} • {apt.npk_result}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setReportApt(apt);
                        setAptStatus(apt.status === "completed" ? "completed" : "completed");
                        setPhResult(apt.ph_result || "6.5");
                        setNpkResult(apt.npk_result || "N: Medium, P: Medium, K: High");
                        setReportSummary(apt.report_summary || "");
                      }}
                      className="bg-teal-600 hover:bg-teal-500 text-white text-xs h-8"
                    >
                      <FileCheck className="h-3.5 w-3.5 mr-1.5" /> Update / Submit Report
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!editLab} onOpenChange={(o) => !o && setEditLab(null)}>
        <DialogContent className="max-w-md bg-[#0b0c0e]/95 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Edit Soil Testing Shop</DialogTitle>
            <DialogDescription className="text-xs text-zinc-300">
              Changes immediately reflect across the Soil Health directory.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateLab} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Shop / Lab Name *</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">District *</Label>
                <Input value={editDistrict} onChange={(e) => setEditDistrict(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Base Fee (₹) *</Label>
                <Input type="number" min={1} value={editFee} onChange={(e) => setEditFee(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Address / Landmark *</Label>
              <Input value={editLocation} onChange={(e) => setEditLocation(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Report SLA (Days)</Label>
                <Input type="number" min={1} max={14} value={editTurnaround} onChange={(e) => setEditTurnaround(e.target.value)} className="bg-black/60 border-white/15 text-white" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Contact Phone *</Label>
                <Input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input type="checkbox" checked={editDoorstep} onChange={(e) => setEditDoorstep(e.target.checked)} className="h-4 w-4 rounded" />
                <span>Doorstep Pickup</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} className="h-4 w-4 rounded" />
                <span>Active on Directory</span>
              </label>
            </div>
            <Button type="submit" disabled={isUpdatingLab} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
              {isUpdatingLab ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <CheckCircle2 className="h-4 w-4 mr-1.5" />}
              <span>Save Shop Changes</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reportApt} onOpenChange={(o) => !o && setReportApt(null)}>
        <DialogContent className="max-w-md bg-[#0b0c0e]/95 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Submit Soil Lab Report</DialogTitle>
            <DialogDescription className="text-xs text-zinc-300">
              Farmer: {reportApt?.farmer_name} • {reportApt?.test_package}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReport} className="space-y-3.5">
            <div className="space-y-1">
              <Label className="text-xs">Appointment Status</Label>
              <select
                value={aptStatus}
                onChange={(e) => setAptStatus(e.target.value)}
                className="w-full h-10 px-2.5 rounded-md border border-white/15 bg-black/70 text-xs text-white"
              >
                <option value="sample_collected">Sample Collected</option>
                <option value="testing">Lab Testing in Progress</option>
                <option value="completed">Report Completed</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Soil pH Reading</Label>
              <Input value={phResult} onChange={(e) => setPhResult(e.target.value)} className="bg-black/60 border-white/15 text-white" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">NPK &amp; Micronutrient Summary</Label>
              <Input value={npkResult} onChange={(e) => setNpkResult(e.target.value)} className="bg-black/60 border-white/15 text-white" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Agronomy Recommendation</Label>
              <Input value={reportSummary} onChange={(e) => setReportSummary(e.target.value)} placeholder="e.g. Apply 25kg Zinc Sulphate/ha" className="bg-black/60 border-white/15 text-white" />
            </div>
            <Button type="submit" disabled={isSavingReport} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
              {isSavingReport ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <CheckCircle2 className="h-4 w-4 mr-1.5" />}
              <span>Save Report &amp; Notify Farmer</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
