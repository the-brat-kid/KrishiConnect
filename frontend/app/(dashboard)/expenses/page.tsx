"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Wallet,
  Plus,
  Trash2,
  Download,
  TrendingDown,
  Sprout,
  Tractor,
  Droplets,
  Truck,
  Users,
  Package,
  Calendar,
  Search,
  RefreshCw,
  Loader2,
  IndianRupee,
  BarChart3,
  CheckCircle2,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/components/ui/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AnimatedNumber } from "@/components/core/animated-number";

interface ExpenseItem {
  id: string;
  category: string;
  amount: number;
  date: string;
  description?: string | null;
  receipt_base64?: string | null;
}

const EXPENSE_CATEGORIES = [
  { id: "Seeds & Nursery", color: "#10b981", icon: Sprout },
  { id: "Fertilizer & Bio-Inputs", color: "#3b82f6", icon: Package },
  { id: "Pesticides & Protection", color: "#f59e0b", icon: Droplets },
  { id: "Labor & Harvesting", color: "#8b5cf6", icon: Users },
  { id: "Tractor & Machinery", color: "#ec4899", icon: Tractor },
  { id: "Freight & Cold Storage", color: "#06b6d4", icon: Truck },
  { id: "Irrigation & Diesel", color: "#ef4444", icon: Droplets },
];

const LOCAL_STORAGE_KEY = "krishiconnect_local_expenses_v1";

const DEFAULT_DEMO_EXPENSES: ExpenseItem[] = [
  {
    id: "demo-exp-1",
    category: "Seeds & Nursery",
    amount: 4200,
    date: new Date(Date.now() - 86400000 * 14).toISOString().split("T")[0],
    description: "Hybrid Tomato & Green Gram certified foundation seed (2.5 Acres)",
  },
  {
    id: "demo-exp-2",
    category: "Fertilizer & Bio-Inputs",
    amount: 3650,
    date: new Date(Date.now() - 86400000 * 10).toISOString().split("T")[0],
    description: "DAP 2 bags + Neem-Coated Urea + Zinc Sulphate 21%",
  },
  {
    id: "demo-exp-3",
    category: "Tractor & Machinery",
    amount: 2800,
    date: new Date(Date.now() - 86400000 * 7).toISOString().split("T")[0],
    description: "Rotavator land preparation (4 hours @ ₹700/hr)",
  },
  {
    id: "demo-exp-4",
    category: "Labor & Harvesting",
    amount: 3200,
    date: new Date(Date.now() - 86400000 * 3).toISOString().split("T")[0],
    description: "Transplanting & weeding crew (8 man-days)",
  },
  {
    id: "demo-exp-5",
    category: "Freight & Cold Storage",
    amount: 1950,
    date: new Date().toISOString().split("T")[0],
    description: "Pickup 1.5T haulage to APMC Mandi Yard",
  },
];

export default function FarmExpensesPage() {
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();

  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [usingLocalMode, setUsingLocalMode] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [search, setSearch] = useState("");

  // New Expense Form
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0].id);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState("");

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      if (isAuthenticated && localStorage.getItem("access_token")) {
        const res = await api.get("/expenses");
        if (Array.isArray(res.data)) {
          setExpenses(res.data);
          setUsingLocalMode(false);
          setLoading(false);
          return;
        }
      }
    } catch {
      // fall back to local synced ledger if backend profile isn't initialized
    }

    setUsingLocalMode(true);
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        setExpenses(JSON.parse(saved));
      } else {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEFAULT_DEMO_EXPENSES));
        setExpenses(DEFAULT_DEMO_EXPENSES);
      }
    } catch {
      setExpenses(DEFAULT_DEMO_EXPENSES);
    }
    setLoading(false);
  }, [isAuthenticated]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const persistLocal = (next: ExpenseItem[]) => {
    setExpenses(next);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      toast({
        title: "Enter valid amount",
        description: "Expense amount must be greater than ₹0.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (!usingLocalMode && localStorage.getItem("access_token")) {
        const res = await api.post("/expenses", {
          category,
          amount: numAmount,
          date,
          description: description.trim() || null,
        });
        setExpenses((prev) => [res.data, ...prev]);
      } else {
        const localItem: ExpenseItem = {
          id: `local-${Date.now()}`,
          category,
          amount: numAmount,
          date,
          description: description.trim() || undefined,
        };
        persistLocal([localItem, ...expenses]);
      }

      setAmount("");
      setDescription("");
      toast({
        title: "Expense Recorded",
        description: `₹${numAmount.toLocaleString("en-IN")} logged under ${category}.`,
      });
    } catch (err: any) {
      toast({
        title: "Could not save expense",
        description: err?.response?.data?.detail || err?.message || "Please retry.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (!usingLocalMode && !id.startsWith("local-") && !id.startsWith("demo-")) {
        await api.delete(`/expenses/${id}`);
      }
      const next = expenses.filter((x) => x.id !== id);
      if (usingLocalMode) {
        persistLocal(next);
      } else {
        setExpenses(next);
      }
      toast({ title: "Expense deleted" });
    } catch {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  };

  const filtered = useMemo(() => {
    return expenses.filter((e) => {
      if (categoryFilter !== "All" && e.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.category.toLowerCase().includes(q) ||
          (e.description || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [expenses, categoryFilter, search]);

  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) || 0) + Number(e.amount || 0));
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({
        name,
        value: Math.round(value),
        color: EXPENSE_CATEGORIES.find((c) => c.id === name)?.color || "#10b981",
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  const topCategory = categoryBreakdown[0];

  const exportCsv = () => {
    const rows = [
      ["Date", "Category", "Description", "Amount (INR)"],
      ...filtered.map((e) => [
        e.date,
        e.category,
        `"${(e.description || "").replace(/"/g, '""')}"`,
        String(e.amount),
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `krishiconnect_farm_expenses_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] uppercase">
              {usingLocalMode ? "Instant Local Ledger" : "PostgreSQL Cloud Synced"}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
            <Wallet className="h-7 w-7 text-emerald-400" />
            Farm Expense &amp; Input Cost Ledger
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Track seeds, fertilizers, tractor rentals, labour, and freight costs to calculate true net farm profit.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} className="border-white/15 bg-white/5 text-xs">
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Export CSV
          </Button>
          <Button size="sm" asChild className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs">
            <Link href="/reports" className="flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              View P&amp;L Analytics
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Input Cost Logged</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-white font-mono mt-2">
              <AnimatedNumber value={totalSpent} prefix="₹" />
            </p>
            <p className="text-xs text-muted-foreground mt-1">{expenses.length} ledger entries</p>
          </CardContent>
        </Card>

        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Highest Cost Head</p>
            <p className="text-xl font-extrabold text-amber-400 mt-2 truncate">
              {topCategory ? topCategory.name : "No entries yet"}
            </p>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              {topCategory ? `₹${topCategory.value.toLocaleString("en-IN")} (${Math.round((topCategory.value / Math.max(totalSpent, 1)) * 100)}%)` : "—"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardContent className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Estimated Cost / Acre (2.5 Ac Ref)</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono mt-2">
              <AnimatedNumber value={Math.round(totalSpent / 2.5)} prefix="₹" />
            </p>
            <p className="text-xs text-muted-foreground mt-1">Benchmark vs Rabi Crop Planner</p>
          </CardContent>
        </Card>
      </div>

      {/* Form + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-400" />
              Log Farm Expenditure
            </CardTitle>
            <CardDescription>Instant entry synced to your P&amp;L reports</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateExpense} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Expense Category</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 rounded-xl bg-black/60 border border-white/15 px-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-400"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-neutral-900">
                      {c.id}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Amount (₹)</Label>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2500"
                    className="bg-black/40 border-white/15 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Date</Label>
                  <Input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="bg-black/40 border-white/15 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Notes / Vendor / Plot Details</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. 3 bags DAP from IFFCO Kendra, North Plot"
                  className="bg-black/40 border-white/15"
                />
              </div>

              <Button type="submit" disabled={submitting} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Add Expense Entry
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 border-white/12 bg-black/45 backdrop-blur-2xl">
          <CardHeader>
            <CardTitle className="text-base">Cost Breakdown by Input Category</CardTitle>
            <CardDescription>Where your seasonal working capital goes</CardDescription>
          </CardHeader>
          <CardContent>
            {categoryBreakdown.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-muted-foreground">
                Add expenses to visualize category breakdown
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={88}
                        paddingAngle={3}
                      >
                        {categoryBreakdown.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => `₹${Number(val).toLocaleString("en-IN")}`}
                        contentStyle={{
                          backgroundColor: "#0a0a0c",
                          borderColor: "rgba(255,255,255,0.15)",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2">
                  {categoryBreakdown.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs p-2 rounded-lg bg-white/[0.03] border border-white/10">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="truncate text-gray-200">{item.name}</span>
                      </div>
                      <span className="font-mono font-bold text-white">₹{item.value.toLocaleString("en-IN")}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ledger Table */}
      <Card className="border-white/12 bg-black/45 backdrop-blur-2xl">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Expense Ledger History</CardTitle>
            <CardDescription>Filter by category or keyword</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes..."
                className="h-8 pl-8 text-xs w-44 bg-black/40 border-white/15"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 rounded-lg bg-black/60 border border-white/15 px-2.5 text-xs text-white"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.id}</option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-10 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading farm expense ledger...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No expense entries match your filter.
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {filtered.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] px-2 rounded-lg">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[10px] border-white/15 text-emerald-300">
                        {item.category}
                      </Badge>
                      <span className="text-[11px] font-mono text-muted-foreground">{item.date}</span>
                    </div>
                    <p className="text-xs text-gray-200 truncate">
                      {item.description || "Farm operation expenditure"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-mono font-bold text-white">
                      ₹{Number(item.amount).toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Delete expense"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
