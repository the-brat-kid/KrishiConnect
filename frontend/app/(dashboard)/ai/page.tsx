"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Sparkles,
  Stethoscope,
  Upload,
  Camera,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  TrendingUp,
  Truck,
  Landmark,
  ArrowRight,
  Leaf,
  FlaskConical,
  Scale,
  BadgeCheck,
  ExternalLink,
  Search,
  MapPin,
  Calculator,
  Bot,
} from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { useCropRates } from "@/hooks/use-crop-rates";
import { REGIONAL_MANDIS, haversineKm } from "@/lib/mandi-regions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { AnimatedNumber } from "@/components/core/animated-number";

interface DiagnosisResult {
  disease_name: string;
  scientific_name?: string;
  confidence: number;
  severity: string;
  urgent_action: string;
  summary: string;
  organic_treatment: string[];
  chemical_treatment: string[];
  preventive_steps: string[];
  estimated_yield_protection?: string;
}

interface GovtScheme {
  id: string;
  name: string;
  ministry: string;
  benefit: string;
  category: "Income" | "Insurance" | "Credit" | "Infrastructure" | "Solar & Irrigation";
  eligibility: string;
  states: string[];
  farmerTypes: ("small" | "medium" | "all")[];
  docs: string[];
  portal: string;
}

const GOVT_SCHEMES: GovtScheme[] = [
  {
    id: "pm-kisan",
    name: "PM-KISAN Samman Nidhi",
    ministry: "Ministry of Agriculture & Farmers Welfare",
    benefit: "₹6,000 / year direct DBT in 3 installments",
    category: "Income",
    eligibility: "All landholding farmer families with cultivable land record (ROR/Khata).",
    states: ["All India"],
    farmerTypes: ["all", "small", "medium"],
    docs: ["Aadhaar Card", "Land Ownership Record (Khatauni/ROR)", "Bank Passbook (e-KYC)"],
    portal: "https://pmkisan.gov.in",
  },
  {
    id: "pmfby",
    name: "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
    ministry: "Department of Agriculture & Farmers Welfare",
    benefit: "Comprehensive yield & hailstorm/flood loss cover at 1.5%–2% premium",
    category: "Insurance",
    eligibility: "Loanee & non-loanee farmers growing notified Kharif/Rabi/Horticulture crops.",
    states: ["All India"],
    farmerTypes: ["all", "small", "medium"],
    docs: ["Aadhaar Card", "Sowing Certificate", "Land Record / Lease Agreement"],
    portal: "https://pmfby.gov.in",
  },
  {
    id: "kcc",
    name: "Kisan Credit Card (KCC) + 3% Interest Subvention",
    ministry: "NABARD & RBI",
    benefit: "Short-term crop & animal husbandry loan at effective 4% p.a. interest (up to ₹3 Lakh)",
    category: "Credit",
    eligibility: "Individual/joint cultivators, tenant farmers, SHGs & FPO members.",
    states: ["All India"],
    farmerTypes: ["all", "small", "medium"],
    docs: ["Aadhaar + PAN", "Land Holding Proof", "2 Passport Photos"],
    portal: "https://www.myscheme.gov.in/schemes/kcc",
  },
  {
    id: "pm-kusum",
    name: "PM-KUSUM Solar Pump Subsidy",
    ministry: "Ministry of New & Renewable Energy",
    benefit: "60% subsidy (30% Central + 30% State) + 30% bank loan on 2–10 HP solar pumps",
    category: "Solar & Irrigation",
    eligibility: "Farmers with water source (borewell/pond) replacing diesel pump sets.",
    states: ["All India"],
    farmerTypes: ["all", "small", "medium"],
    docs: ["Land Record", "Water Source Declaration", "Aadhaar & Bank Account"],
    portal: "https://pmkusum.mnre.gov.in",
  },
  {
    id: "aif",
    name: "Agriculture Infrastructure Fund (AIF)",
    ministry: "Ministry of Agriculture",
    benefit: "3% interest subvention + CGTMSE guarantee up to ₹2 Crore for Cold Storage & Grading units",
    category: "Infrastructure",
    eligibility: "Farmers, FPOs, PACS, Agri-entrepreneurs building post-harvest storage/packhouses.",
    states: ["All India"],
    farmerTypes: ["medium", "all"],
    docs: ["DPR (Project Report)", "Aadhaar/PAN", "Land/Lease Deed"],
    portal: "https://agriinfra.dac.gov.in",
  },
  {
    id: "kalia-odisha",
    name: "CM-KISAN / KALIA Assistance (Odisha)",
    ministry: "Dept. of Agriculture & Farmers Empowerment, Odisha",
    benefit: "₹4,000/year in 2 crop seasons + ₹3,100/Qtl Paddy procurement bonus",
    category: "Income",
    eligibility: "Small & marginal farmers and landless agricultural households in Odisha.",
    states: ["Odisha"],
    farmerTypes: ["small", "all"],
    docs: ["Aadhaar Card", "Odisha Ration / Krushak ID", "Bank Account"],
    portal: "https://kalia.odisha.gov.in",
  },
  {
    id: "namo-shetkari-mh",
    name: "Namo Shetkari Mahasanman Nidhi (Maharashtra)",
    ministry: "Government of Maharashtra",
    benefit: "Additional ₹6,000/year over PM-KISAN (Total ₹12,000/year)",
    category: "Income",
    eligibility: "PM-KISAN registered farmers in Maharashtra.",
    states: ["Maharashtra"],
    farmerTypes: ["all", "small", "medium"],
    docs: ["PM-KISAN Registration", "7/12 Extract (Satbara)", "Aadhaar"],
    portal: "https://nsmny.mahait.org",
  },
  {
    id: "smam",
    name: "Sub-Mission on Agricultural Mechanization (SMAM)",
    ministry: "Department of Agriculture",
    benefit: "40%–80% subsidy on Tractors, Power Tillers, Rotavators, Combine Harvesters & Agri-Drones",
    category: "Infrastructure",
    eligibility: "Individual farmers (40–50%) and Custom Hiring Centres / FPOs (up to 80%).",
    states: ["All India"],
    farmerTypes: ["all", "small", "medium"],
    docs: ["Aadhaar", "Land Record", "Machinery Quotation from Empanelled Dealer"],
    portal: "https://agrimachinery.nic.in",
  },
];

const CROP_PRESETS = [
  "Tomato",
  "Potato",
  "Paddy (Rice)",
  "Onion",
  "Wheat",
  "Chilli",
  "Mustard",
  "Groundnut",
  "Cotton",
  "Brinjal",
];

export default function AiIntelligenceHubPage() {
  const { selectedState, selectedMandiObj, language } = useLanguage();
  const { data: cropRatesData } = useCropRates();
  const { toast } = useToast();

  // --- 1. AI Crop Doctor State ---
  const [cropName, setCropName] = useState("Tomato");
  const [symptoms, setSymptoms] = useState("");
  const [imagePreview, setImagePreview] = useState<string>("");
  const [imageMime, setImageMime] = useState<string>("image/jpeg");
  const [analyzing, setAnalyzing] = useState(false);
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [providerUsed, setProviderUsed] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- 2. Mandi Arbitrage Calculator State ---
  const [arbCrop, setArbCrop] = useState("Onion");
  const [arbQuintals, setArbQuintals] = useState<number>(40);
  const [truckRatePerKm, setTruckRatePerKm] = useState<number>(36);

  // --- 3. Govt Scheme Filter State ---
  const [schemeQuery, setSchemeQuery] = useState("");
  const [schemeCategory, setSchemeCategory] = useState<string>("All");
  const [landHoldType, setLandHoldType] = useState<"all" | "small" | "medium">("all");

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast({
        title: "Image too large",
        description: "Please upload an image under 4 MB for fast AI inspection.",
        variant: "destructive",
      });
      return;
    }
    setImageMime(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const runCropDiagnosis = async () => {
    if (!symptoms.trim() && !imagePreview) {
      toast({
        title: "Add leaf photo or symptoms",
        description: "Describe spots, pests, wilting or upload a clear leaf photo first.",
        variant: "destructive",
      });
      return;
    }

    setAnalyzing(true);
    try {
      const res = await fetch("/api/ai/crop-doctor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crop: cropName,
          symptoms,
          state: selectedState || "Odisha",
          district: selectedMandiObj?.district || "Khordha",
          language: language || "en",
          imageBase64: imagePreview,
          mimeType: imageMime,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.diagnosis) {
        throw new Error(json.error || "Diagnosis failed");
      }
      setDiagnosis(json.diagnosis);
      setProviderUsed(json.provider || "gemini");
      toast({
        title: "AI Crop Diagnosis Complete",
        description: `${json.diagnosis.disease_name} (${json.diagnosis.confidence}% confidence)`,
      });
    } catch (err: any) {
      toast({
        title: "Analysis Error",
        description: err?.message || "Could not complete crop diagnosis.",
        variant: "destructive",
      });
    } finally {
      setAnalyzing(false);
    }
  };

  // --- Arbitrage Engine: Compare Live APMC Rates across Mandis minus Transport Cost ---
  const arbitrageOpportunities = useMemo(() => {
    const originLat = selectedMandiObj?.lat || 20.2961;
    const originLon = selectedMandiObj?.lon || 85.8245;
    const allItems = cropRatesData?.items || [];

    const matchingCrops = allItems.filter((item) =>
      item.name.toLowerCase().includes(arbCrop.toLowerCase())
    );

    const flatMandis = Object.values(REGIONAL_MANDIS).flat();
    const candidates = matchingCrops.length
      ? matchingCrops
      : [
          {
            id: "ref-local",
            name: arbCrop,
            state: selectedState || "Odisha",
            market: selectedMandiObj?.name || "Local APMC",
            priceNumQuintal: 2450,
            priceNum: 24.5,
          },
          {
            id: "ref-maharashtra",
            name: arbCrop,
            state: "Maharashtra",
            market: "Nashik APMC",
            priceNumQuintal: 3150,
            priceNum: 31.5,
          },
          {
            id: "ref-delhi",
            name: arbCrop,
            state: "Delhi NCR",
            market: "Delhi Azadpur APMC",
            priceNumQuintal: 3450,
            priceNum: 34.5,
          },
        ];

    return candidates
      .map((item: any) => {
        const ratePerQuintal = item.priceNumQuintal || Math.round((item.priceNum || 25) * 100);
        const mandiMeta = flatMandis.find(
          (m) =>
            m.state.toLowerCase() === (item.state || "").toLowerCase() ||
            (item.market || "").toLowerCase().includes(m.id)
        );
        const distKm = mandiMeta
          ? Math.max(15, Math.round(haversineKm(originLat, originLon, mandiMeta.lat, mandiMeta.lon)))
          : 180;
        const estimatedFreight = Math.round(distKm * truckRatePerKm + 800);
        const grossRevenue = Math.round(ratePerQuintal * arbQuintals);
        const netRealization = grossRevenue - estimatedFreight;
        const netPerQuintal = Math.round(netRealization / Math.max(arbQuintals, 1));

        return {
          id: item.id || `${item.state}-${item.market}`,
          market: item.market || `${item.state} APMC`,
          state: item.state || "India",
          cropLabel: item.name,
          ratePerQuintal,
          distKm,
          estimatedFreight,
          grossRevenue,
          netRealization,
          netPerQuintal,
        };
      })
      .sort((a, b) => b.netRealization - a.netRealization)
      .slice(0, 8);
  }, [cropRatesData?.items, arbCrop, arbQuintals, truckRatePerKm, selectedMandiObj, selectedState]);

  const bestArb = arbitrageOpportunities[0];
  const localBaseline = arbitrageOpportunities[arbitrageOpportunities.length - 1];
  const extraArbitrageGain =
    bestArb && localBaseline ? Math.max(0, bestArb.netRealization - localBaseline.netRealization) : 0;

  // --- Filtered Govt Schemes ---
  const filteredSchemes = useMemo(() => {
    return GOVT_SCHEMES.filter((s) => {
      const stateMatch =
        s.states.includes("All India") ||
        !selectedState ||
        s.states.some((st) => st.toLowerCase() === selectedState.toLowerCase());
      const catMatch = schemeCategory === "All" || s.category === schemeCategory;
      const typeMatch = landHoldType === "all" || s.farmerTypes.includes(landHoldType);
      const qMatch =
        !schemeQuery.trim() ||
        s.name.toLowerCase().includes(schemeQuery.toLowerCase()) ||
        s.benefit.toLowerCase().includes(schemeQuery.toLowerCase());
      return stateMatch && catMatch && typeMatch && qMatch;
    });
  }, [selectedState, schemeCategory, landHoldType, schemeQuery]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] uppercase tracking-wider">
              Gemini Vision + Live APMC Intelligence
            </Badge>
            <Badge className="bg-white/10 text-muted-foreground border border-white/10 text-[10px]">
              {selectedState || "Pan-India"}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
            <Sparkles className="h-7 w-7 text-emerald-400" />
            KrishiAI Command Hub
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
            Multimodal Crop Disease Doctor, Cross-Mandi Freight Arbitrage Optimizer, and Govt Subsidy Matcher.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild className="border-white/15 bg-white/5 hover:bg-white/10 text-xs">
            <Link href="/soil-health" className="flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
              Soil Card AI
            </Link>
          </Button>
          <Button size="sm" asChild className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs">
            <Link href="/crop-rates" className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              Live Mandi Rates
            </Link>
          </Button>
        </div>
      </div>

      {/* Main 3-Pillar Tabs */}
      <Tabs defaultValue="doctor" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 bg-black/50 border border-white/10 p-1 rounded-xl h-auto">
          <TabsTrigger value="doctor" className="py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-emerald-600 data-[state=active]:text-white rounded-lg flex items-center gap-2">
            <Stethoscope className="w-4 h-4" />
            <span>AI Crop Doctor</span>
          </TabsTrigger>
          <TabsTrigger value="arbitrage" className="py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-emerald-600 data-[state=active]:text-white rounded-lg flex items-center gap-2">
            <Scale className="w-4 h-4" />
            <span>Mandi Arbitrage</span>
          </TabsTrigger>
          <TabsTrigger value="schemes" className="py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-emerald-600 data-[state=active]:text-white rounded-lg flex items-center gap-2">
            <Landmark className="w-4 h-4" />
            <span>Govt Schemes</span>
          </TabsTrigger>
        </TabsList>

        {/* PILLAR 1: AI CROP DOCTOR */}
        <TabsContent value="doctor" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Input Card */}
            <Card className="lg:col-span-5 border-white/12 bg-black/45 backdrop-blur-2xl">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Camera className="w-5 h-5 text-emerald-400" />
                  Leaf &amp; Crop Symptom Scanner
                </CardTitle>
                <CardDescription>
                  Upload a leaf/stem photo or describe symptoms in your language ({language?.toUpperCase() || "EN"}).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Crop / Commodity</Label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {CROP_PRESETS.slice(0, 6).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCropName(c)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                          cropName === c
                            ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                            : "bg-white/5 text-muted-foreground border-white/10 hover:text-white"
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <Input
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    placeholder="e.g. Tomato, Swarna Paddy, Onion..."
                    className="bg-black/40 border-white/15"
                  />
                </div>

                {/* Photo Dropzone */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Leaf / Plant Photo (Optional)</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer rounded-2xl border border-dashed border-white/20 hover:border-emerald-400/50 bg-white/[0.03] p-4 text-center transition-all"
                  >
                    {imagePreview ? (
                      <div className="space-y-2">
                        <img
                          src={imagePreview}
                          alt="Crop leaf preview"
                          className="max-h-44 mx-auto rounded-xl object-cover border border-white/15"
                        />
                        <p className="text-[11px] text-emerald-400 font-medium">
                          Photo loaded — click to replace
                        </p>
                      </div>
                    ) : (
                      <div className="py-4 space-y-1.5">
                        <Upload className="w-7 h-7 mx-auto text-emerald-400" />
                        <p className="text-xs font-semibold text-foreground">
                          Click to upload leaf / fruit / stem photo
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Supports JPG, PNG, WebP up to 4 MB
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Describe Visible Symptoms</Label>
                  <Textarea
                    rows={3}
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="e.g. Brown concentric spots on lower tomato leaves after rain, slight curling at tips..."
                    className="bg-black/40 border-white/15 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Brown spots & leaf blight after rain",
                    "Leaves curling upward with whiteflies",
                    "Yellowing lower leaves & slow growth",
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setSymptoms(sample)}
                      className="text-[10px] px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-muted-foreground hover:text-white transition-colors"
                    >
                      + {sample}
                    </button>
                  ))}
                </div>

                <Button
                  onClick={runCropDiagnosis}
                  disabled={analyzing}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold h-11"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Running ICAR-Grade Vision Diagnosis...
                    </>
                  ) : (
                    <>
                      <Stethoscope className="w-4 h-4 mr-2" />
                      Diagnose Crop &amp; Get Treatment Plan
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Diagnosis Output Card */}
            <Card className="lg:col-span-7 border-white/12 bg-black/45 backdrop-blur-2xl">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Bot className="w-5 h-5 text-emerald-400" />
                    Agronomic Prescription &amp; Yield Protection
                  </CardTitle>
                  {providerUsed && (
                    <Badge variant="outline" className="text-[10px] font-mono border-emerald-500/30 text-emerald-400">
                      {providerUsed}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {!diagnosis ? (
                  <div className="py-12 text-center space-y-4">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto">
                      <Leaf className="w-8 h-8 text-emerald-400" />
                    </div>
                    <div className="max-w-md mx-auto space-y-1.5">
                      <h3 className="font-bold text-base text-white">Ready for Multimodal Inspection</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Select your crop and either upload a leaf photo or describe what you see in the field. Gemini Vision generates organic + chemical dosage per litre in your selected language.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-extrabold text-white">{diagnosis.disease_name}</h3>
                          {diagnosis.scientific_name && (
                            <p className="text-xs italic text-emerald-300/80">{diagnosis.scientific_name}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            Severity: {diagnosis.severity}
                          </Badge>
                          <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono">
                            {diagnosis.confidence}% Match
                          </Badge>
                        </div>
                      </div>
                      <p className="text-xs text-gray-200 leading-relaxed">{diagnosis.summary}</p>
                    </div>

                    {/* Urgent Action */}
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Immediate Action Today
                        </p>
                        <p className="text-xs text-white mt-0.5">{diagnosis.urgent_action}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-white/[0.03] border border-emerald-500/20 space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                          <Leaf className="w-3.5 h-3.5" />
                          Organic / Bio-Control
                        </h4>
                        <ul className="space-y-1.5 text-xs text-gray-200">
                          {diagnosis.organic_treatment?.map((step, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-4 rounded-xl bg-white/[0.03] border border-sky-500/20 space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5" />
                          Precision Chemical Dose
                        </h4>
                        <ul className="space-y-1.5 text-xs text-gray-200">
                          {diagnosis.chemical_treatment?.map((step, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold text-muted-foreground uppercase">Preventive Protocol</p>
                        <p className="text-xs text-gray-200 mt-0.5">
                          {diagnosis.preventive_steps?.join(" • ")}
                        </p>
                      </div>
                      {diagnosis.estimated_yield_protection && (
                        <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                          {diagnosis.estimated_yield_protection}
                        </Badge>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* PILLAR 2: MANDI ARBITRAGE ENGINE */}
        <TabsContent value="arbitrage" className="space-y-6">
          <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-400" />
                Cross-Mandi Net Realization &amp; Freight Arbitrage
              </CardTitle>
              <CardDescription>
                Compares live APMC wholesale prices across India minus estimated truck haulage from{" "}
                <span className="text-emerald-400 font-semibold">
                  {selectedMandiObj?.name || selectedState || "your Mandi"}
                </span>
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Crop to Sell</Label>
                  <Input
                    value={arbCrop}
                    onChange={(e) => setArbCrop(e.target.value)}
                    placeholder="Onion, Tomato, Potato, Paddy..."
                    className="bg-black/40 border-white/15"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Harvest Load (Quintals)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    value={arbQuintals}
                    onChange={(e) => setArbQuintals(Math.max(1, Number(e.target.value) || 1))}
                    className="bg-black/40 border-white/15 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Truck Freight Rate (₹ / km)</Label>
                  <Input
                    type="number"
                    min={15}
                    max={120}
                    value={truckRatePerKm}
                    onChange={(e) => setTruckRatePerKm(Math.max(15, Number(e.target.value) || 36))}
                    className="bg-black/40 border-white/15 font-mono"
                  />
                </div>
              </div>

              {bestArb && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                    <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-bold">
                      Best Net Realization Mandi
                    </p>
                    <p className="text-lg font-extrabold text-white mt-1">{bestArb.market}</p>
                    <p className="text-xs text-muted-foreground">{bestArb.state} • {bestArb.distKm} km away</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold">
                      Net Take-Home (After Freight)
                    </p>
                    <p className="text-2xl font-extrabold text-emerald-400 font-mono mt-1">
                      <AnimatedNumber value={bestArb.netRealization} prefix="₹" />
                    </p>
                    <p className="text-xs text-muted-foreground">
                      ₹{bestArb.netPerQuintal}/qtl effective realization
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold">
                      Arbitrage Advantage
                    </p>
                    <p className="text-2xl font-extrabold text-amber-400 font-mono mt-1">
                      +<AnimatedNumber value={extraArbitrageGain} prefix="₹" />
                    </p>
                    <p className="text-xs text-muted-foreground">vs lowest matched APMC yard</p>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/[0.04] text-muted-foreground uppercase text-[10px]">
                    <tr>
                      <th className="p-3">APMC Market</th>
                      <th className="p-3">Commodity</th>
                      <th className="p-3 text-right">Mandi Rate/Qtl</th>
                      <th className="p-3 text-right">Est. Distance</th>
                      <th className="p-3 text-right">Freight Cost</th>
                      <th className="p-3 text-right">Net Profit</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {arbitrageOpportunities.map((row, idx) => (
                      <tr key={row.id} className={idx === 0 ? "bg-emerald-500/[0.08]" : "hover:bg-white/[0.03]"}>
                        <td className="p-3 font-semibold text-white">
                          <div className="flex items-center gap-1.5">
                            {idx === 0 && <BadgeCheck className="w-4 h-4 text-emerald-400 shrink-0" />}
                            <span>{row.market}</span>
                          </div>
                          <span className="text-[10px] text-muted-foreground">{row.state}</span>
                        </td>
                        <td className="p-3 text-gray-200">{row.cropLabel}</td>
                        <td className="p-3 text-right font-mono text-white">₹{row.ratePerQuintal.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right font-mono text-muted-foreground">{row.distKm} km</td>
                        <td className="p-3 text-right font-mono text-rose-400">-₹{row.estimatedFreight.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-400">
                          ₹{row.netRealization.toLocaleString("en-IN")}
                        </td>
                        <td className="p-3 text-right">
                          <Button size="sm" variant="outline" asChild className="h-7 text-[11px] border-white/15">
                            <Link href="/transportation">
                              <Truck className="w-3 h-3 mr-1" />
                              Book Truck
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* PILLAR 3: GOVERNMENT SCHEMES MATCHER */}
        <TabsContent value="schemes" className="space-y-6">
          <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Landmark className="w-5 h-5 text-emerald-400" />
                Farmer Subsidy &amp; Government Scheme Eligibility
              </CardTitle>
              <CardDescription>
                Matched for <span className="text-white font-semibold">{selectedState || "Pan-India"}</span> growers. Verify documents and apply directly on official portals.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    value={schemeQuery}
                    onChange={(e) => setSchemeQuery(e.target.value)}
                    placeholder="Search PM-KISAN, Solar Pump, Tractor Subsidy, Crop Insurance..."
                    className="pl-9 bg-black/40 border-white/15"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["All", "Income", "Insurance", "Credit", "Solar & Irrigation", "Infrastructure"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSchemeCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        schemeCategory === cat
                          ? "bg-emerald-600 text-white border-emerald-500"
                          : "bg-white/5 text-muted-foreground border-white/10 hover:text-white"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Farm Holding Size:</span>
                {(["all", "small", "medium"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setLandHoldType(tier)}
                    className={`px-2.5 py-1 rounded-md border capitalize ${
                      landHoldType === tier
                        ? "bg-white/15 text-white border-white/30 font-semibold"
                        : "bg-white/5 text-muted-foreground border-white/10"
                    }`}
                  >
                    {tier === "all" ? "All Farmers" : `${tier} Farmer`}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredSchemes.map((scheme) => (
                  <div
                    key={scheme.id}
                    className="p-4 rounded-2xl border border-white/12 bg-white/[0.03] hover:border-emerald-500/40 transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-sm text-white">{scheme.name}</h3>
                          <p className="text-[11px] text-muted-foreground">{scheme.ministry}</p>
                        </div>
                        <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px]">
                          {scheme.category}
                        </Badge>
                      </div>
                      <p className="text-xs font-bold text-emerald-400">{scheme.benefit}</p>
                      <p className="text-xs text-gray-300 leading-relaxed">{scheme.eligibility}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {scheme.docs.map((doc) => (
                          <span
                            key={doc}
                            className="text-[10px] px-2 py-0.5 rounded bg-black/40 border border-white/10 text-muted-foreground"
                          >
                            {doc}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/10">
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-emerald-400" />
                        {scheme.states.join(", ")}
                      </span>
                      <a
                        href={scheme.portal}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                      >
                        Official Portal
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
