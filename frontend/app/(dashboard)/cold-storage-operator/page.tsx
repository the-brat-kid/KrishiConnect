"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/auth-context";
import { isKycVerified } from "@/lib/roles";
import { STATE_NAMES, getMandisForState } from "@/lib/mandi-regions";
import { KycGateBanner } from "@/components/kyc/kyc-gate-banner";
import api from "@/lib/api";
import { Snowflake, Plus, MapPin, Phone, Loader2, CheckCircle2, Thermometer } from "lucide-react";

export default function ColdStorageOperatorPortal() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [facilities, setFacilities] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [name, setName] = useState("");
  const [location, setLocation] = useState(businessProfile?.address || "");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(businessProfile?.district || "Khordha");
  const [totalCapacity, setTotalCapacity] = useState("5000");
  const [dailyRate, setDailyRate] = useState("2.5");
  const [currentTemp, setCurrentTemp] = useState("3.2");
  const [crops, setCrops] = useState("Potato, Onion, Tomato, Apple");
  const [contactPhone, setContactPhone] = useState(user?.phone || "");
  const [isAdding, setIsAdding] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [facRes, bkRes] = await Promise.all([
        api.get("/cold-storage/operator/facilities"),
        api.get("/cold-storage/operator/bookings"),
      ]);
      setFacilities(Array.isArray(facRes.data) ? facRes.data : []);
      setBookings(Array.isArray(bkRes.data) ? bkRes.data : []);
    } catch (err) {
      console.error("Failed loading cold storage operator portal:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above before registering a cold storage facility.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsAdding(true);
      const capNum = parseFloat(totalCapacity) || 5000;
      await api.post("/cold-storage/facilities", {
        name: name.trim(),
        location: location.trim(),
        district,
        state: stateName,
        total_capacity_quintals: capNum,
        available_capacity_quintals: capNum,
        current_temp_celsius: parseFloat(currentTemp) || 3.2,
        daily_rate_per_quintal: parseFloat(dailyRate) || 2.5,
        suitable_crops: crops.split(",").map((c) => c.trim()).filter(Boolean),
        contact_phone: contactPhone.trim() || user?.phone || "+91 90000 00000",
        contact_person: user?.full_name || "Operator",
      });
      toast({
        title: "Cold Storage Vault Published!",
        description: `${name} is now live for farmers and buyers to reserve chambers.`,
      });
      setName("");
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Registration Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not create cold storage unit.",
        variant: "destructive",
      });
    } finally {
      setIsAdding(false);
    }
  };

  const handleBookingStatus = async (bookingId: string, statusVal: string) => {
    try {
      await api.patch(`/cold-storage/bookings/${bookingId}/status`, { status: statusVal });
      toast({ title: `Storage Booking marked as ${statusVal}` });
      await loadData();
    } catch (err: any) {
      toast({ title: "Status update failed", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-white/10 pb-5">
        <Badge className="bg-cyan-500/15 text-cyan-300 border-cyan-500/35 text-xs font-bold mb-2">
          <Snowflake className="h-3.5 w-3.5 mr-1" /> Dedicated Cold Storage Operator Portal
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          Cold Chain Inventory &amp; Chamber Reservations
        </h1>
        <p className="text-xs sm:text-sm text-zinc-300 mt-1">
          Register climate-controlled vaults, monitor capacity &amp; manage farmer/buyer storage bookings.
        </p>
      </div>

      <KycGateBanner actionLabel="register cold storage warehouses or manage bookings" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Registered Vaults</span>
          <p className="text-2xl font-black text-white font-mono mt-1">{facilities.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Available Space</span>
          <p className="text-2xl font-black text-cyan-400 font-mono mt-1">
            {facilities.reduce((s, f) => s + Number(f.available_capacity_quintals || 0), 0).toLocaleString("en-IN")} Qtl
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Incoming Bookings</span>
          <p className="text-2xl font-black text-emerald-400 font-mono mt-1">{bookings.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Active Revenue</span>
          <p className="text-2xl font-black text-amber-400 font-mono mt-1">
            ₹{bookings.reduce((s, b) => s + Number(b.estimated_total_cost || 0), 0).toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <Tabs defaultValue="vaults" className="space-y-6">
        <TabsList className="bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="vaults" className="text-xs font-bold">My Cold Storage Units ({facilities.length})</TabsTrigger>
          <TabsTrigger value="bookings" className="text-xs font-bold">Chamber Bookings ({bookings.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="vaults">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Register Cold Storage Unit</CardTitle>
                <CardDescription>Immediately discoverable by farmers &amp; F&amp;O buyers.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAdd} className="space-y-3.5">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Facility Name *</Label>
                    <Input placeholder="e.g. Apex Cold Storage Hub" value={name} onChange={(e) => setName(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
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
                    <Label className="text-xs text-zinc-300">Warehouse Address *</Label>
                    <Input placeholder="e.g. Jagatpur Industrial Zone" value={location} onChange={(e) => setLocation(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">Capacity (Qtl)</Label>
                      <Input type="number" value={totalCapacity} onChange={(e) => setTotalCapacity(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">₹/Qtl/Day</Label>
                      <Input type="number" step="0.1" value={dailyRate} onChange={(e) => setDailyRate(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">Temp (°C)</Label>
                      <Input type="number" step="0.1" value={currentTemp} onChange={(e) => setCurrentTemp(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Suitable Crops (comma separated)</Label>
                    <Input value={crops} onChange={(e) => setCrops(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Contact Phone</Label>
                    <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <Button type="submit" disabled={isAdding} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                    {isAdding ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
                    <span>Publish Cold Storage</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Your Cold Storage Units</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {isLoading ? (
                  <p className="text-xs text-muted-foreground py-8 text-center">Loading facilities...</p>
                ) : facilities.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-8 text-center">No cold storage units registered yet.</p>
                ) : (
                  facilities.map((s) => (
                    <div key={s.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-white">{s.name}</h3>
                          <Badge className="bg-cyan-500/15 text-cyan-300 text-[10px]">
                            <Thermometer className="h-3 w-3 mr-1" /> {s.current_temp_celsius}°C
                          </Badge>
                        </div>
                        <div className="text-xs text-zinc-300 flex flex-wrap gap-3">
                          <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-emerald-400" /> {s.location}, {s.district}</span>
                          <span>Available: {s.available_capacity_quintals} / {s.total_capacity_quintals} Qtl</span>
                          <span>₹{s.daily_rate_per_quintal}/qtl/day</span>
                        </div>
                      </div>
                      <Badge className="bg-emerald-500/15 text-emerald-300">{s.is_active ? "Active" : "Paused"}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="bookings">
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white">Incoming Chamber Bookings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {bookings.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">No chamber bookings yet.</p>
              ) : (
                bookings.map((b) => (
                  <div key={b.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-white">{b.facility_name} — {b.crop_name}</h4>
                        <Badge className="text-[10px]">{b.status.toUpperCase()}</Badge>
                      </div>
                      <p className="text-xs text-zinc-300 mt-1">
                        {b.farmer_name} (<Phone className="inline h-3 w-3" /> {b.farmer_phone}) • {b.quantity_quintals} Qtl for {b.total_days} days • ₹{Number(b.estimated_total_cost).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {b.status === "confirmed" && (
                        <Button size="sm" onClick={() => handleBookingStatus(b.id, "active")} className="bg-emerald-600 text-white text-xs h-8">
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Stored
                        </Button>
                      )}
                      {b.status === "active" && (
                        <Button size="sm" onClick={() => handleBookingStatus(b.id, "completed")} className="bg-sky-600 text-white text-xs h-8">
                          Mark Released
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
