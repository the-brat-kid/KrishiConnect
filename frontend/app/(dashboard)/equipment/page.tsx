"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  Tractor,
  Search,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { EquipmentItem, EquipmentCategory, EquipmentBookingPayload } from "@/types/equipment";
import { EQUIPMENT_CATALOG } from "@/lib/equipment-data";
import { EquipmentCard } from "@/components/equipment/equipment-card";
import { EquipmentBookingModal } from "@/components/equipment/booking-modal";
import { EquipmentDetailModal } from "@/components/equipment/equipment-detail-modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import api from "@/lib/api";

const CATEGORIES: { id: EquipmentCategory; label: string }[] = [
  { id: "all", label: "All Equipment" },
  { id: "tractors", label: "Tractors" },
  { id: "harvesters", label: "Harvesters" },
  { id: "tillage", label: "Tillage" },
  { id: "sowing", label: "Sowing" },
  { id: "sprayers", label: "Sprayers & Drones" },
  { id: "irrigation", label: "Irrigation & Threshing" },
];

export default function EquipmentRentalPage() {
  const [selectedCategory, setSelectedCategory] = useState<EquipmentCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("all");
  const [rateFilter, setRateFilter] = useState<string>("all");
  const [activeModalItem, setActiveModalItem] = useState<EquipmentItem | null>(null);
  const [selectedDetailItem, setSelectedDetailItem] = useState<EquipmentItem | null>(null);
  const [bookingSuccessAlert, setBookingSuccessAlert] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<EquipmentItem[]>(EQUIPMENT_CATALOG);
  const [myBookings, setMyBookings] = useState<any[]>([]);

  const loadEquipmentAndBookings = useCallback(async () => {
    try {
      const [eqRes, myRes] = await Promise.allSettled([
        api.get("/equipment"),
        api.get("/equipment/bookings/my"),
      ]);

      if (eqRes.status === "fulfilled" && Array.isArray(eqRes.value.data) && eqRes.value.data.length > 0) {
        const mapped: EquipmentItem[] = eqRes.value.data.map((row: any) => ({
          id: row.id,
          name: row.name,
          brand: row.brand,
          model: row.model || "Standard",
          category: (row.category || "tractors") as EquipmentItem["category"],
          powerHp: row.power_hp,
          specs: row.specs || "",
          capacity: row.capacity,
          pricePerHour: row.price_per_hour,
          pricePerAcre: row.price_per_acre,
          pricePerDay: row.price_per_day,
          primaryPricing: (row.primary_pricing || "hour") as EquipmentItem["primaryPricing"],
          location: row.location,
          district: row.district,
          state: row.state,
          operatorIncluded: row.operator_included,
          fuelPolicy: (row.fuel_policy || "operator") as EquipmentItem["fuelPolicy"],
          verified: row.verified,
          rating: row.rating || 4.8,
          totalBookings: row.total_bookings || 0,
          isAvailable: row.is_available,
          contactPhone: row.contact_phone,
        }));
        setCatalog(mapped);
      }

      if (myRes.status === "fulfilled" && Array.isArray(myRes.value.data)) {
        setMyBookings(myRes.value.data);
      }
    } catch {
      // fallback to static catalog
    }
  }, []);

  useEffect(() => {
    loadEquipmentAndBookings();
  }, [loadEquipmentAndBookings]);

  const districts = useMemo(() => {
    const set = new Set<string>();
    catalog.forEach((item) => set.add(item.district));
    return Array.from(set).sort();
  }, [catalog]);

  const filteredItems = useMemo(() => {
    return catalog.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (selectedDistrict !== "all" && item.district !== selectedDistrict) return false;
      if (rateFilter === "hourly" && !item.pricePerHour) return false;
      if (rateFilter === "acre" && !item.pricePerAcre) return false;
      if (rateFilter === "daily" && !item.pricePerDay) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(query);
        const matchesBrand = item.brand.toLowerCase().includes(query);
        const matchesLocation = item.location.toLowerCase().includes(query);
        const matchesDistrict = item.district.toLowerCase().includes(query);
        const matchesSpecs = (item.specs || "").toLowerCase().includes(query);
        if (!matchesName && !matchesBrand && !matchesLocation && !matchesDistrict && !matchesSpecs) {
          return false;
        }
      }
      return true;
    });
  }, [catalog, selectedCategory, selectedDistrict, rateFilter, searchQuery]);

  const handleBookingSuccess = (payload: EquipmentBookingPayload) => {
    setBookingSuccessAlert(
      `Reservation sent for ${payload.equipmentName} (${payload.durationUnits} ${
        payload.pricingUnit === "hour" ? "hours" : payload.pricingUnit === "acre" ? "acres" : "days"
      }) in ${payload.village}.`
    );
    loadEquipmentAndBookings();
    setTimeout(() => setBookingSuccessAlert(null), 8000);
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Farm Equipment &amp; Machinery
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
            Rent tractors, harvesters, seeders &amp; drones directly from verified local rental hubs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-center">
            <span className="text-[10px] text-muted-foreground block uppercase font-medium">Available Units</span>
            <span className="font-mono text-base font-bold text-white">
              {catalog.filter((i) => i.isAvailable).length} / {catalog.length}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-center">
            <span className="text-[10px] text-muted-foreground block uppercase font-medium">Verified Hubs</span>
            <span className="font-mono text-base font-bold text-emerald-400">{districts.length}</span>
          </div>
        </div>
      </div>

      {bookingSuccessAlert && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{bookingSuccessAlert}</span>
          </div>
          <button onClick={() => setBookingSuccessAlert(null)} className="text-emerald-400 text-xs font-bold px-2 py-0.5">
            Dismiss
          </button>
        </div>
      )}

      <Tabs defaultValue="browse" className="space-y-5">
        <TabsList className="bg-black/60 border border-white/15 p-1">
          <TabsTrigger value="browse" className="text-xs font-bold">
            Available Machinery ({filteredItems.length})
          </TabsTrigger>
          <TabsTrigger value="my-bookings" className="text-xs font-bold">
            My Rental Bookings ({myBookings.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="browse" className="space-y-4">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search equipment, brand, model, or specs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 h-10 bg-white/[0.03] border-white/10 text-xs"
                />
              </div>

              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="h-10 px-3 rounded-lg bg-black/60 border border-white/10 text-xs text-foreground"
              >
                <option value="all">All Districts ({catalog.length})</option>
                {districts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={rateFilter}
                onChange={(e) => setRateFilter(e.target.value)}
                className="h-10 px-3 rounded-lg bg-black/60 border border-white/10 text-xs text-foreground"
              >
                <option value="all">All Rates</option>
                <option value="hourly">Hourly Available</option>
                <option value="acre">Per Acre Available</option>
                <option value="daily">Daily Available</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all border ${
                    selectedCategory === cat.id
                      ? "bg-white/15 border-white/30 text-white font-semibold"
                      : "bg-white/[0.02] border-white/5 text-muted-foreground hover:text-white"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-12 text-center rounded-xl bg-white/[0.02] border border-white/10 space-y-3">
              <Tractor className="h-10 w-10 text-muted-foreground mx-auto stroke-[1.5]" />
              <h3 className="text-base font-bold text-white">No Equipment Found</h3>
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedCategory("all");
                  setSelectedDistrict("all");
                  setRateFilter("all");
                  setSearchQuery("");
                }}
                className="text-xs h-8 border-white/10 bg-transparent"
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <EquipmentCard
                  key={item.id}
                  item={item}
                  onViewDetails={(equipment) => setSelectedDetailItem(equipment)}
                  onBook={(equipment) => setActiveModalItem(equipment)}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="my-bookings" className="space-y-3">
          {myBookings.length === 0 ? (
            <div className="p-10 text-center rounded-xl border border-dashed border-white/15 text-xs text-muted-foreground">
              You have not booked any farm machinery yet.
            </div>
          ) : (
            myBookings.map((b) => (
              <div key={b.id} className="p-4 rounded-xl border border-white/15 bg-black/50 flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-sm text-white">{b.equipment_name}</h4>
                  <p className="text-xs text-zinc-400 flex items-center gap-2 mt-0.5">
                    <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{b.booking_date} • {b.duration_units} {b.pricing_unit}(s) • {b.village}, {b.district}</span>
                  </p>
                </div>
                <div className="text-right">
                  <Badge className="mb-1">{b.status.toUpperCase()}</Badge>
                  <p className="text-xs font-mono font-bold text-emerald-400">₹{Number(b.total_amount).toLocaleString("en-IN")}</p>
                </div>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>

      <EquipmentDetailModal
        equipment={selectedDetailItem}
        isOpen={!!selectedDetailItem}
        onClose={() => setSelectedDetailItem(null)}
        onBookSuccess={handleBookingSuccess}
      />

      <EquipmentBookingModal
        equipment={activeModalItem}
        isOpen={!!activeModalItem}
        onClose={() => setActiveModalItem(null)}
        onSuccess={handleBookingSuccess}
      />
    </div>
  );
}
