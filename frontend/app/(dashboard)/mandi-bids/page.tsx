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
  Gavel,
  MapPin,
  Plus,
  CheckCircle2,
  XCircle,
  Loader2,
  Sprout,
  TrendingUp,
} from "lucide-react";

export default function FarmerMandiBidsPage() {
  const { user, businessProfile } = useAuth();
  const { toast } = useToast();
  const verified = isKycVerified(user);

  const [demands, setDemands] = useState<any[]>([]);
  const [myLots, setMyLots] = useState<any[]>([]);
  const [myBids, setMyBids] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // List Harvest Lot Form
  const [cropName, setCropName] = useState("");
  const [category, setCategory] = useState("Grains & Cereals");
  const [stateName, setStateName] = useState(businessProfile?.state || "Odisha");
  const [district, setDistrict] = useState(businessProfile?.district || "Khordha");
  const [location, setLocation] = useState(businessProfile?.address || "Unit-1 Farm Hub");
  const [qty, setQty] = useState("80");
  const [minPrice, setMinPrice] = useState("2450");
  const [grade, setGrade] = useState("Grade-A FAQ");
  const [isListing, setIsListing] = useState(false);

  // Bid on Buyer Demand Modal
  const [targetDemand, setTargetDemand] = useState<any | null>(null);
  const [bidPrice, setBidPrice] = useState("");
  const [bidQty, setBidQty] = useState("");
  const [bidMessage, setBidMessage] = useState("");
  const [isBidding, setIsBidding] = useState(false);

  // Inspect Buyer Bids on My Harvest Lot
  const [inspectLot, setInspectLot] = useState<any | null>(null);
  const [lotBids, setLotBids] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    try {
      setIsLoading(true);
      const [demRes, lotRes, bidRes] = await Promise.all([
        api.get("/marketplace/demands"),
        api.get("/marketplace/lots", { params: { mine_only: true } }),
        api.get("/marketplace/bids", { params: { mine_only: true } }),
      ]);
      setDemands(Array.isArray(demRes.data) ? demRes.data : []);
      setMyLots(Array.isArray(lotRes.data) ? lotRes.data : []);
      setMyBids(Array.isArray(bidRes.data) ? bidRes.data : []);
    } catch (err) {
      console.error("Failed loading farmer bids:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify your Aadhaar or PAN above to list your harvest for buyer bidding.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsListing(true);
      await api.post("/marketplace/lots", {
        crop_name: cropName.trim(),
        category,
        state: stateName,
        district,
        location: location.trim(),
        quantity_quintals: parseFloat(qty) || 50,
        min_bid_price_per_quintal: parseFloat(minPrice) || 2400,
        quality_grade: grade.trim(),
      });
      toast({
        title: "Harvest Lot Listed for Auction!",
        description: `F&O Buyers can now view and place bids on your ${cropName} lot.`,
      });
      setCropName("");
      await loadAll();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Could not list harvest lot",
        description: typeof detail === "string" ? detail : detail?.detail || "Error creating listing.",
        variant: "destructive",
      });
    } finally {
      setIsListing(false);
    }
  };

  const handleBidOnDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDemand) return;
    if (!verified) {
      toast({
        title: "Aadhaar or PAN Verification Required",
        description: "Verify Aadhaar or PAN before submitting supply bids.",
        variant: "destructive",
      });
      return;
    }
    try {
      setIsBidding(true);
      await api.post("/marketplace/bids", {
        target_type: "buyer_demand",
        demand_id: targetDemand.id,
        bid_price_per_quintal: parseFloat(bidPrice),
        quantity_quintals: parseFloat(bidQty),
        message: bidMessage.trim() || undefined,
      });
      toast({
        title: "Supply Offer Submitted!",
        description: `Your offer for ${targetDemand.crop_name} has been sent to ${targetDemand.buyer_company}.`,
      });
      setTargetDemand(null);
      await loadAll();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast({
        title: "Supply Bid Failed",
        description: typeof detail === "string" ? detail : detail?.detail || "Could not submit bid.",
        variant: "destructive",
      });
    } finally {
      setIsBidding(false);
    }
  };

  const openLotBids = async (lot: any) => {
    setInspectLot(lot);
    try {
      const res = await api.get("/marketplace/bids", { params: { lot_id: lot.id } });
      setLotBids(Array.isArray(res.data) ? res.data : []);
    } catch {
      setLotBids([]);
    }
  };

  const handleUpdateBidStatus = async (bidId: string, statusVal: "accepted" | "rejected") => {
    try {
      await api.patch(`/marketplace/bids/${bidId}/status`, { status: statusVal });
      toast({
        title: statusVal === "accepted" ? "Buyer Bid Accepted!" : "Buyer Bid Rejected",
      });
      if (inspectLot) await openLotBids(inspectLot);
      await loadAll();
    } catch (err: any) {
      toast({ title: "Update failed", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-white/10 pb-5">
        <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/35 text-xs font-bold mb-2">
          <Gavel className="h-3.5 w-3.5 mr-1" /> Farmer Mandi Auctions &amp; Buyer Demands
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Sell Harvest Lots &amp; Bid on F&amp;O Buyer Demands
        </h1>
        <p className="text-xs sm:text-sm text-zinc-300 mt-1">
          List your harvested produce for institutional F&amp;O buyers to bid on, or submit supply offers on active buyer demands.
        </p>
      </div>

      <KycGateBanner actionLabel="list harvest lots or bid on F&O buyer demands" />

      <Tabs defaultValue="buyer-demands" className="space-y-6">
        <TabsList className="bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="buyer-demands" className="text-xs font-bold">
            F&amp;O Buyer Demands ({demands.length})
          </TabsTrigger>
          <TabsTrigger value="my-lots" className="text-xs font-bold">
            My Harvest Auctions ({myLots.length})
          </TabsTrigger>
          <TabsTrigger value="my-offers" className="text-xs font-bold">
            My Supply Offers ({myBids.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="buyer-demands" className="space-y-4">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading buyer demands...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {demands.map((d) => (
                <div key={d.id} className="p-4 rounded-2xl border border-white/15 bg-black/50 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-extrabold text-base text-white">{d.crop_name}</h3>
                      <p className="text-xs text-sky-300 font-semibold">{d.buyer_company}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-zinc-400 block">Target Price</span>
                      <span className="text-base font-black text-emerald-400 font-mono">
                        ₹{Number(d.target_price_per_quintal).toLocaleString("en-IN")}/Qtl
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-zinc-300 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{d.mandi_location} ({d.district}, {d.state})</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Needed: <strong className="text-white">{d.quantity_quintals} Qtl</strong></span>
                      <span>Grade: <strong className="text-white">{d.quality_grade}</strong></span>
                    </div>
                  </div>
                  <div className="flex justify-end pt-2 border-t border-white/10">
                    <Button
                      size="sm"
                      onClick={() => {
                        setTargetDemand(d);
                        setBidPrice(String(d.target_price_per_quintal));
                        setBidQty(String(Math.min(50, d.quantity_quintals)));
                        setBidMessage("");
                      }}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                    >
                      <Gavel className="h-3.5 w-3.5 mr-1.5" /> Submit Supply Bid
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="my-lots">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-1 border-white/15 bg-black/55">
              <CardHeader>
                <CardTitle className="text-base text-white flex items-center gap-2">
                  <Sprout className="h-4 w-4 text-emerald-400" /> List Harvest Lot for Auction
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateLot} className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Crop Name *</Label>
                    <Input
                      placeholder="e.g. Swarna Paddy"
                      value={cropName}
                      onChange={(e) => setCropName(e.target.value)}
                      required
                      className="bg-black/50 border-white/15 text-white"
                    />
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
                  <div className="space-y-1">
                    <Label className="text-xs">Farm / Village Location *</Label>
                    <Input value={location} onChange={(e) => setLocation(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Quantity (Qtl) *</Label>
                      <Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Min Bid (₹/Qtl) *</Label>
                      <Input type="number" min={100} value={minPrice} onChange={(e) => setMinPrice(e.target.value)} required className="bg-black/50 border-white/15 text-white" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Quality Grade</Label>
                    <Input value={grade} onChange={(e) => setGrade(e.target.value)} className="bg-black/50 border-white/15 text-white" />
                  </div>
                  <Button type="submit" disabled={isListing} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                    {isListing ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
                    <span>Publish Harvest Lot</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-white/15 bg-black/55">
              <CardHeader>
                <CardTitle className="text-base text-white">My Listed Harvest Lots &amp; Incoming Buyer Bids</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {myLots.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-8 text-center">No harvest lots listed yet.</p>
                ) : (
                  myLots.map((lot) => (
                    <div key={lot.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-white">{lot.crop_name}</h4>
                          <Badge className="bg-emerald-500/15 text-emerald-300 text-[10px]">{lot.status.toUpperCase()}</Badge>
                        </div>
                        <p className="text-xs text-zinc-400">
                          {lot.location} • {lot.quantity_quintals} Qtl • Min ₹{lot.min_bid_price_per_quintal}/Qtl
                        </p>
                        {lot.highest_bid && (
                          <p className="text-xs text-amber-300 font-semibold mt-0.5">
                            Top Buyer Bid: ₹{lot.highest_bid}/Qtl ({lot.bid_count} bids)
                          </p>
                        )}
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openLotBids(lot)} className="border-emerald-500/40 text-emerald-300 text-xs">
                        Inspect Bids ({lot.bid_count})
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="my-offers">
          <Card className="border-white/15 bg-black/55">
            <CardHeader>
              <CardTitle className="text-base text-white">My Supply Bids on Buyer Demands</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {myBids.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">You haven&apos;t submitted any supply bids yet.</p>
              ) : (
                myBids.map((b) => (
                  <div key={b.id} className="p-4 rounded-xl border border-white/15 bg-white/[0.03] flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-white">{b.crop_name}</h4>
                      <p className="text-xs text-zinc-400">
                        {b.location_label} • {b.quantity_quintals} Qtl @ ₹{b.bid_price_per_quintal}/Qtl
                      </p>
                    </div>
                    <Badge>{b.status.toUpperCase()}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Bid on Buyer Demand Modal */}
      <Dialog open={!!targetDemand} onOpenChange={(o) => !o && setTargetDemand(null)}>
        <DialogContent className="max-w-md bg-[#0b0c0e]/95 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Submit Supply Offer</DialogTitle>
            <DialogDescription className="text-xs text-zinc-300">
              {targetDemand?.crop_name} for {targetDemand?.buyer_company} ({targetDemand?.mandi_location})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBidOnDemand} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Offer Price (₹/Qtl) *</Label>
                <Input type="number" min={100} value={bidPrice} onChange={(e) => setBidPrice(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Quantity You Can Supply (Qtl) *</Label>
                <Input type="number" min={1} value={bidQty} onChange={(e) => setBidQty(e.target.value)} required className="bg-black/60 border-white/15 text-white" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Notes / Harvest Readiness</Label>
              <Input value={bidMessage} onChange={(e) => setBidMessage(e.target.value)} placeholder="Ready for immediate dispatch" className="bg-black/60 border-white/15 text-white" />
            </div>
            <Button type="submit" disabled={isBidding} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
              {isBidding ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <TrendingUp className="h-4 w-4 mr-1.5" />}
              <span>Submit Supply Bid</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Inspect Buyer Bids on My Lot */}
      <Dialog open={!!inspectLot} onOpenChange={(o) => !o && setInspectLot(null)}>
        <DialogContent className="max-w-lg bg-[#0b0c0e]/95 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Buyer Bids — {inspectLot?.crop_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-[360px] overflow-y-auto">
            {lotBids.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-6">No buyer bids placed on this lot yet.</p>
            ) : (
              lotBids.map((b) => (
                <div key={b.id} className="p-3.5 rounded-xl border border-white/15 bg-white/[0.03] space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-sm text-white block">{b.bidder_name}</span>
                      <span className="text-[11px] text-zinc-400">{b.bidder_location}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-emerald-400 font-mono">₹{b.bid_price_per_quintal}/Qtl</span>
                      <span className="text-[11px] text-zinc-300 block">{b.quantity_quintals} Qtl</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="text-[10px]">{b.status.toUpperCase()}</Badge>
                    {b.status === "pending" && (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleUpdateBidStatus(b.id, "accepted")} className="h-7 px-2.5 text-xs bg-emerald-600 text-white">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Accept
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleUpdateBidStatus(b.id, "rejected")} className="h-7 px-2.5 text-xs border-rose-500/40 text-rose-300">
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
