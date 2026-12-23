"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, MapPin, DollarSign, Users, ShieldCheck, Plus, CheckCircle2 } from "lucide-react";

export default function FnOBuyerPortal() {
  const [demands, setDemands] = useState([
    { id: 1, crop: "Organic Basmati Rice", location: "Punjab (Khanna Mandi)", quantity: "500 Quintals", targetPrice: "₹4,200 / Qtl", buyer: "Apex Grain Mills Ltd", status: "Active Bidding" },
    { id: 2, crop: "A-Grade Alphonso Mangoes", location: "Maharashtra (Nashik)", quantity: "200 Quintals", targetPrice: "₹8,500 / Qtl", buyer: "FreshExport Co.", status: "Active Bidding" },
    { id: 3, crop: "Yellow Maize (Dry)", location: "Madhya Pradesh (Indore)", quantity: "1,000 Quintals", targetPrice: "₹2,350 / Qtl", buyer: "NutriFeed Agro", status: "Active Bidding" },
  ]);

  const [newCrop, setNewCrop] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newPrice, setNewPrice] = useState("");

  const handlePostDemand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCrop || !newLocation) return;
    setDemands([
      {
        id: Date.now(),
        crop: newCrop,
        location: newLocation,
        quantity: newQty || "100 Quintals",
        targetPrice: newPrice || "₹3,000 / Qtl",
        buyer: "Your Enterprise (Verified)",
        status: "Active Bidding",
      },
      ...demands,
    ]);
    setNewCrop("");
    setNewLocation("");
    setNewQty("");
    setNewPrice("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-200 text-xs font-semibold">
              <ShieldCheck className="h-3 w-3 mr-1 text-emerald-600" /> F&amp;O Buyer &amp; Institutional Mandi Portal
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Commodity Demand &amp; Live Bidding Board</h1>
          <p className="text-sm text-muted-foreground">
            Publish crop requirements by location and allow verified farmers to view demand &amp; participate in live bidding.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Post New Demand Form */}
        <Card className="lg:col-span-1 border-border bg-card/60 backdrop-blur-xl">
          <CardHeader>
            <CardTitle className="text-lg">Post Crop Demand</CardTitle>
            <CardDescription>Broadcast what crop and quantity you need at specific mandi locations.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePostDemand} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Crop Name / Variety</label>
                <Input
                  placeholder="e.g. Sharbati Wheat"
                  value={newCrop}
                  onChange={(e) => setNewCrop(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Location / Mandi</label>
                <Input
                  placeholder="e.g. Haryana (Karnal Mandi)"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Required Quantity</label>
                <Input
                  placeholder="e.g. 250 Quintals"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Target Bid Price</label>
                <Input
                  placeholder="e.g. ₹2,800 / Qtl"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                <Plus className="w-4 h-4 mr-2" /> Publish Live Demand
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live Demands & Bidding Feed */}
        <Card className="lg:col-span-2 border-border bg-card/60 backdrop-blur-xl">
          <CardHeader>
            <CardTitle className="text-lg">Live Pan-India Crop Demands &amp; Farmer Bids</CardTitle>
            <CardDescription>Farmers across India can view these requirements and submit live auction bids.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {demands.map((item) => (
                <div key={item.id} className="p-4 rounded-xl border border-border bg-background/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-foreground text-base">{item.crop}</h3>
                      <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-200 text-xs">{item.status}</Badge>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-emerald-600" /> {item.location}</span>
                      <span>Qty: <strong className="text-foreground">{item.quantity}</strong></span>
                      <span>Buyer: <strong className="text-foreground">{item.buyer}</strong></span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="text-right">
                      <div className="text-xs text-muted-foreground">Target Price</div>
                      <div className="text-sm font-bold text-emerald-600">{item.targetPrice}</div>
                    </div>
                    <Button variant="outline" size="sm" className="border-emerald-600/30 text-emerald-700 hover:bg-emerald-500/10">
                      View Bids
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
