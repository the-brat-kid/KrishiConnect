"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FlaskConical, MapPin, ShieldCheck, Plus, CheckCircle2, User } from "lucide-react";

export default function SoilLabsPortal() {
  const [labs, setLabs] = useState([
    { id: 1, name: "AgriTest Pro Soil Laboratory", location: "Khordha, Odisha", capacity: "50 Tests / day", status: "Verified Lab", contact: "+91 98765 43210" },
    { id: 2, name: "Kisan Krishi Soil & Water Testing", location: "Nashik, Maharashtra", capacity: "80 Tests / day", status: "Verified Lab", contact: "+91 91234 56789" },
    { id: 3, name: "Punjab Agro Soil Research Center", location: "Khanna, Punjab", capacity: "120 Tests / day", status: "Verified Lab", contact: "+91 99887 76655" },
  ]);

  const [labName, setLabName] = useState("");
  const [location, setLocation] = useState("");
  const [capacity, setCapacity] = useState("");
  const [contact, setContact] = useState("");

  const handleRegisterLab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!labName || !location) return;
    setLabs([
      {
        id: Date.now(),
        name: labName,
        location: location,
        capacity: capacity || "50 Tests / day",
        status: "Verified Lab",
        contact: contact || "+91 90000 00000",
      },
      ...labs,
    ]);
    setLabName("");
    setLocation("");
    setCapacity("");
    setContact("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-200 text-xs font-semibold">
              <ShieldCheck className="h-3 w-3 mr-1 text-emerald-600" /> Soil Testing &amp; Lab Partner Portal
            </Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Soil Lab Registration &amp; Testing Center</h1>
          <p className="text-sm text-muted-foreground">
            Register your soil testing shop/laboratory so farmers can book soil sampling and view certified lab reports.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Register Lab Form */}
        <Card className="lg:col-span-1 border-border bg-card/60 backdrop-blur-xl">
          <CardHeader>
            <CardTitle className="text-lg">Register Your Soil Lab</CardTitle>
            <CardDescription>Join the KrishiConnect testing network and receive farmer appointment bookings.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRegisterLab} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Laboratory / Shop Name</label>
                <Input
                  placeholder="e.g. Apex Soil Diagnostics"
                  value={labName}
                  onChange={(e) => setLabName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Location / District, State</label>
                <Input
                  placeholder="e.g. Cuttack, Odisha"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Testing Capacity</label>
                <Input
                  placeholder="e.g. 60 Tests / day"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Contact Phone</label>
                <Input
                  placeholder="e.g. +91 98765 43210"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                <Plus className="w-4 h-4 mr-2" /> Register Lab Now
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Registered Labs List */}
        <Card className="lg:col-span-2 border-border bg-card/60 backdrop-blur-xl">
          <CardHeader>
            <CardTitle className="text-lg">Registered Soil Labs &amp; Testing Centers</CardTitle>
            <CardDescription>Active testing facilities available for farmers to schedule NPK and soil health appointments.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {labs.map((lab) => (
                <div key={lab.id} className="p-4 rounded-xl border border-border bg-background/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-foreground text-base">{lab.name}</h3>
                      <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-200 text-xs">{lab.status}</Badge>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-emerald-600" /> {lab.location}</span>
                      <span>Capacity: <strong className="text-foreground">{lab.capacity}</strong></span>
                      <span>Contact: <strong className="text-foreground">{lab.contact}</strong></span>
                    </div>
                  </div>

                  <Button variant="outline" size="sm" className="border-emerald-600/30 text-emerald-700 hover:bg-emerald-500/10">
                    View Appointments
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
