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
import {
  Truck,
  Plus,
  MapPin,
  Phone,
  CheckCircle2,
  Loader2,
  Navigation,
  Snowflake,
} from "lucide-react";

export default function TransporterPortalPage() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [myVehicles, setMyVehicles] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [vehicleName, setVehicleName] = useState("");
  const [vehicleType, setVehicleType] = useState("canter-14");
  const [regNumber, setRegNumber] = useState("");
  const [capacityMt, setCapacityMt] = useState("5");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(businessProfile?.district || "Khordha");
  const [baseLocation, setBaseLocation] = useState(businessProfile?.address || "");
  const [corridors, setCorridors] = useState("Bhubaneswar ↔ Cuttack ↔ Kolkata");
  const [ratePerKm, setRatePerKm] = useState("40");
  const [baseFare, setBaseFare] = useState("3000");
  const [isReefer, setIsReefer] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [vehRes, jobRes] = await Promise.all([
        api.get("/transport/my-vehicles"),
        api.get("/transport/bookings", { params: { scope: "operator_jobs" } }),
      ]);
      setMyVehicles(Array.isArray(vehRes.data) ? vehRes.data : []);
      setJobs(Array.isArray(jobRes.data) ? jobRes.data : []);
    } catch (err) {
      console.error("Failed loading transporter portal:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above before registering commercial trucks.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsRegistering(true);
      await api.post("/transport/vehicles", {
        vehicle_name: vehicleName.trim(),
        vehicle_type: vehicleType,
        registration_number: regNumber.trim().toUpperCase(),
        capacity_mt: parseFloat(capacityMt) || 5,
        state: stateName,
        district,
        base_location: baseLocation.trim(),
        operating_corridors: corridors.trim(),
        rate_per_km: parseFloat(ratePerKm) || 40,
        base_fare: parseFloat(baseFare) || 2500,
        is_reefer: isReefer || vehicleType === "reefer-cold",
      });

      toast({
        title: "Truck Registered in KrishiConnect Fleet!",
        description: `${vehicleName} (${regNumber.toUpperCase()}) is now bookable by farmers and F&O buyers.`,
      });
      setVehicleName("");
      setRegNumber("");
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Registration Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not register vehicle.",
        variant: "destructive",
      });
    } finally {
      setIsRegistering(false);
    }
  };

  const handleToggleVehicle = async (v: any) => {
    try {
      await api.patch(`/transport/vehicles/${v.id}`, { is_available: !v.is_available });
      toast({ title: !v.is_available ? "Truck Marked Available" : "Truck Marked Off-Duty" });
      await loadData();
    } catch {
      toast({ title: "Update failed", variant: "destructive" });
    }
  };

  const handleJobStatus = async (bookingId: string, statusVal: string) => {
    try {
      await api.patch(`/transport/bookings/${bookingId}/status`, { status: statusVal });
      toast({ title: `Freight Job marked as ${statusVal.replace("_", " ")}` });
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Action Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Verify KYC to accept jobs.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-white/10 pb-5">
        <Badge className="bg-amber-500/15 text-amber-300 border-amber-500/35 text-xs font-bold mb-2">
          <Truck className="h-3.5 w-3.5 mr-1" /> Dedicated Transporter &amp; Fleet Portal
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          Agri Fleet Management &amp; Live Load Board
        </h1>
        <p className="text-xs sm:text-sm text-zinc-300 mt-1">
          Register your trucks, manage operating corridors, and accept agricultural freight requests from farmers and buyers.
        </p>
      </div>

      <KycGateBanner actionLabel="register fleet vehicles or accept freight bookings" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Registered Trucks</span>
          <p className="text-2xl font-black text-white font-mono mt-1">{myVehicles.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Available Trucks</span>
          <p className="text-2xl font-black text-emerald-400 font-mono mt-1">
            {myVehicles.filter((v) => v.is_available).length}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Open &amp; Active Loads</span>
          <p className="text-2xl font-black text-amber-400 font-mono mt-1">{jobs.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Completed Deliveries</span>
          <p className="text-2xl font-black text-sky-400 font-mono mt-1">
            {jobs.filter((j) => j.status === "delivered").length}
          </p>
        </div>
      </div>

      <Tabs defaultValue="loads" className="space-y-6">
        <TabsList className="bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="loads" className="text-xs font-bold">
            Open Loads &amp; Trips ({jobs.length})
          </TabsTrigger>
          <TabsTrigger value="fleet" className="text-xs font-bold">
            My Fleet Vehicles ({myVehicles.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="loads" className="space-y-3">
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <Navigation className="h-5 w-5 text-amber-400" />
                <span>Agricultural Freight Requests &amp; Active Trips</span>
              </CardTitle>
              <CardDescription>Accept open farm-to-mandi haulage requests or update trip transit milestones.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                <p className="text-xs text-muted-foreground py-8 text-center">Loading freight requests...</p>
              ) : jobs.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">
                  No open freight requests right now. When farmers or buyers book transport, requests appear here.
                </p>
              ) : (
                jobs.map((job) => (
                  <div key={job.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-white text-sm">
                          {job.origin} → {job.destination}
                        </h4>
                        <Badge className="text-[10px]">{job.status.toUpperCase()}</Badge>
                      </div>
                      <div className="text-xs text-zinc-300 flex flex-wrap gap-3">
                        <span>Cargo: <strong className="text-white">{job.commodity}</strong> ({job.weight_mt} MT)</span>
                        <span>Distance: <strong className="text-white">{job.distance_km} km</strong></span>
                        <span>Pickup: <strong className="text-white">{job.pickup_date}</strong></span>
                      </div>
                      <div className="text-xs text-zinc-400 flex items-center gap-3">
                        <span>Requester: {job.requester_name}</span>
                        <span className="flex items-center gap-1"><Phone className="h-3 w-3 text-emerald-400" /> {job.requester_phone}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-base font-black text-emerald-400 font-mono">
                        ₹{Number(job.estimated_fare).toLocaleString("en-IN")}
                      </span>
                      {job.status === "open" && (
                        <Button size="sm" onClick={() => handleJobStatus(job.id, "accepted")} className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8">
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Accept Load
                        </Button>
                      )}
                      {job.status === "accepted" && (
                        <Button size="sm" onClick={() => handleJobStatus(job.id, "in_transit")} className="bg-sky-600 hover:bg-sky-500 text-white text-xs h-8">
                          Start Transit
                        </Button>
                      )}
                      {job.status === "in_transit" && (
                        <Button size="sm" onClick={() => handleJobStatus(job.id, "delivered")} className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8">
                          Mark Delivered
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fleet">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Register Fleet Vehicle</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRegisterVehicle} className="space-y-3.5">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Vehicle Name / Model *</Label>
                    <Input placeholder="e.g. Eicher Pro 2059 14ft" value={vehicleName} onChange={(e) => setVehicleName(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Vehicle Class *</Label>
                      <select
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value)}
                        className="w-full h-10 px-2 rounded-md border border-white/15 bg-black/70 text-xs text-white"
                      >
                        <option value="tata-ace">Pickup (1-2 MT)</option>
                        <option value="canter-14">14ft Canter (3-5 MT)</option>
                        <option value="truck-19">6-Wheeler (7-10 MT)</option>
                        <option value="taurus-multi">Taurus Multi-Axle (15-25 MT)</option>
                        <option value="reefer-cold">Reefer Cold-Chain</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Reg. Number *</Label>
                      <Input placeholder="OD-02-AB-1234" value={regNumber} onChange={(e) => setRegNumber(e.target.value.toUpperCase())} required className="bg-black/50 border-white/15 text-white font-mono uppercase" />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">Capacity (MT)</Label>
                      <Input type="number" step="0.5" value={capacityMt} onChange={(e) => setCapacityMt(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">₹ / km</Label>
                      <Input type="number" value={ratePerKm} onChange={(e) => setRatePerKm(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">Base Fare ₹</Label>
                      <Input type="number" value={baseFare} onChange={(e) => setBaseFare(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Base State</Label>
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
                      <Label className="text-xs text-zinc-300">District</Label>
                      <Input value={district} onChange={(e) => setDistrict(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Base Stand / Yard *</Label>
                    <Input placeholder="e.g. NH-16 Transport Nagar" value={baseLocation} onChange={(e) => setBaseLocation(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Operating Corridors</Label>
                    <Input value={corridors} onChange={(e) => setCorridors(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                    <input type="checkbox" checked={isReefer} onChange={(e) => setIsReefer(e.target.checked)} className="h-4 w-4 rounded" />
                    <Snowflake className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Temperature Controlled Reefer</span>
                  </label>
                  <Button type="submit" disabled={isRegistering} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                    {isRegistering ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
                    <span>Register Truck</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Your Registered Fleet</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {myVehicles.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-8 text-center">No vehicles registered yet.</p>
                ) : (
                  myVehicles.map((v) => (
                    <div key={v.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-white">{v.vehicle_name}</h4>
                          <Badge variant="outline" className="font-mono text-[10px]">{v.registration_number}</Badge>
                          <Badge className={v.is_available ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}>
                            {v.is_available ? "Available" : "Off-Duty"}
                          </Badge>
                        </div>
                        <p className="text-xs text-zinc-300">
                          <MapPin className="inline h-3.5 w-3.5 text-emerald-400 mr-1" />
                          {v.base_location}, {v.district} ({v.state}) • {v.capacity_mt} MT • ₹{v.rate_per_km}/km
                        </p>
                        <p className="text-[11px] text-zinc-400">Corridors: {v.operating_corridors}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => handleToggleVehicle(v)} className="text-xs border-white/20">
                        {v.is_available ? "Set Off-Duty" : "Mark Available"}
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
