"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Snowflake, Plus, MapPin } from "lucide-react";

export default function ColdStorageOperatorPortal() {
  const [storages, setStorages] = useState([
    { id: 1, name: "Apex Cold Storage Hub", location: "Bhubaneswar, Odisha", capacity: "5,000 MT", rate: "₹120 / qtl / month", status: "Active" },
    { id: 2, name: "Kisan Agro Cold Chain", location: "Nashik, Maharashtra", capacity: "12,000 MT", rate: "₹100 / qtl / month", status: "Active" },
  ]);

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [capacity, setCapacity] = useState("");
  const [rate, setRate] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !location) return;
    setStorages([{ id: Date.now(), name, location, capacity: capacity || "2,000 MT", rate: rate || "₹110 / qtl / month", status: "Active" }, ...storages]);
    setName("");
    setLocation("");
    setCapacity("");
    setRate("");
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Cold Storage Operator Portal</h1>
        <p className="text-sm text-muted-foreground">Manage your cold chain inventory and warehouse bookings.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1 bg-card/60">
          <CardHeader><CardTitle>Add Cold Storage Unit</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleAdd} className="space-y-4">
              <Input placeholder="Storage Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} required />
              <Input placeholder="Total Capacity (e.g. 5,000 MT)" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              <Input placeholder="Rate (e.g. ₹110 / qtl / month)" value={rate} onChange={(e) => setRate(e.target.value)} />
              <Button type="submit" className="w-full bg-emerald-600">Publish Storage</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 bg-card/60">
          <CardHeader><CardTitle>Your Cold Storage Units</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {storages.map((s) => (
              <div key={s.id} className="p-4 border rounded-xl flex justify-between items-center bg-background/50">
                <div>
                  <h3 className="font-bold">{s.name}</h3>
                  <div className="text-xs text-muted-foreground flex gap-3">
                    <span>{s.location}</span>
                    <span>Capacity: {s.capacity}</span>
                    <span>{s.rate}</span>
                  </div>
                </div>
                <Badge>{s.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
