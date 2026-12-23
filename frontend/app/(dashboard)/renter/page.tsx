"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tractor, Plus, MapPin, Calendar, Clock, ShieldCheck } from "lucide-react";

export default function RenterPortal() {
  const [equipment, setEquipment] = useState([
    { id: 1, name: "Mahindra 575 Tractor", rate: "₹500 / hour", location: "Khanna, Punjab", owner: "Punjab Farm Rentals", status: "Available" },
    { id: 2, name: "John Deere Harvester", rate: "₹1,200 / hour", location: "Nashik, Maharashtra", owner: "AgroMachinery Co.", status: "Booked" },
    { id: 3, name: "Rotavator (6 Feet)", rate: "₹300 / hour", location: "Indore, MP", owner: "MP Rental Solutions", status: "Available" },
  ]);

  const [name, setName] = useState("");
  const [rate, setRate] = useState("");
  const [location, setLocation] = useState("");

  const handleRegisterEquipment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !rate || !location) return;
    setEquipment([
      {
        id: Date.now(),
        name,
        rate,
        location,
        owner: "Your Enterprise",
        status: "Available",
      },
      ...equipment,
    ]);
    setName("");
    setRate("");
    setLocation("");
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Farm Equipment Rental Portal</h1>
        <p className="text-sm text-muted-foreground">List your machinery or find rentals to optimize your farming efficiency.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1 bg-card/60">
          <CardHeader>
            <CardTitle>List Equipment</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRegisterEquipment} className="space-y-4">
              <Input placeholder="Equipment Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input placeholder="Rate per hour" value={rate} onChange={(e) => setRate(e.target.value)} required />
              <Input placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} required />
              <Button type="submit" className="w-full bg-emerald-600">Register Asset</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 bg-card/60">
          <CardHeader>
            <CardTitle>Available Machinery</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {equipment.map((item) => (
              <div key={item.id} className="p-4 border rounded-xl flex justify-between items-center bg-background/50">
                <div>
                  <h3 className="font-bold">{item.name}</h3>
                  <div className="text-xs text-muted-foreground flex gap-3">
                    <span>{item.location}</span>
                    <span>{item.rate}</span>
                  </div>
                </div>
                <Badge variant={item.status === "Available" ? "default" : "secondary"}>{item.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
