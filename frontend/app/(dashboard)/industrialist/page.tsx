"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/auth-context";
import { isKycVerified } from "@/lib/roles";
import { STATE_NAMES, getMandisForState } from "@/lib/mandi-regions";
import { KycGateBanner } from "@/components/kyc/kyc-gate-banner";
import api from "@/lib/api";
import { Truck, Snowflake, Factory, Gavel, Plus, ArrowRight, MapPin } from "lucide-react";

export default function IndustrialistDashboard() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [myDemands, setMyDemands] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);

  const [cropName, setCropName] = useState("");
  const [qty, setQty] = useState("200");
  const [price, setPrice] = useState("2600");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(businessProfile?.district || "Sambalpur");
  const [isPosting, setIsPosting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [demRes, vehRes, stRes] = await Promise.allSettled([
        api.get("/marketplace/demands", { params: { mine_only: true } }),
        api.get("/transport/vehicles", { params: { available_only: true } }),
        api.get("/cold-storage/facilities"),
      ]);
      if (demRes.status === "fulfilled") setMyDemands(demRes.value.data || []);
      if (vehRes.status === "fulfilled") setVehicles(vehRes.value.data || []);
      if (stRes.status === "fulfilled") setStorages(stRes.value.data || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePostProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above before posting mill raw-material demands.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsPosting(true);
      await api.post("/marketplace/demands", {
        crop_name: cropName.trim(),
        category: "Grains & Cereals",
        state: stateName,
        district,
        mandi_location: businessProfile?.address || `${district} Industrial Mill Gate`,
        quantity_quintals: parseFloat(qty) || 200,
        target_price_per_quintal: parseFloat(price) || 2500,
        quality_grade: "Industrial Mill Grade",
      });
      toast({ title: "Raw Material Requirement Published!" });
      setCropName("");
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not post demand.",
        variant: "destructive",
      });
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-white/10 pb-5">
        <Badge className="bg-orange-500/15 text-orange-300 border-orange-500/35 text-xs font-bold mb-2">
          <Factory className="h-3.5 w-3.5 mr-1" /> Small Scale Industrialist &amp; Processing Portal
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          Agro-Processing &amp; Raw Material Supply Hub
        </h1>
        <p className="text-xs sm:text-sm text-zinc-300 mt-1">
          Post mill-gate crop procurement demands, book commercial haulage, and reserve cold chain chambers.
        </p>
      </div>

      <KycGateBanner actionLabel="publish industrial raw material demands" />

      <Tabs defaultValue="sourcing" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 lg:w-2/3 bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="sourcing" className="flex items-center gap-2 text-xs font-bold">
            <Gavel className="h-4 w-4" /> Raw Material Sourcing
          </TabsTrigger>
          <TabsTrigger value="logistics" className="flex items-center gap-2 text-xs font-bold">
            <Truck className="h-4 w-4" /> Freight Fleet ({vehicles.length})
          </TabsTrigger>
          <TabsTrigger value="storage" className="flex items-center gap-2 text-xs font-bold">
            <Snowflake className="h-4 w-4" /> Cold Storage ({storages.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sourcing" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-1 border-white/15 bg-black/55">
            <CardHeader>
              <CardTitle className="text-base text-white">Post Mill-Gate Requirement</CardTitle>
              <CardDescription>Source directly from verified farmers.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePostProcurement} className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Raw Commodity Needed *</Label>
                  <Input placeholder="e.g. Swarna Paddy / Yellow Maize" value={cropName} onChange={(e) => setCropName(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">State</Label>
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
                    <Label className="text-xs">District</Label>
                    <Input value={district} onChange={(e) => setDistrict(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Qty (Quintals)</Label>
                    <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Rate (₹/Qtl)</Label>
                    <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                </div>
                <Button type="submit" disabled={isPosting} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                  <Plus className="h-4 w-4 mr-1.5" /> Publish Requirement
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 border-white/15 bg-black/55">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base text-white">Your Active Mill Demands</CardTitle>
                <CardDescription>Open F&amp;O Exchange for full location matrix &amp; farmer bids.</CardDescription>
              </div>
              <Button asChild size="sm" variant="outline" className="border-emerald-500/40 text-emerald-300 text-xs">
                <Link href="/fno-buyer">Open Bidding Hub <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {myDemands.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">No procurement demands posted yet.</p>
              ) : (
                myDemands.map((d) => (
                  <div key={d.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-white">{d.crop_name}</h4>
                      <p className="text-xs text-zinc-300">
                        <MapPin className="inline h-3.5 w-3.5 text-emerald-400 mr-1" />
                        {d.district}, {d.state} • {d.quantity_quintals} Qtl @ ₹{d.target_price_per_quintal}/Qtl
                      </p>
                    </div>
                    <Badge>{d.bid_count} Farmer Bids</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logistics">
          <Card className="border-white/15 bg-black/55">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base text-white">Available Commercial Agri Fleet</CardTitle>
                <CardDescription>Book trucks directly from verified KrishiConnect transporters.</CardDescription>
              </div>
              <Button asChild size="sm" className="bg-emerald-600 text-white text-xs">
                <Link href="/transportation">Calculate &amp; Book Freight <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {vehicles.map((v) => (
                <div key={v.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03]">
                  <h4 className="font-bold text-white">{v.vehicle_name}</h4>
                  <p className="text-xs text-zinc-300">{v.operator_name} • {v.capacity_mt} MT • ₹{v.rate_per_km}/km</p>
                  <p className="text-[11px] text-zinc-400 mt-1">{v.base_location}, {v.district}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="storage">
          <Card className="border-white/15 bg-black/55">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base text-white">Verified Cold Storage Vaults</CardTitle>
                <CardDescription>Reserve industrial climate chambers for inventory preservation.</CardDescription>
              </div>
              <Button asChild size="sm" className="bg-cyan-600 text-white text-xs">
                <Link href="/cold-storage">Reserve Cold Storage <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {storages.map((s) => (
                <div key={s.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03]">
                  <h4 className="font-bold text-white">{s.name}</h4>
                  <p className="text-xs text-zinc-300">{s.district}, {s.state} • {s.available_capacity_quintals} Qtl Free</p>
                  <p className="text-[11px] text-cyan-300 mt-1">{s.current_temp_celsius}°C • ₹{s.daily_rate_per_quintal}/qtl/day</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
