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
import {
  MapPin,
  Users,
  ShieldCheck,
  ShieldAlert,
  Plus,
  Gavel,
  TrendingUp,
  Search,
  CheckCircle2,
  XCircle,
  Loader2,
  Phone,
  Sprout,
  BarChart3,
} from "lucide-react";

export default function FnOBuyerPortal() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [activeTab, setActiveTab] = useState("location-demand");
  const [stateFilter, setStateFilter] = useState("all");
  const [cropSearch, setCropSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const [locationIntel, setLocationIntel] = useState<any>({
    locations: [],
    total_demand_quintals: 0,
    total_supply_quintals: 0,
    active_demands_count: 0,
    active_lots_count: 0,
  });
  const [farmers, setFarmers] = useState<any[]>([]);
  const [lots, setLots] = useState<any[]>([]);
  const [demands, setDemands] = useState<any[]>([]);
  const [myBids, setMyBids] = useState<any[]>([]);

  // Post New Demand Form State
  const [newCrop, setNewCrop] = useState("");
  const [newCategory, setNewCategory] = useState("Grains & Cereals");
  const [newState, setNewState] = useState(businessProfile?.state || "Odisha");
  const [newDistrict, setNewDistrict] = useState(businessProfile?.district || "Khordha");
  const [newMandi, setNewMandi] = useState("Unit-1 APMC Mandi Hub");
  const [newQty, setNewQty] = useState("250");
  const [newPrice, setNewPrice] = useState("2800");
  const [newGrade, setNewGrade] = useState("FAQ / Grade-A");
  const [newNotes, setNewNotes] = useState("");
  const [isPostingDemand, setIsPostingDemand] = useState(false);

  // Bid Modal State (for bidding on a Farmer Harvest Lot)
  const [bidTargetLot, setBidTargetLot] = useState<any | null>(null);
  const [bidPrice, setBidPrice] = useState("");
  const [bidQty, setBidQty] = useState("");
  const [bidMessage, setBidMessage] = useState("");
  const [isPlacingBid, setIsPlacingBid] = useState(false);

  // View Incoming Farmer Bids on a Demand
  const [inspectDemand, setInspectDemand] = useState<any | null>(null);
  const [demandBids, setDemandBids] = useState<any[]>([]);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const params: any = {};
      if (stateFilter !== "all") params.state = stateFilter;
      if (cropSearch.trim()) params.crop = cropSearch.trim();

      const [locRes, farmersRes, lotsRes, demandsRes, bidsRes] = await Promise.all([
        api.get("/marketplace/location-demands", { params }),
        api.get("/marketplace/farmers", {
          params: {
            state: stateFilter !== "all" ? stateFilter : undefined,
            search: cropSearch.trim() || undefined,
          },
        }),
        api.get("/marketplace/lots", { params }),
        api.get("/marketplace/demands", { params }),
        api.get("/marketplace/bids", { params: { mine_only: true } }),
      ]);

      setLocationIntel(locRes.data || {});
      setFarmers(Array.isArray(farmersRes.data) ? farmersRes.data : []);
      setLots(Array.isArray(lotsRes.data) ? lotsRes.data : []);
      setDemands(Array.isArray(demandsRes.data) ? demandsRes.data : []);
      setMyBids(Array.isArray(bidsRes.data) ? bidsRes.data : []);
    } catch (err) {
      console.error("Failed loading F&O buyer data:", err);
    } finally {
      setIsLoading(false);
    }
  }, [stateFilter, cropSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStateChangeForm = (st: string) => {
    setNewState(st);
    const list = getMandisForState(st);
    if (list[0]) {
      setNewDistrict(list[0].district);
      setNewMandi(list[0].name);
    }
  };

  const handlePostDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above before publishing a live procurement demand.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsPostingDemand(true);
      await api.post("/marketplace/demands", {
        crop_name: newCrop.trim(),
        category: newCategory,
        state: newState,
        district: newDistrict,
        mandi_location: newMandi.trim(),
        quantity_quintals: parseFloat(newQty) || 100,
        target_price_per_quintal: parseFloat(newPrice) || 2500,
        quality_grade: newGrade.trim(),
        notes: newNotes.trim() || undefined,
      });
      toast({
        title: "Procurement Demand Published!",
        description: `Farmers in ${newDistrict}, ${newState} can now view and bid on your ${newCrop} demand.`,
      });
      setNewCrop("");
      setNewNotes("");
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Could not publish demand",
        description: typeof detail === "string" ? detail : detail?.detail || "Verification or field error.",
        variant: "destructive",
      });
    } finally {
      setIsPostingDemand(false);
    }
  };

  const openLotBidModal = (lot: any) => {
    setBidTargetLot(lot);
    setBidPrice(String(lot.highest_bid ? lot.highest_bid + 50 : lot.min_bid_price_per_quintal));
    setBidQty(String(lot.quantity_quintals));
    setBidMessage("");
  };

  const handlePlaceBidOnLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bidTargetLot) return;
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Please verify Aadhaar or PAN before participating in live auctions.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsPlacingBid(true);
      await api.post("/marketplace/bids", {
        target_type: "harvest_lot",
        lot_id: bidTargetLot.id,
        bid_price_per_quintal: parseFloat(bidPrice),
        quantity_quintals: parseFloat(bidQty),
        message: bidMessage.trim() || undefined,
      });
      toast({
        title: "Bid Submitted!",
        description: `Placed ₹${bidPrice}/Qtl bid for ${bidTargetLot.crop_name} (${bidTargetLot.farmer_name}).`,
      });
      setBidTargetLot(null);
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Bid Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not submit bid.",
        variant: "destructive",
      });
    } finally {
      setIsPlacingBid(false);
    }
  };

  const openDemandBids = async (demand: any) => {
    setInspectDemand(demand);
    try {
      const res = await api.get("/marketplace/bids", { params: { demand_id: demand.id } });
      setDemandBids(Array.isArray(res.data) ? res.data : []);
    } catch {
      setDemandBids([]);
    }
  };

  const handleUpdateBidStatus = async (bidId: string, statusVal: "accepted" | "rejected") => {
    try {
      await api.patch(`/marketplace/bids/${bidId}/status`, { status: statusVal });
      toast({
        title: statusVal === "accepted" ? "Bid Accepted!" : "Bid Rejected",
        description: `Farmer bid marked as ${statusVal}.`,
      });
      if (inspectDemand) await openDemandBids(inspectDemand);
      await loadData();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Action failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not update bid.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge className="bg-sky-500/15 text-sky-300 border-sky-500/35 text-xs font-bold">
              <Gavel className="h-3.5 w-3.5 mr-1" /> Dedicated F&amp;O Buyer Exchange
            </Badge>
            <Badge
              variant="outline"
              className={verified ? "border-emerald-500/40 text-emerald-400" : "border-amber-500/40 text-amber-300"}
            >
              {verified ? "KYC Verified Buyer" : "Unverified Buyer"}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            F&amp;O Commodity Demand &amp; Live Farmer Bidding
          </h1>
          <p className="text-xs sm:text-sm text-zinc-300 mt-1">
            Inspect crop demand by location, discover verified farmers &amp; harvest lots, and participate in live auctions.
          </p>
        </div>
      </div>

      {/* KYC Gate Banner */}
      <KycGateBanner actionLabel="publish crop demands, bid on farmer lots, or accept supply offers" />

      {/* Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50 backdrop-blur-xl">
          <span className="text-xs text-muted-foreground">Total Active Demand</span>
          <p className="text-2xl font-black text-sky-400 font-mono mt-1">
            {(locationIntel.total_demand_quintals || 0).toLocaleString("en-IN")} Qtl
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50 backdrop-blur-xl">
          <span className="text-xs text-muted-foreground">Farmer Harvest Supply</span>
          <p className="text-2xl font-black text-emerald-400 font-mono mt-1">
            {(locationIntel.total_supply_quintals || 0).toLocaleString("en-IN")} Qtl
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50 backdrop-blur-xl">
          <span className="text-xs text-muted-foreground">Registered Farmers</span>
          <p className="text-2xl font-black text-white font-mono mt-1">{farmers.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-white/15 bg-black/50 backdrop-blur-xl">
          <span className="text-xs text-muted-foreground">My Active Bids</span>
          <p className="text-2xl font-black text-amber-400 font-mono mt-1">{myBids.length}</p>
        </div>
      </div>

      {/* Global Location & Crop Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={cropSearch}
            onChange={(e) => setCropSearch(e.target.value)}
            placeholder="Search crop, farmer name, mandi, or location..."
            className="pl-9 bg-black/50 border-white/15 text-white"
          />
        </div>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="h-10 px-3 rounded-md border border-white/15 bg-black/70 text-sm text-white"
        >
          <option value="all">All India States</option>
          {STATE_NAMES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid grid-cols-2 lg:grid-cols-4 bg-black/60 border border-white/15 p-1 h-auto gap-1">
          <TabsTrigger value="location-demand" className="text-xs font-bold py-2.5 flex items-center gap-1.5">
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Location Demand</span>
          </TabsTrigger>
          <TabsTrigger value="farmers-bidding" className="text-xs font-bold py-2.5 flex items-center gap-1.5">
            <Gavel className="h-3.5 w-3.5" />
            <span>Farmers &amp; Live Bidding</span>
          </TabsTrigger>
          <TabsTrigger value="demands" className="text-xs font-bold py-2.5 flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            <span>Post &amp; Manage RFQs</span>
          </TabsTrigger>
          <TabsTrigger value="my-bids" className="text-xs font-bold py-2.5 flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>My Bids ({myBids.length})</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: LOCATION-WISE DEMAND MATRIX */}
        <TabsContent value="location-demand" className="space-y-4">
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <MapPin className="h-5 w-5 text-sky-400" />
                <span>Location-Wise Commodity Demand &amp; Supply Matrix</span>
              </CardTitle>
              <CardDescription>
                See exactly which State, District &amp; Mandi Hub has demand for which crop and where farmer supply exists.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                <div className="py-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading pan-India demand telemetry...
                </div>
              ) : (locationIntel.locations || []).length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  No matching location demands found. Adjust your state or crop filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(locationIntel.locations || []).map((loc: any, idx: number) => (
                    <div
                      key={`${loc.state}-${loc.district}-${loc.crop_name}-${idx}`}
                      className="p-4 rounded-2xl border border-white/15 bg-white/[0.03] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-sky-400 uppercase tracking-wider">
                              {loc.state} • {loc.district}
                            </span>
                            <Badge
                              className={
                                loc.demand_intensity === "High Deficit"
                                  ? "bg-rose-500/20 text-rose-300 border-rose-500/35 text-[10px]"
                                  : loc.demand_intensity === "Active Demand"
                                  ? "bg-amber-500/20 text-amber-300 border-amber-500/35 text-[10px]"
                                  : "bg-emerald-500/20 text-emerald-300 border-emerald-500/35 text-[10px]"
                              }
                            >
                              {loc.demand_intensity}
                            </Badge>
                          </div>
                          <h3 className="text-base font-extrabold text-white mt-1">{loc.crop_name}</h3>
                          <p className="text-xs text-zinc-400">{loc.mandi_location}</p>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-zinc-400 block">Benchmark Price</span>
                          <span className="text-base font-black text-emerald-400 font-mono">
                            ₹{Number(loc.avg_target_price || 0).toLocaleString("en-IN")}/Qtl
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-black/45 border border-white/10 text-xs text-center">
                        <div>
                          <span className="text-[10px] text-zinc-400 block">Demand Need</span>
                          <span className="font-bold text-sky-300">{loc.demand_quintals} Qtl</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block">Farmer Supply</span>
                          <span className="font-bold text-emerald-300">{loc.supply_quintals} Qtl</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block">Net Gap</span>
                          <span className={`font-bold ${loc.supply_gap_quintals > 0 ? "text-amber-300" : "text-emerald-400"}`}>
                            {loc.supply_gap_quintals > 0 ? `+${loc.supply_gap_quintals}` : loc.supply_gap_quintals} Qtl
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-zinc-400">
                          {loc.demand_count} buyer RFQs • {loc.supply_lots} farmer lots
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveTab("farmers-bidding")}
                          className="text-xs h-8 border-sky-500/40 text-sky-300 hover:bg-sky-500/15"
                        >
                          View Farmers &amp; Bid
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: FARMERS DIRECTORY & LIVE LOT BIDDING */}
        <TabsContent value="farmers-bidding" className="space-y-6">
          {/* Farmer Harvest Lots Available for Live Bidding */}
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <Gavel className="h-5 w-5 text-emerald-400" />
                <span>Live Farmer Harvest Lots — Participate in Bidding</span>
              </CardTitle>
              <CardDescription>
                Place bids directly on farmer harvest lots across India.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {lots.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No harvest lots match your filter.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {lots.map((lot) => (
                    <div
                      key={lot.id}
                      data-testid={`harvest-lot-card-${lot.id}`}
                      className="p-4 rounded-2xl border border-white/15 bg-white/[0.03] space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-base font-extrabold text-white">{lot.crop_name}</h3>
                              <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30 text-[10px]">
                                {lot.status.toUpperCase()}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-zinc-300 mt-1">
                              <span className="font-semibold text-white">{lot.farmer_name}</span>
                              {lot.farmer_kyc_verified ? (
                                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-bold">
                                  <ShieldCheck className="h-3 w-3" /> Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 font-bold">
                                  <ShieldAlert className="h-3 w-3" /> Unverified
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-zinc-400 block">Min Ask</span>
                            <span className="text-base font-black text-emerald-400 font-mono">
                              ₹{Number(lot.min_bid_price_per_quintal).toLocaleString("en-IN")}/Qtl
                            </span>
                          </div>
                        </div>

                        <div className="text-xs text-zinc-300 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                            <span>{lot.location}, {lot.district}, {lot.state}</span>
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <span>Qty: <strong className="text-white">{lot.quantity_quintals} Qtl</strong></span>
                            <span>Grade: <strong className="text-white">{lot.quality_grade}</strong></span>
                          </div>
                          {lot.highest_bid && (
                            <div className="text-[11px] text-amber-300 font-semibold">
                              Highest Live Bid: ₹{Number(lot.highest_bid).toLocaleString("en-IN")}/Qtl ({lot.bid_count} bids)
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                        <span className="text-[11px] text-zinc-400">
                          {lot.farmer_phone ? `Ph: ${lot.farmer_phone}` : "Contact via KrishiConnect"}
                        </span>
                        <Button
                          size="sm"
                          data-testid={`bid-on-lot-${lot.id}`}
                          onClick={() => openLotBidModal(lot)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-9 px-4"
                        >
                          <Gavel className="h-3.5 w-3.5 mr-1.5" />
                          <span>Participate in Bid</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Registered Farmers Directory */}
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <Users className="h-5 w-5 text-sky-400" />
                <span>Registered Farmers Directory ({farmers.length})</span>
              </CardTitle>
              <CardDescription>
                View farmer profiles, verification status (Aadhaar/PAN), locations, and available produce.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {farmers.map((f) => (
                  <div key={f.id} className="p-4 rounded-2xl border border-white/15 bg-white/[0.03] space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-sm text-white">{f.full_name}</h4>
                        <p className="text-xs text-zinc-400">{f.farm_name}</p>
                      </div>
                      <Badge
                        className={
                          f.is_verified
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35 text-[10px]"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/35 text-[10px]"
                        }
                      >
                        {f.is_verified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                    <div className="text-xs text-zinc-300 flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{f.location}</span>
                    </div>
                    {f.phone && (
                      <div className="text-xs text-zinc-300 flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        <span>{f.phone}</span>
                      </div>
                    )}
                    <div className="pt-1 flex flex-wrap gap-1">
                      {f.crops?.length > 0 ? (
                        f.crops.map((c: string) => (
                          <span key={c} className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 text-[10px] font-semibold">
                            <Sprout className="inline h-2.5 w-2.5 mr-1" />{c}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-zinc-500">No active harvest lots yet</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: POST NEW DEMAND & VIEW FARMER BIDS */}
        <TabsContent value="demands">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Post Crop Demand (RFQ)</CardTitle>
                <CardDescription>
                  Broadcast your location &amp; crop demand so farmers can submit bids to supply you.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePostDemand} className="space-y-3.5">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Crop Name / Variety *</Label>
                    <Input
                      placeholder="e.g. Sharbati Wheat"
                      value={newCrop}
                      onChange={(e) => setNewCrop(e.target.value)}
                      required
                      className="bg-black/50 border-white/15 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">State *</Label>
                      <select
                        value={newState}
                        onChange={(e) => handleStateChangeForm(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-md border border-white/15 bg-black/70 text-xs text-white"
                      >
                        {STATE_NAMES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">District *</Label>
                      <Input
                        value={newDistrict}
                        onChange={(e) => setNewDistrict(e.target.value)}
                        required
                        className="bg-black/50 border-white/15 text-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Mandi / Delivery Point *</Label>
                    <Input
                      placeholder="e.g. Karnal Grain APMC"
                      value={newMandi}
                      onChange={(e) => setNewMandi(e.target.value)}
                      required
                      className="bg-black/50 border-white/15 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Quantity (Quintals) *</Label>
                      <Input
                        type="number"
                        min={1}
                        value={newQty}
                        onChange={(e) => setNewQty(e.target.value)}
                        required
                        className="bg-black/50 border-white/15 text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-zinc-300">Target Price (₹/Qtl) *</Label>
                      <Input
                        type="number"
                        min={100}
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        required
                        className="bg-black/50 border-white/15 text-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Category</Label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-md border border-white/15 bg-black/70 text-xs text-white"
                    >
                      <option value="Grains & Cereals">Grains &amp; Cereals</option>
                      <option value="Vegetables">Vegetables</option>
                      <option value="Fruits">Fruits</option>
                      <option value="Spices">Spices</option>
                      <option value="Oilseeds">Oilseeds</option>
                      <option value="Pulses">Pulses</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-300">Quality &amp; Settlement Notes</Label>
                    <Input
                      placeholder="e.g. Moisture < 14%, RTGS on delivery"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      className="bg-black/50 border-white/15 text-white"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isPostingDemand}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    {isPostingDemand ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                    <span>Publish Live Demand</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-white/15 bg-black/55 backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg text-white">Active Pan-India Buyer Demands</CardTitle>
                <CardDescription>Click &quot;View Farmer Bids&quot; to inspect and accept incoming farmer offers.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {demands.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-white text-base">{d.crop_name}</h3>
                        <Badge className="bg-sky-500/15 text-sky-300 border-sky-500/30 text-[10px]">
                          {d.status.toUpperCase()}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] border-white/15">
                          {d.bid_count} Farmer Bids
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400" /> {d.mandi_location} ({d.district}, {d.state})
                        </span>
                        <span>Qty: <strong className="text-white">{d.quantity_quintals} Qtl</strong></span>
                        <span>By: <strong className="text-white">{d.buyer_company}</strong></span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                      <div className="text-right">
                        <div className="text-[10px] text-zinc-400">Target Price</div>
                        <div className="text-sm font-bold text-emerald-400 font-mono">
                          ₹{Number(d.target_price_per_quintal).toLocaleString("en-IN")} / Qtl
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openDemandBids(d)}
                        className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 text-xs"
                      >
                        View Farmer Bids
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 4: MY BIDS */}
        <TabsContent value="my-bids">
          <Card className="border-white/15 bg-black/55 backdrop-blur-xl">
            <CardHeader>
              <CardTitle className="text-lg text-white">My Auction Bids on Farmer Lots</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {myBids.length === 0 ? (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  You haven&apos;t placed any bids yet. Go to &quot;Farmers &amp; Live Bidding&quot; to bid on harvest lots!
                </p>
              ) : (
                myBids.map((b) => (
                  <div key={b.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-bold text-sm text-white">{b.crop_name || "Produce Lot"}</h4>
                      <p className="text-xs text-zinc-400">
                        {b.location_label} • Qty: {b.quantity_quintals} Qtl • Bid: <strong className="text-emerald-400">₹{b.bid_price_per_quintal}/Qtl</strong>
                      </p>
                      {b.message && <p className="text-[11px] text-zinc-300 mt-1">&ldquo;{b.message}&rdquo;</p>}
                    </div>
                    <Badge
                      className={
                        b.status === "accepted"
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/35"
                          : b.status === "rejected"
                          ? "bg-rose-500/20 text-rose-300 border-rose-500/35"
                          : "bg-amber-500/20 text-amber-300 border-amber-500/35"
                      }
                    >
                      {b.status.toUpperCase()}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Place Bid on Farmer Harvest Lot Modal */}
      <Dialog open={!!bidTargetLot} onOpenChange={(o) => !o && setBidTargetLot(null)}>
        <DialogContent className="max-w-md bg-[#0b0c0e]/95 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Place Live Auction Bid</DialogTitle>
            <DialogDescription className="text-xs text-zinc-300">
              {bidTargetLot?.crop_name} • Farmer: {bidTargetLot?.farmer_name} ({bidTargetLot?.district}, {bidTargetLot?.state})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePlaceBidOnLot} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-zinc-300">Your Bid Price (₹ / Quintal) *</Label>
                <Input
                  type="number"
                  min={100}
                  value={bidPrice}
                  onChange={(e) => setBidPrice(e.target.value)}
                  required
                  className="bg-black/60 border-white/15 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-zinc-300">Quantity (Quintals) *</Label>
                <Input
                  type="number"
                  min={1}
                  max={bidTargetLot?.quantity_quintals || 10000}
                  value={bidQty}
                  onChange={(e) => setBidQty(e.target.value)}
                  required
                  className="bg-black/60 border-white/15 text-white font-mono"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-zinc-300">Pickup / Settlement Terms (Optional)</Label>
              <Input
                value={bidMessage}
                onChange={(e) => setBidMessage(e.target.value)}
                placeholder="e.g. Immediate pickup with same-day RTGS"
                className="bg-black/60 border-white/15 text-white"
              />
            </div>
            <Button
              type="submit"
              disabled={isPlacingBid}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              {isPlacingBid ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Gavel className="h-4 w-4 mr-2" />}
              <span>Submit Official Bid</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Inspect Incoming Farmer Bids on a Demand */}
      <Dialog open={!!inspectDemand} onOpenChange={(o) => !o && setInspectDemand(null)}>
        <DialogContent className="max-w-lg bg-[#0b0c0e]/95 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Farmer Supply Bids — {inspectDemand?.crop_name}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-300">
              {inspectDemand?.mandi_location} ({inspectDemand?.quantity_quintals} Qtl @ Target ₹{inspectDemand?.target_price_per_quintal}/Qtl)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-[360px] overflow-y-auto">
            {demandBids.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-6">No farmer supply bids received on this RFQ yet.</p>
            ) : (
              demandBids.map((b) => (
                <div key={b.id} className="p-3.5 rounded-xl border border-white/15 bg-white/[0.03] space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-sm text-white block">{b.bidder_name}</span>
                      <span className="text-[11px] text-zinc-400">{b.bidder_location}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-emerald-400 font-mono">
                        ₹{b.bid_price_per_quintal}/Qtl
                      </span>
                      <span className="text-[11px] text-zinc-300 block">{b.quantity_quintals} Qtl offered</span>
                    </div>
                  </div>
                  {b.message && <p className="text-xs text-zinc-300">&ldquo;{b.message}&rdquo;</p>}
                  <div className="flex items-center justify-between pt-1">
                    <Badge variant="outline" className="text-[10px]">{b.status.toUpperCase()}</Badge>
                    {b.status === "pending" && inspectDemand?.buyer_user_id === user?.id && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleUpdateBidStatus(b.id, "accepted")}
                          className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                        >
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleUpdateBidStatus(b.id, "rejected")}
                          className="h-7 px-2.5 text-xs border-rose-500/40 text-rose-300"
                        >
                          <XCircle className="h-3 w-3 mr-1" /> Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
