from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from typing import Optional, Dict, Any, Tuple, List
from datetime import date, datetime
import time
import csv
from io import StringIO
from collections import defaultdict
from app.core.database import get_db
from app.api.deps import get_current_business_profile
from app.models.business_profile import BusinessProfile
from app.models.invoice import Invoice
from app.models.invoice_item import InvoiceItem
from app.models.expense import Expense
from app.models.customer import Customer

router = APIRouter()

# Fast 15-second cache for reports
_REPORTS_CACHE: Dict[str, Tuple[float, Any]] = {}
CACHE_TTL = 15.0


@router.get("/sales")
async def get_sales_report(
    period: str = Query("monthly"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    profile: BusinessProfile = Depends(get_current_business_profile),
    db: AsyncSession = Depends(get_db)
):
    now = time.time()
    cache_key = f"sales:{profile.id}:{period}:{start_date}:{end_date}"
    cached = _REPORTS_CACHE.get(cache_key)
    if cached and (now - cached[0] < CACHE_TTL):
        return cached[1]

    inv_q = select(Invoice).where(Invoice.business_profile_id == profile.id)
    exp_q = select(Expense).where(Expense.business_profile_id == profile.id)
    if start_date:
        inv_q = inv_q.where(Invoice.date >= start_date)
        exp_q = exp_q.where(Expense.date >= start_date)
    if end_date:
        inv_q = inv_q.where(Invoice.date <= end_date)
        exp_q = exp_q.where(Expense.date <= end_date)

    inv_res = await db.execute(inv_q.order_by(Invoice.date))
    invoices = inv_res.scalars().all()
    exp_res = await db.execute(exp_q.order_by(Expense.date))
    expenses = exp_res.scalars().all()

    total_revenue = sum(float(i.grand_total or 0.0) for i in invoices)
    total_expenses = sum(float(e.amount or 0.0) for e in expenses)

    monthly_buckets: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"revenue": 0.0, "invoice_count": 0, "expense_total": 0.0}
    )
    for inv in invoices:
        key = inv.date.strftime("%Y-%m") if inv.date else "Unknown"
        monthly_buckets[key]["revenue"] += float(inv.grand_total or 0.0)
        monthly_buckets[key]["invoice_count"] += 1

    for exp in expenses:
        key = exp.date.strftime("%Y-%m") if exp.date else "Unknown"
        monthly_buckets[key]["expense_total"] += float(exp.amount or 0.0)

    monthly_series = [
        {
            "label": k,
            "revenue": round(v["revenue"], 2),
            "invoice_count": v["invoice_count"],
            "expense_total": round(v["expense_total"], 2),
            "net_profit": round(v["revenue"] - v["expense_total"], 2),
        }
        for k, v in sorted(monthly_buckets.items())
    ]

    result = {
        "periods": [
            {
                "label": "Total",
                "revenue": round(total_revenue, 2),
                "invoice_count": len(invoices),
                "expense_total": round(total_expenses, 2),
                "net_profit": round(total_revenue - total_expenses, 2),
            }
        ],
        "monthly_series": monthly_series,
    }
    _REPORTS_CACHE[cache_key] = (now, result)
    return result


@router.get("/pnl")
async def get_pnl_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    profile: BusinessProfile = Depends(get_current_business_profile),
    db: AsyncSession = Depends(get_db)
):
    now = time.time()
    cache_key = f"pnl:{profile.id}:{start_date}:{end_date}"
    cached = _REPORTS_CACHE.get(cache_key)
    if cached and (now - cached[0] < CACHE_TTL):
        return cached[1]

    inv_q = select(Invoice).where(Invoice.business_profile_id == profile.id)
    exp_q = select(Expense).where(Expense.business_profile_id == profile.id)
    if start_date:
        inv_q = inv_q.where(Invoice.date >= start_date)
        exp_q = exp_q.where(Expense.date >= start_date)
    if end_date:
        inv_q = inv_q.where(Invoice.date <= end_date)
        exp_q = exp_q.where(Expense.date <= end_date)

    inv_res = await db.execute(inv_q)
    invoices = inv_res.scalars().all()
    exp_res = await db.execute(exp_q)
    expenses = exp_res.scalars().all()

    gross_revenue = sum(float(i.grand_total or 0.0) for i in invoices)
    collected_revenue = sum(float(i.grand_total or 0.0) for i in invoices if (i.status or "").lower() == "paid")
    outstanding_revenue = gross_revenue - collected_revenue
    total_expenses = sum(float(e.amount or 0.0) for e in expenses)

    category_totals: Dict[str, float] = defaultdict(float)
    for exp in expenses:
        category_totals[exp.category or "Other"] += float(exp.amount or 0.0)

    expense_by_category = [
        {
            "category": cat,
            "amount": round(amt, 2),
            "share_pct": round((amt / total_expenses) * 100, 1) if total_expenses > 0 else 0.0,
        }
        for cat, amt in sorted(category_totals.items(), key=lambda kv: kv[1], reverse=True)
    ]

    net_profit = gross_revenue - total_expenses
    profit_margin_pct = round((net_profit / gross_revenue) * 100, 1) if gross_revenue > 0 else 0.0

    result = {
        "gross_revenue": round(gross_revenue, 2),
        "collected_revenue": round(collected_revenue, 2),
        "outstanding_revenue": round(outstanding_revenue, 2),
        "total_expenses": round(total_expenses, 2),
        "net_profit": round(net_profit, 2),
        "profit_margin_pct": profit_margin_pct,
        "invoice_count": len(invoices),
        "expense_count": len(expenses),
        "expense_by_category": expense_by_category,
    }
    _REPORTS_CACHE[cache_key] = (now, result)
    return result


@router.get("/gst")
async def get_gst_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    profile: BusinessProfile = Depends(get_current_business_profile),
    db: AsyncSession = Depends(get_db)
):
    now = time.time()
    cache_key = f"gst:{profile.id}:{start_date}:{end_date}"
    cached = _REPORTS_CACHE.get(cache_key)
    if cached and (now - cached[0] < CACHE_TTL):
        return cached[1]

    q = select(InvoiceItem.gst_rate, func.sum(InvoiceItem.quantity * InvoiceItem.unit_price).label("taxable_amount"))\
        .join(Invoice)\
        .where(Invoice.business_profile_id == profile.id)\
        .group_by(InvoiceItem.gst_rate)

    if start_date:
        q = q.where(Invoice.date >= start_date)
    if end_date:
        q = q.where(Invoice.date <= end_date)

    res = await db.execute(q)
    rows = res.all()

    items = []
    total_gst = 0.0
    for row in rows:
        taxable = float(row.taxable_amount or 0)
        rate = float(row.gst_rate or 0)
        gst_amt = taxable * (rate / 100.0)
        total_gst += gst_amt
        items.append({
            "gst_rate": rate,
            "taxable_amount": round(taxable, 2),
            "gst_amount": round(gst_amt, 2)
        })

    result = {"total_gst_collected": round(total_gst, 2), "items": items}
    _REPORTS_CACHE[cache_key] = (now, result)
    return result


@router.get("/receivables")
async def get_receivables_report(
    profile: BusinessProfile = Depends(get_current_business_profile),
    db: AsyncSession = Depends(get_db)
):
    now = time.time()
    cache_key = f"receivables:{profile.id}"
    cached = _REPORTS_CACHE.get(cache_key)
    if cached and (now - cached[0] < CACHE_TTL):
        return cached[1]

    q = select(Invoice).where(Invoice.business_profile_id == profile.id, Invoice.status != "paid")
    res = await db.execute(q)
    unpaid = res.scalars().all()

    today = date.today()
    buckets_map = {
        "0-30": {"count": 0, "total": 0.0},
        "31-60": {"count": 0, "total": 0.0},
        "60+": {"count": 0, "total": 0.0},
    }
    total_outstanding = 0.0
    for inv in unpaid:
        amt = float(inv.grand_total or 0.0)
        total_outstanding += amt
        age = (today - inv.date).days if inv.date else 0
        if age <= 30:
            buckets_map["0-30"]["count"] += 1
            buckets_map["0-30"]["total"] += amt
        elif age <= 60:
            buckets_map["31-60"]["count"] += 1
            buckets_map["31-60"]["total"] += amt
        else:
            buckets_map["60+"]["count"] += 1
            buckets_map["60+"]["total"] += amt

    result = {
        "total_outstanding": round(total_outstanding, 2),
        "buckets": [
            {"range": r, "count": d["count"], "total": round(d["total"], 2)}
            for r, d in buckets_map.items()
        ]
    }
    _REPORTS_CACHE[cache_key] = (now, result)
    return result


@router.get("/export")
async def export_report(
    type: str = Query(..., description="sales, gst, receivables, expenses, pnl"),
    format: str = Query("csv"),
    profile: BusinessProfile = Depends(get_current_business_profile),
    db: AsyncSession = Depends(get_db)
):
    output = StringIO()
    writer = csv.writer(output)
    report_type = type.lower().strip()

    if report_type == "expenses":
        writer.writerow(["Date", "Category", "Description", "Amount (INR)"])
        res = await db.execute(
            select(Expense).where(Expense.business_profile_id == profile.id).order_by(desc(Expense.date))
        )
        for e in res.scalars().all():
            writer.writerow([e.date.isoformat() if e.date else "", e.category, e.description or "", round(float(e.amount or 0), 2)])
    elif report_type == "gst":
        writer.writerow(["GST Slab (%)", "Taxable Value (INR)", "GST Amount (INR)"])
        gst_data = await get_gst_report(None, None, profile, db)
        for item in gst_data["items"]:
            writer.writerow([item["gst_rate"], item["taxable_amount"], item["gst_amount"]])
        writer.writerow(["TOTAL GST", "", gst_data["total_gst_collected"]])
    elif report_type == "receivables":
        writer.writerow(["Invoice Number", "Date", "Status", "Amount (INR)"])
        res = await db.execute(
            select(Invoice).where(Invoice.business_profile_id == profile.id, Invoice.status != "paid").order_by(desc(Invoice.date))
        )
        for inv in res.scalars().all():
            writer.writerow([inv.invoice_number, inv.date.isoformat() if inv.date else "", inv.status, round(float(inv.grand_total or 0), 2)])
    elif report_type == "pnl":
        pnl = await get_pnl_report(None, None, profile, db)
        writer.writerow(["Metric", "Amount (INR)"])
        writer.writerow(["Gross Revenue", pnl["gross_revenue"]])
        writer.writerow(["Collected Revenue", pnl["collected_revenue"]])
        writer.writerow(["Outstanding Receivables", pnl["outstanding_revenue"]])
        writer.writerow(["Total Farm Expenses", pnl["total_expenses"]])
        writer.writerow(["Net Profit", pnl["net_profit"]])
        writer.writerow(["Profit Margin (%)", pnl["profit_margin_pct"]])
        writer.writerow([])
        writer.writerow(["Expense Category", "Amount (INR)", "Share (%)"])
        for row in pnl["expense_by_category"]:
            writer.writerow([row["category"], row["amount"], row["share_pct"]])
    else:
        writer.writerow(["Invoice Number", "Customer", "Date", "Status", "Grand Total (INR)"])
        res = await db.execute(
            select(Invoice, Customer.name)
            .outerjoin(Customer, Invoice.customer_id == Customer.id)
            .where(Invoice.business_profile_id == profile.id)
            .order_by(desc(Invoice.date))
        )
        for inv, cname in res.all():
            writer.writerow([
                inv.invoice_number,
                cname or "Walk-in Buyer",
                inv.date.isoformat() if inv.date else "",
                inv.status,
                round(float(inv.grand_total or 0), 2),
            ])

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=krishiconnect_{report_type}_report.csv"}
    )
