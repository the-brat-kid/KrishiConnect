"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BarChart3,
  Download,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Receipt,
  Clock,
  Sparkles,
  Loader2,
  FileSpreadsheet,
  ArrowRight,
  Wallet,
  ShieldCheck,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/components/ui/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AnimatedNumber } from "@/components/core/animated-number";

interface PnlData {
  gross_revenue: number;
  collected_revenue: number;
  outstanding_revenue: number;
  total_expenses: number;
  net_profit: number;
  profit_margin_pct: number;
  invoice_count: number;
  expense_count: number;
  expense_by_category: { category: string; amount: number; share_pct: number }[];
}

interface MonthlyPoint {
  label: string;
  revenue: number;
  expense_total: number;
  net_profit: number;
}

interface GstData {
  total_gst_collected: number;
  items: { gst_rate: number; taxable_amount: number; gst_amount: number }[];
}

interface ReceivablesData {
  total_outstanding: number;
  buckets: { range: string; count: number; total: number }[];
}

export default function FinancialReportsPage() {
  const { isAuthenticated, businessProfile } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [pnl, setPnl] = useState<PnlData>({
    gross_revenue: 0,
    collected_revenue: 0,
    outstanding_revenue: 0,
    total_expenses: 0,
    net_profit: 0,
    profit_margin_pct: 0,
    invoice_count: 0,
    expense_count: 0,
    expense_by_category: [],
  });
  const [monthlySeries, setMonthlySeries] = useState<MonthlyPoint[]>([]);
  const [gst, setGst] = useState<GstData>({ total_gst_collected: 0, items: [] });
  const [receivables, setReceivables] = useState<ReceivablesData>({
    total_outstanding: 0,
    buckets: [],
  });
  const [aiSummary, setAiSummary] = useState<string>("");
  const [aiLoading, setAiLoading] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      if (isAuthenticated && localStorage.getItem("access_token")) {
        const [pnlRes, salesRes, gstRes, recRes] = await Promise.all([
          api.get("/reports/pnl").catch(() => null),
          api.get("/reports/sales").catch(() => null),
          api.get("/reports/gst").catch(() => null),
          api.get("/reports/receivables").catch(() => null),
        ]);

        if (pnlRes?.data) setPnl(pnlRes.data);
        if (salesRes?.data?.monthly_series) setMonthlySeries(salesRes.data.monthly_series);
        if (gstRes?.data) setGst(gstRes.data);
        if (recRes?.data) setReceivables(recRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExport = async (type: "sales" | "gst" | "receivables" | "expenses" | "pnl") => {
    try {
      const res = await api.get(`/reports/export?type=${type}&format=csv`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `krishiconnect_${type}_report.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "CSV Report Downloaded", description: `Exported ${type.toUpperCase()} ledger.` });
    } catch {
      toast({
        title: "Export requires login",
        description: "Sign in to export live PostgreSQL GST & P&L CSV reports.",
        variant: "destructive",
      });
    }
  };

  const generateAiFinancialBrief = async () => {
    setAiLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "en",
          messages: [
            {
              role: "user",
              content: `Act as an Agri-Business CFO. Summarize this farm/mandi business snapshot in 4 crisp bullet points with actionable recommendations:
- Business: ${businessProfile?.business_name || "KrishiConnect Farm Account"}
- Gross Revenue: ₹${pnl.gross_revenue}
- Collected: ₹${pnl.collected_revenue}, Outstanding Receivables: ₹${pnl.outstanding_revenue}
- Farm Expenses: ₹${pnl.total_expenses}
- Net Profit: ₹${pnl.net_profit} (${pnl.profit_margin_pct}% margin)
- GST Collected: ₹${gst.total_gst_collected}`,
            },
          ],
        }),
      });
      const data = await res.json();
      if (data?.reply) {
        setAiSummary(data.reply);
      }
    } catch {
      toast({ title: "AI summary unavailable", variant: "destructive" });
    } finally {
      setAiLoading(false);
    }
  };

  const chartSeries =
    monthlySeries.length > 0
      ? monthlySeries
      : [
          { label: "Current", revenue: pnl.gross_revenue, expense_total: pnl.total_expenses, net_profit: pnl.net_profit },
        ];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] uppercase">
              GST + Farm P&amp;L Analytics
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
            <BarChart3 className="h-7 w-7 text-emerald-400" />
            Financial, GST &amp; Profit Reports
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Real-time Profit &amp; Loss, GST slab liability, receivables aging, and AI CFO commentary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport("pnl")} className="border-white/15 bg-white/5 text-xs">
            <Download className="w-3.5 h-3.5 mr-1.5" />
            P&amp;L CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("gst")} className="border-white/15 bg-white/5 text-xs">
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
            GST CSV
          </Button>
          <Button
            size="sm"
            onClick={generateAiFinancialBrief}
            disabled={aiLoading}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
            AI CFO Brief
          </Button>
        </div>
      </div>

      {/* P&L KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Gross Revenue</p>
            <p className="text-2xl font-extrabold text-white font-mono mt-2">
              <AnimatedNumber value={pnl.gross_revenue} prefix="₹" />
            </p>
            <p className="text-xs text-muted-foreground mt-1">{pnl.invoice_count} invoices issued</p>
          </CardContent>
        </Card>

        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Farm Expenses</p>
            <p className="text-2xl font-extrabold text-rose-400 font-mono mt-2">
              <AnimatedNumber value={pnl.total_expenses} prefix="₹" />
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              <Link href="/expenses" className="text-emerald-400 hover:underline">Manage in Expense Ledger →</Link>
            </p>
          </CardContent>
        </Card>

        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Net Farm Profit</p>
            <p className={`text-2xl font-extrabold font-mono mt-2 ${pnl.net_profit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
              <AnimatedNumber value={pnl.net_profit} prefix="₹" />
            </p>
            <p className="text-xs text-muted-foreground mt-1">Margin: {pnl.profit_margin_pct}%</p>
          </CardContent>
        </Card>

        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total GST Collected</p>
            <p className="text-2xl font-extrabold text-sky-400 font-mono mt-2">
              <AnimatedNumber value={gst.total_gst_collected} prefix="₹" />
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Receivables due: ₹{receivables.total_outstanding.toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* AI Summary Banner */}
      {aiSummary && (
        <Card className="border-emerald-500/30 bg-emerald-950/25 backdrop-blur-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-emerald-300">
              <Sparkles className="w-4 h-4" />
              Gemini AI Financial &amp; Cash-Flow Advisory
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs sm:text-sm text-gray-200 whitespace-pre-wrap leading-relaxed">
              {aiSummary}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Revenue vs Expense Chart + GST Slabs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardHeader>
            <CardTitle className="text-base">Monthly Revenue vs Farm Expenditure</CardTitle>
            <CardDescription>Aggregated directly from PostgreSQL Invoices &amp; Expenses</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {loading ? (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Computing P&amp;L series...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="label" stroke="#9ca3af" fontSize={11} />
                  <YAxis stroke="#9ca3af" fontSize={11} />
                  <Tooltip
                    formatter={(v: any) => `₹${Number(v).toLocaleString("en-IN")}`}
                    contentStyle={{
                      backgroundColor: "#0a0a0c",
                      borderColor: "rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="revenue" name="Revenue (₹)" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense_total" name="Expenses (₹)" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardHeader>
            <CardTitle className="text-base">GST Compliance &amp; Receivables Aging</CardTitle>
            <CardDescription>Taxable sales by slab and unpaid invoice buckets</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">GST Slab Summary</p>
              {gst.items.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">No GST-billed invoice items yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {gst.items.map((row) => (
                    <div key={row.gst_rate} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                      <span className="font-semibold text-white">{row.gst_rate}% GST Slab</span>
                      <div className="text-right font-mono">
                        <span className="text-muted-foreground mr-3">Taxable: ₹{row.taxable_amount.toLocaleString("en-IN")}</span>
                        <span className="text-sky-400 font-bold">₹{row.gst_amount.toLocaleString("en-IN")}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Receivables Aging</p>
                <Button variant="ghost" size="sm" onClick={() => handleExport("receivables")} className="h-6 text-[11px] px-2">
                  Export Aging
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(receivables.buckets.length
                  ? receivables.buckets
                  : [
                      { range: "0-30", count: 0, total: 0 },
                      { range: "31-60", count: 0, total: 0 },
                      { range: "60+", count: 0, total: 0 },
                    ]
                ).map((b) => (
                  <div key={b.range} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-center">
                    <p className="text-[10px] text-muted-foreground font-semibold">{b.range} Days</p>
                    <p className="text-sm font-mono font-bold text-white mt-1">₹{b.total.toLocaleString("en-IN")}</p>
                    <p className="text-[10px] text-muted-foreground">{b.count} invoices</p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
