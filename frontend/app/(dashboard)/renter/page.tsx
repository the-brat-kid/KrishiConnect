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
  Tractor,
  Plus,
  MapPin,
  Phone,
  CheckCircle2,
  Loader2,
  Calendar,
  Wrench,
} from "lucide-react";

export default function RenterPortal() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [myEquipment, setMyEquipment] = useState<any[]>([]);
  const [incomingBookings, setIncomingBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Register Machinery Form State
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("tractors");
  const [powerHp, setPowerHp] = useState("50 HP");
  const [specs, setSpecs] = useState("");
  const [rateHour, setRateHour] = useState("750");
  const [rateAcre, setRateAcre] = useState("1300");
  const [rateDay, setRateDay] = useState("3200");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(businessProfile?.district || "Khurda");
  const [location, setLocation] = useState(businessProfile?.address || "");
  const [operatorIncluded, setOperatorIncluded] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [eqRes, bkRes] = await Promise.all([
        api.get("/equipment/my-listings"),
        api.get("/equipment/bookings/incoming"),
      ]);
      setMyEquipment(Array.isArray(eqRes.data) ? eqRes.data : []);
      setIncomingBookings(Array.isArray(bkRes.data) ? bkRes.data : []);
    } catch (err) {
      console.error("Failed loading renter dashboard:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegisterEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above before registering rental machinery.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await api.post("/equipment", {
        name: name.trim(),
        brand: (brand || name.split(" ")[0]).trim(),
        category,
        power_hp: powerHp.trim() || undefined,
        specs: specs.trim() || "Heavy-duty farm machinery ready for field deployment.",
        price_per_hour: parseFloat(rateHour) || undefined,
        price_per_acre: parseFloat(rateAcre) || undefined,
        price_per_day: parseFloat(rateDay) || undefined,
        primary_pricing: "hour",
        state: stateName,
        district: district.trim(),
        location: location.trim(),
        operator_included: operatorIncluded,
      });

      toast({
        title: "Equipment Listed!",
        description: `${name} is now live for farmers in ${district}, ${stateName} to book.`,
      });
      setName("");
      setBrand("");
      setSpecs("");
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Listing Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not register equipment.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAvailability = async (item: any) => {
    try {
      await api.patch(`/equipment/${item.id}`, {
        is_available: !item.is_available,
        status: !item.is_available ? "Available" : "Maintenance",
      });
      toast({ title: !item.is_available ? "Marked Available" : "Marked Under Maintenance" });
      await loadData();
    } catch (err: any) {
      toast({ title: "Update failed", variant: "destructive" });
    }
  };

  const handleBookingStatus = async (bookingId: string, newStatus: string) => {
    try {
      await api.patch(`/equipment/bookings/${bookingId}/status`, { status: newStatus });
      toast({ title: `Booking ${newStatus}` });
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Action failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not update booking.",
        variant: "destructive",
      });
    }
  };

  const totalRevenue = incomingBookings
    .filter((b) => b.status !== "cancelled")
    .reduce((acc, b) => acc + Number(b.total_amount || 0), 0);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-white/10 pb-5">
        <div>
          <Badge className="bg-violet-500/15 text-violet-300 border-violet-500/35 text-xs font-bold mb-2">
            <Tractor className="h-3.5 w-3.5 mr-1" /> Farm Equipment Renter Portal
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Machinery Fleet &amp; Farmer Rental Orders
          </h1>
          <p className="text-xs sm:text-sm text-zinc-300 mt-1">
            Register tractors, harvesters, rotavators &amp; drones and manage incoming farmer booking requests.
          </p>
        </div>
      </div>

      <KycGateBanner actionLabel="list farm equipment or accept rental requests" />

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">My Machinery Units</span>
          <p className="text-2xl font-black text-white font-mono mt-1">{myEquipment.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Available Now</span>
          <p className="text-2xl font-black text-emerald-400 font-mono mt-1">
            {myEquipment.filter((e) => e.is_available).length}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Booking Requests</span>
          <p className="text-2xl font-black text-amber-400 font-mono mt-1">{incomingBookings.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50">
          <span className="text-xs text-muted-foreground">Order Pipeline</span>
          <p className="text-2xl font-black text-violet-400 font-mono mt-1">
            ₹{totalRevenue.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <Tabs defaultValue="fleet" className="space-y-6">
        <TabsList className="bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="fleet" className="text-xs font-bold">
            My Machinery Fleet ({myEquipment.length})
          </TabsTrigger>
          <TabsTrigger value="bookings" className="text-xs font-bold">
            Incoming Farmer Bookings ({incomingBookings.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="fleet">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Register New Machinery</CardTitle>
                <CardDescription>Equipment listed here immediately appears for farmers across your district.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRegisterEquipment} className="space-y-3.5">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Machine / Model Name *</Label>
                    <Input
                      placeholder="e.g. Mahindra 575 DI Tractor"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="bg-black/50 border-white/15 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Brand *</Label>
                      <Input
                        placeholder="e.g. Mahindra"
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        required
                        className="bg-black/50 border-white/15 text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Category *</Label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-md border border-white/15 bg-black/70 text-xs text-white"
                      >
                        <option value="tractors">Tractors</option>
                        <option value="harvesters">Harvesters</option>
                        <option value="tillage">Tillage / Rotavator</option>
                        <option value="sowing">Sowing / Seeder</option>
                        <option value="sprayers">Sprayers &amp; Drones</option>
                        <option value="irrigation">Irrigation / Thresher</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">₹ / Hour</Label>
                      <Input type="number" value={rateHour} onChange={(e) => setRateHour(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">₹ / Acre</Label>
                      <Input type="number" value={rateAcre} onChange={(e) => setRateAcre(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-300">₹ / Day</Label>
                      <Input type="number" value={rateDay} onChange={(e) => setRateDay(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                    </div>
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
                        className="w-full h-10 px-2.5 rounded-md border border-white/15 bg-black/70 text-xs text-white"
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
                    <Label className="text-xs text-zinc-300">Hub / Village Location *</Label>
                    <Input
                      placeholder="e.g. Jatni Equipment Yard"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      required
                      className="bg-black/50 border-white/15 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Power / Capacity</Label>
                      <Input value={powerHp} onChange={(e) => setPowerHp(e.target.value)} placeholder="50 HP" className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-zinc-200 pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={operatorIncluded}
                        onChange={(e) => setOperatorIncluded(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      <span>Operator Included</span>
                    </label>
                  </div>
                  <Button type="submit" disabled={isSubmitting} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                    <span>Register Equipment</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Your Listed Equipment</CardTitle>
                <CardDescription>Toggle live availability or inspect booking counts.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {isLoading ? (
                  <p className="text-xs text-muted-foreground py-8 text-center">Loading your fleet...</p>
                ) : myEquipment.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-8 text-center">
                    No equipment registered yet. Use the form on the left to register your first tractor, harvester, or drone.
                  </p>
                ) : (
                  myEquipment.map((item) => (
                    <div
                      key={item.id}
                      data-testid={`renter-equipment-${item.id}`}
                      className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-white">{item.name}</h3>
                          <Badge className={item.is_available ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}>
                            {item.status}
                          </Badge>
                        </div>
                        <div className="text-xs text-zinc-300 flex flex-wrap gap-3">
                          <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-emerald-400" /> {item.location}, {item.district}</span>
                          {item.price_per_hour && <span>₹{item.price_per_hour}/hr</span>}
                          {item.price_per_acre && <span>₹{item.price_per_acre}/acre</span>}
                          <span>Bookings: {item.total_bookings}</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleAvailability(item)}
                        className="text-xs border-white/20 text-zinc-200 hover:text-white"
                      >
                        <Wrench className="h-3.5 w-3.5 mr-1.5" />
                        {item.is_available ? "Set Maintenance" : "Mark Available"}
                      </Button>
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
              <CardTitle className="text-lg text-white">Incoming Farmer Rental Requests</CardTitle>
              <CardDescription>Accept, dispatch, or mark completed equipment rentals.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {incomingBookings.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">No incoming farmer rental bookings yet.</p>
              ) : (
                incomingBookings.map((b) => (
                  <div
                    key={b.id}
                    data-testid={`incoming-booking-${b.id}`}
                    className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-white">{b.equipment_name}</h4>
                        <Badge className="text-[10px]">{b.status.toUpperCase()}</Badge>
                      </div>
                      <div className="text-xs text-zinc-300 flex flex-wrap gap-3">
                        <span>Farmer: <strong className="text-white">{b.farmer_name}</strong></span>
                        <span className="flex items-center gap-1"><Phone className="h-3 w-3 text-emerald-400" /> {b.farmer_phone}</span>
                        <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-emerald-400" /> {b.village}, {b.district}</span>
                        <span className="flex items-center gap-1"><Calendar className="h-3 w-3 text-sky-400" /> {b.booking_date}</span>
                      </div>
                      <p className="text-xs text-emerald-400 font-mono font-bold">
                        {b.duration_units} {b.pricing_unit}(s) • Total ₹{Number(b.total_amount).toLocaleString("en-IN")}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {b.status === "pending" && (
                        <>
                          <Button size="sm" onClick={() => handleBookingStatus(b.id, "accepted")} className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8">
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Accept
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleBookingStatus(b.id, "cancelled")} className="border-rose-500/40 text-rose-300 text-xs h-8">
                            Decline
                          </Button>
                        </>
                      )}
                      {b.status === "accepted" && (
                        <Button size="sm" onClick={() => handleBookingStatus(b.id, "dispatched")} className="bg-sky-600 hover:bg-sky-500 text-white text-xs h-8">
                          Dispatch Machine
                        </Button>
                      )}
                      {b.status === "dispatched" && (
                        <Button size="sm" onClick={() => handleBookingStatus(b.id, "completed")} className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8">
                          Mark Completed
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
