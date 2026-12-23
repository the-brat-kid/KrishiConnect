"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Truck, Snowflake, Tractor, FlaskConical, BarChart3, ShieldCheck } from "lucide-react";

export default function IndustrialistDashboard() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Industrialist & Buyer Portal</h1>
        <p className="text-sm text-muted-foreground">Manage your logistics, cold storage, equipment rentals, and lab services.</p>
      </div>

      <Tabs defaultValue="logistics" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4 lg:w-1/2">
          <TabsTrigger value="logistics" className="flex items-center gap-2"><Truck className="h-4 w-4" /> Freight</TabsTrigger>
          <TabsTrigger value="storage" className="flex items-center gap-2"><Snowflake className="h-4 w-4" /> Storage</TabsTrigger>
          <TabsTrigger value="equipment" className="flex items-center gap-2"><Tractor className="h-4 w-4" /> Equipment</TabsTrigger>
          <TabsTrigger value="lab" className="flex items-center gap-2"><FlaskConical className="h-4 w-4" /> Lab</TabsTrigger>
        </TabsList>

        <TabsContent value="logistics">
          <Card>
            <CardHeader>
              <CardTitle>Freight & Logistics</CardTitle>
              <CardDescription>Manage your fleet bookings and transport routes.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button>New Freight Booking</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="storage">
          <Card>
            <CardHeader>
              <CardTitle>Cold Storage</CardTitle>
              <CardDescription>View available cold storage capacity and manage bookings.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button>Find Storage</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="equipment">
          <Card>
            <CardHeader>
              <CardTitle>Equipment Rental</CardTitle>
              <CardDescription>Hire tractors, harvesters, and other farm equipment.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button>Rent Equipment</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="lab">
          <Card>
            <CardHeader>
              <CardTitle>Soil Lab Services</CardTitle>
              <CardDescription>Schedule soil testing and view lab results.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button>Schedule Appointment</Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
