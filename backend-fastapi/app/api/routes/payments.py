import asyncio
import json
import logging
import time
import re
import urllib.parse
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Request, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.config import settings
from app.api.deps import get_current_business_profile, get_current_user
from app.models.payment import Payment
from app.models.invoice import Invoice
from app.models.customer import Customer
from app.models.business_profile import BusinessProfile
from app.models.user import User
from app.schemas.payment import (
    PaymentCreateOrder,
    PaymentVerify,
    PaymentResponse,
    RazorpayConfigResponse,
    RazorpayOrderCreateRequest,
    RazorpayPrefill,
    RazorpayOrderResponse,
    RazorpayVerifyResponse,
    StripeCheckoutSessionCreate,
    StripeCheckoutSessionResponse,
    StripeVerifyRequest,
    StripeVerifyResponse,
    UpiCreateQrRequest,
    UpiCreateQrResponse,
    UpiStatusResponse,
    UpiWebhookRequest,
    UpiConfirmPaidRequest,
    PublicCashConfirmRequest,
)
from app.services.razorpay_service import (
    create_order,
    verify_signature,
    is_razorpay_configured,
    get_razorpay_mode,
    fetch_payment,
    fetch_order,
    verify_webhook_signature,
)
from app.services.stripe_service import (
    create_checkout_session,
    verify_checkout_session,
    construct_webhook_event,
    is_stripe_configured,
)
from app.services.audit_service import log_audit

logger = logging.getLogger("krishiconnect.payments")
router = APIRouter()


# ==========================================
# STRIPE INTEGRATION ENDPOINTS
# ==========================================

@router.get("/stripe/config")
async def get_stripe_config():
    """Returns the Stripe publishable key and mode for frontend clients."""
    return {
        "publishable_key": settings.STRIPE_PUBLISHABLE_KEY or "pk_test_placeholder",
        "currency": (settings.STRIPE_CURRENCY or "inr").lower(),
        "is_configured": is_stripe_configured(),
    }


@router.post("/stripe/checkout-session", response_model=StripeCheckoutSessionResponse)
async def create_stripe_checkout_session(
    req: StripeCheckoutSessionCreate,
    profile: BusinessProfile = Depends(get_current_business_profile),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Authenticated vendor endpoint: creates a Stripe Checkout session for an invoice.
    Records a pending payment entry that can be auto-verified via webhook or return redirect.
    """
    # Verify invoice belongs to the authenticated business profile
    res = await db.execute(
        select(Invoice)
        .where(Invoice.id == str(req.invoice_id), Invoice.business_profile_id == profile.id)
        .options(selectinload(Invoice.customer))
    )
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.status == "paid":
        raise HTTPException(status_code=400, detail="This invoice has already been paid")

    customer_email = invoice.customer.email if invoice.customer else None
    customer_name = invoice.customer.name if invoice.customer else None

    # Create Stripe Checkout Session
    session_data = create_checkout_session(
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
        amount=float(invoice.grand_total),
        currency=settings.STRIPE_CURRENCY,
        customer_email=customer_email,
        customer_name=customer_name,
        business_profile_id=profile.id,
        success_url=req.success_url,
        cancel_url=req.cancel_url,
    )

    # Check for existing pending payment for this session or create a new one
    payment = Payment(
        business_profile_id=profile.id,
        invoice_id=invoice.id,
        amount=float(invoice.grand_total),
        payment_method="stripe",
        currency=(settings.STRIPE_CURRENCY or "inr").lower(),
        stripe_session_id=session_data["session_id"],
        status="pending",
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)

    await log_audit(
        "create_stripe_checkout",
        current_user.id,
        profile.id,
        "payment",
        payment.id,
        {"session_id": session_data["session_id"], "amount": invoice.grand_total},
    )

    return StripeCheckoutSessionResponse(
        session_id=session_data["session_id"],
        url=session_data["url"],
        publishable_key=session_data.get("publishable_key"),
    )


@router.post("/public/stripe/checkout-session", response_model=StripeCheckoutSessionResponse)
async def create_public_stripe_checkout_session(
    req: StripeCheckoutSessionCreate,
    db: AsyncSession = Depends(get_db),
):
    """
    Public customer endpoint: allows an invoice buyer to initiate Stripe payment
    without requiring vendor authentication.
    """
    res = await db.execute(
        select(Invoice)
        .where(Invoice.id == str(req.invoice_id))
        .options(selectinload(Invoice.customer), selectinload(Invoice.business_profile))
    )
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.status == "paid":
        raise HTTPException(status_code=400, detail="Invoice is already paid")

    customer_email = invoice.customer.email if invoice.customer else None
    customer_name = invoice.customer.name if invoice.customer else None

    session_data = create_checkout_session(
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
        amount=float(invoice.grand_total),
        currency=settings.STRIPE_CURRENCY,
        customer_email=customer_email,
        customer_name=customer_name,
        business_profile_id=invoice.business_profile_id,
        success_url=req.success_url,
        cancel_url=req.cancel_url,
    )

    payment = Payment(
        business_profile_id=invoice.business_profile_id,
        invoice_id=invoice.id,
        amount=float(invoice.grand_total),
        payment_method="stripe",
        currency=(settings.STRIPE_CURRENCY or "inr").lower(),
        stripe_session_id=session_data["session_id"],
        status="pending",
    )
    db.add(payment)
    await db.commit()

    return StripeCheckoutSessionResponse(
        session_id=session_data["session_id"],
        url=session_data["url"],
        publishable_key=session_data.get("publishable_key"),
    )


@router.post("/stripe/verify", response_model=StripeVerifyResponse)
async def verify_stripe_payment(
    req: StripeVerifyRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Auto-Verification Endpoint:
    Receives session_id or payment_intent_id, queries Stripe directly,
    and if verified, updates the invoice and payment records to 'paid'.
    Can be called by either vendor or customer upon redirect.
    """
    if not req.session_id and not req.payment_intent_id:
        raise HTTPException(status_code=400, detail="Either session_id or payment_intent_id is required")

    # 1. Look up payment record in DB
    payment = None
    if req.session_id:
        res = await db.execute(select(Payment).where(Payment.stripe_session_id == req.session_id))
        payment = res.scalars().first()

    if not payment and req.invoice_id:
        res = await db.execute(
            select(Payment)
            .where(Payment.invoice_id == str(req.invoice_id))
            .order_by(desc(Payment.created_at))
        )
        payment = res.scalars().first()

    # 2. Verify with Stripe API
    verification = verify_checkout_session(req.session_id or "")

    if not verification.get("verified"):
        return StripeVerifyResponse(
            success=False,
            status=verification.get("status", "unverified"),
            invoice_id=str(req.invoice_id or (payment.invoice_id if payment else "")),
            message="Payment has not been confirmed by Stripe yet.",
        )

    # 3. Mark payment as paid
    invoice_id = str(req.invoice_id or (payment.invoice_id if payment else ""))
    if payment:
        payment.status = "paid"
        if verification.get("payment_intent_id"):
            payment.stripe_payment_intent_id = verification["payment_intent_id"]
        invoice_id = payment.invoice_id

    # 4. Update the invoice to 'paid'
    if invoice_id:
        inv_res = await db.execute(select(Invoice).where(Invoice.id == invoice_id))
        invoice = inv_res.scalars().first()
        if invoice:
            invoice.status = "paid"
            invoice.payment_method = "stripe"

    await db.commit()

    return StripeVerifyResponse(
        success=True,
        status="paid",
        invoice_id=invoice_id,
        payment_id=payment.id if payment else None,
        amount=verification.get("amount_received"),
        currency=verification.get("currency"),
        payment_intent_id=verification.get("payment_intent_id"),
        message="Payment verified successfully. Invoice marked as Paid.",
    )


@router.post("/stripe/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: Optional[str] = Header(None, alias="stripe-signature"),
    db: AsyncSession = Depends(get_db),
):
    """
    Stripe Webhook Handler:
    Automatically catches asynchronous payment notifications (e.g. checkout.session.completed,
    payment_intent.succeeded) and updates invoice and payment status in real-time.
    """
    payload = await request.body()
    try:
        event = construct_webhook_event(payload, stripe_signature or "")
    except Exception as exc:
        logger.error("Stripe webhook verification error: %s", exc)
        raise HTTPException(status_code=400, detail=f"Webhook Error: {str(exc)}")

    event_type = event.get("type")
    data_object = event.get("data", {}).get("object", {})

    logger.info("Received Stripe webhook event: %s", event_type)

    if event_type == "checkout.session.completed":
        session_id = data_object.get("id")
        payment_intent_id = data_object.get("payment_intent")
        metadata = data_object.get("metadata", {})
        invoice_id = metadata.get("invoice_id")

        # Find payment by session_id
        payment = None
        if session_id:
            res = await db.execute(select(Payment).where(Payment.stripe_session_id == session_id))
            payment = res.scalars().first()

        if payment:
            payment.status = "paid"
            if payment_intent_id:
                payment.stripe_payment_intent_id = payment_intent_id
            invoice_id = payment.invoice_id

        # Update invoice status
        if invoice_id:
            inv_res = await db.execute(select(Invoice).where(Invoice.id == invoice_id))
            invoice = inv_res.scalars().first()
            if invoice:
                invoice.status = "paid"
                invoice.payment_method = "stripe"

        await db.commit()
        logger.info("Stripe checkout session %s settled invoice %s", session_id, invoice_id)

    elif event_type == "payment_intent.succeeded":
        payment_intent_id = data_object.get("id")
        if payment_intent_id:
            res = await db.execute(
                select(Payment).where(Payment.stripe_payment_intent_id == payment_intent_id)
            )
            payment = res.scalars().first()
            if payment:
                payment.status = "paid"
                inv_res = await db.execute(select(Invoice).where(Invoice.id == payment.invoice_id))
                invoice = inv_res.scalars().first()
                if invoice:
                    invoice.status = "paid"
                    invoice.payment_method = "stripe"
                await db.commit()

    elif event_type == "payment_intent.payment_failed":
        payment_intent_id = data_object.get("id")
        if payment_intent_id:
            res = await db.execute(
                select(Payment).where(Payment.stripe_payment_intent_id == payment_intent_id)
            )
            payment = res.scalars().first()
            if payment:
                payment.status = "failed"
                await db.commit()

    return {"status": "success", "event": event_type}


# ==========================================
# ZERO-FEE P2P UPI GATEWAY ENDPOINTS
# ==========================================

@router.post("/upi/create-qr", response_model=UpiCreateQrResponse)
async def create_upi_qr_order(
    req: UpiCreateQrRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Creates a dynamic zero-fee P2P UPI QR payment order with a unique transaction note (tn).
    Can be paid via Google Pay, PhonePe, Paytm, BHIM, Cred, etc.
    """
    res = await db.execute(
        select(Invoice)
        .where(Invoice.id == str(req.invoice_id))
        .options(selectinload(Invoice.customer), selectinload(Invoice.business_profile))
    )
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.status == "paid":
        raise HTTPException(status_code=400, detail="This invoice has already been settled")

    timestamp = int(time.time())
    tn = f"krishi_inv_{invoice.id[:8]}_{timestamp}"

    # 1. Caller passed explicit upi_vpa
    upi_vpa = req.upi_vpa.strip() if req.upi_vpa and req.upi_vpa.strip() else None
    upi_name = req.upi_name.strip() if req.upi_name and req.upi_name.strip() else None

    # 2. User's business profile in DB (editable via Settings)
    if not upi_vpa or not upi_name:
        bp = invoice.business_profile
        if not bp and invoice.business_profile_id:
            bp_res = await db.execute(
                select(BusinessProfile).where(BusinessProfile.id == invoice.business_profile_id)
            )
            bp = bp_res.scalars().first()

        if not upi_vpa and bp and bp.upi_id and bp.upi_id.strip():
            upi_vpa = bp.upi_id.strip()
        if not upi_name and bp and bp.business_name and bp.business_name.strip():
            upi_name = bp.business_name.strip()

    # 3. System defaults
    if not upi_vpa:
        upi_vpa = settings.MERCHANT_UPI_ID or "harshsrivastava0315@pingpay"
    if not upi_name:
        upi_name = settings.MERCHANT_UPI_NAME or "KrishiConnect"

    amount = float(invoice.grand_total)

    vpa_enc = urllib.parse.quote(upi_vpa)
    name_enc = urllib.parse.quote(upi_name)
    tn_enc = urllib.parse.quote(tn)
    upi_url = f"upi://pay?pa={vpa_enc}&pn={name_enc}&am={amount:.2f}&cu=INR&tn={tn_enc}&tr={tn_enc}"

    payment = Payment(
        business_profile_id=invoice.business_profile_id,
        invoice_id=invoice.id,
        amount=amount,
        payment_method="upi",
        currency="inr",
        upi_tn=tn,
        status="pending",
    )
    db.add(payment)
    await db.commit()

    return UpiCreateQrResponse(
        tn=tn,
        amount=amount,
        upiVpa=upi_vpa,
        upiName=upi_name,
        upiUrl=upi_url,
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
    )


@router.get("/upi/status/{tn}", response_model=UpiStatusResponse)
async def get_upi_transaction_status(
    tn: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Polling endpoint used by the frontend watcher to detect real-time UPI settlement.
    """
    res = await db.execute(select(Payment).where(Payment.upi_tn == tn))
    payment = res.scalars().first()
    if not payment:
        raise HTTPException(status_code=404, detail="Transaction not found")

    return UpiStatusResponse(
        tn=payment.upi_tn or tn,
        amount=payment.amount,
        status=payment.status,
        invoice_id=payment.invoice_id,
    )


@router.post("/upi/webhook")
async def upi_payment_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    UPI Webhook Endpoint:
    Receives notification payloads from Android Listener (MacroDroid, GpayReader, Tasker, NotifyHook).
    Extracts transaction reference (tn), amount, and 12-digit UTR.
    Matches either by explicit tn reference OR by matching pending payment amount within recent window.
    Supports JSON, form-data, or raw text payloads seamlessly from GPay, PhonePe, Paytm, BHIM, and Bank SMS.
    """
    resolved_tn = None
    extracted_utr = None
    extracted_amount = None
    raw_body_text = ""
    combined_fields = ""

    try:
        body_bytes = await request.body()
        raw_body_text = body_bytes.decode("utf-8", errors="ignore")
    except Exception:
        pass

    # 1. Try parsing JSON
    try:
        data = await request.json()
        if isinstance(data, dict):
            resolved_tn = data.get("tn")
            combined_fields = f"{data.get('note', '')} {data.get('text', '')} {data.get('title', '')} {data.get('message', '')} {data.get('content', '')} {data.get('notification', '')} {data.get('body', '')}"
            if data.get("amount"):
                try:
                    extracted_amount = float(str(data.get("amount")).replace(",", "").strip())
                except Exception:
                    pass
    except Exception:
        pass

    full_search_text = f"{combined_fields} {raw_body_text}".strip()

    # 2. Extract transaction note if present (krishi_inv_... or user_id_...)
    if not resolved_tn and full_search_text:
        match_tn = re.search(r"(krishi_inv_[a-zA-Z0-9_-]+|user_id_[a-zA-Z0-9_-]+|inv_[a-zA-Z0-9_-]+)", full_search_text, re.IGNORECASE)
        resolved_tn = match_tn.group(0) if match_tn else None

    # 3. Extract 12-digit UPI UTR / RRN (e.g. 432109876543)
    if full_search_text:
        utr_match = re.search(r"\b([0-9]{12})\b", full_search_text)
        if utr_match:
            extracted_utr = utr_match.group(1)

    # 4. Extract amount if not parsed yet (e.g. ₹500, Rs. 500.00, INR 1,500.00, received 500)
    if extracted_amount is None and full_search_text:
        amt_matches = re.findall(r"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)", full_search_text, re.IGNORECASE)
        if not amt_matches:
            amt_matches = re.findall(r"([\d,]+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr)", full_search_text, re.IGNORECASE)
        if not amt_matches:
            amt_matches = re.findall(r"(?:received|credited|sent|paid)\s+(?:amount\s+of\s+)?(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)", full_search_text, re.IGNORECASE)
        
        if amt_matches:
            try:
                cleaned = amt_matches[0].replace(",", "")
                extracted_amount = float(cleaned)
            except Exception:
                pass

    print(f"🔥 [UPI WEBHOOK RECEIVED] Text: '{full_search_text}' | Resolved TN: {resolved_tn} | Amount: {extracted_amount} | UTR: {extracted_utr}", flush=True)
    logger.info("UPI webhook received: resolved_tn=%s, extracted_amount=%s, extracted_utr=%s", resolved_tn, extracted_amount, extracted_utr)

    matched_payment: Optional[Payment] = None

    # Strategy A: Match by explicit transaction note
    if resolved_tn:
        res = await db.execute(select(Payment).where(Payment.upi_tn == resolved_tn))
        matched_payment = res.scalars().first()

    # Strategy B: Match by recent pending UPI payment with matching amount (essential for GPay/PhonePe personal notifications)
    if not matched_payment and extracted_amount is not None and extracted_amount > 0:
        res = await db.execute(
            select(Payment)
            .where(Payment.status == "pending", Payment.payment_method == "upi")
            .order_by(desc(Payment.created_at))
            .limit(10)
        )
        recent_pending = res.scalars().all()
        for p in recent_pending:
            if abs(float(p.amount) - float(extracted_amount)) < 0.05:
                matched_payment = p
                print(f"✅ Matched pending UPI payment {p.id} by amount ₹{extracted_amount}", flush=True)
                break

    # Strategy B2: If no Payment row was created yet, match pending Invoice directly by amount!
    if not matched_payment and extracted_amount is not None and extracted_amount > 0:
        inv_res = await db.execute(
            select(Invoice)
            .where(Invoice.status == "pending")
            .order_by(desc(Invoice.created_at))
            .limit(10)
        )
        recent_invoices = inv_res.scalars().all()
        for inv in recent_invoices:
            if abs(float(inv.grand_total) - float(extracted_amount)) < 0.05:
                matched_payment = Payment(
                    business_profile_id=inv.business_profile_id,
                    invoice_id=inv.id,
                    amount=float(inv.grand_total),
                    payment_method="upi",
                    currency="inr",
                    upi_tn=resolved_tn or f"krishi_inv_{inv.id[:8]}_{int(time.time())}",
                    status="pending",
                )
                db.add(matched_payment)
                await db.commit()
                await db.refresh(matched_payment)
                print(f"✅ Created & matched Payment for pending Invoice {inv.invoice_number} (₹{extracted_amount})", flush=True)
                break

    # Strategy C: Development/Demo fallback - if user sent test webhook or only 1 pending invoice exists
    if not matched_payment:
        # Check if there is any pending payment
        res = await db.execute(
            select(Payment)
            .where(Payment.status == "pending", Payment.payment_method == "upi")
            .order_by(desc(Payment.created_at))
            .limit(5)
        )
        pending_list = res.scalars().all()
        if pending_list:
            matched_payment = pending_list[0]
            print(f"✅ Fallback matched latest pending payment {matched_payment.id} for invoice {matched_payment.invoice_id}", flush=True)
        else:
            # Check latest pending invoice
            inv_res = await db.execute(
                select(Invoice)
                .where(Invoice.status == "pending")
                .order_by(desc(Invoice.created_at))
                .limit(1)
            )
            latest_inv = inv_res.scalars().first()
            if latest_inv:
                matched_payment = Payment(
                    business_profile_id=latest_inv.business_profile_id,
                    invoice_id=latest_inv.id,
                    amount=float(latest_inv.grand_total),
                    payment_method="upi",
                    currency="inr",
                    upi_tn=resolved_tn or f"krishi_inv_{latest_inv.id[:8]}_{int(time.time())}",
                    status="pending",
                )
                db.add(matched_payment)
                await db.commit()
                await db.refresh(matched_payment)
                print(f"✅ Fallback matched latest pending invoice {latest_inv.invoice_number}", flush=True)

    if not matched_payment:
        return {
            "status": "ignored",
            "message": "No matching pending transaction found for payload",
            "debug": {
                "resolved_tn": resolved_tn,
                "extracted_amount": extracted_amount,
                "extracted_utr": extracted_utr,
            }
        }

    # Settle payment & invoice
    matched_payment.status = "paid"
    if extracted_utr:
        matched_payment.razorpay_payment_id = extracted_utr

    inv_res = await db.execute(select(Invoice).where(Invoice.id == matched_payment.invoice_id))
    invoice = inv_res.scalars().first()
    if invoice:
        invoice.status = "paid"
        invoice.payment_method = "upi"

    await db.commit()
    logger.info("UPI successfully settled invoice %s (tn=%s, amount=%s, utr=%s)", matched_payment.invoice_id, matched_payment.upi_tn, matched_payment.amount, extracted_utr)

    return {
        "status": "success",
        "message": "Transaction verified and invoice settled successfully",
        "invoice_id": matched_payment.invoice_id,
        "amount": matched_payment.amount,
        "utr": extracted_utr,
    }


@router.post("/upi/simulate-test")
async def simulate_upi_payment(
    tn: Optional[str] = None,
    req: Optional[UpiConfirmPaidRequest] = None,
    db: AsyncSession = Depends(get_db),
):
    """
    Development & demo endpoint: triggers simulated settlement for a pending UPI QR order.
    Supports either ?tn=<ref> query param or JSON payload {"tn": "<ref>"}.
    """
    target_tn = (req.tn if req and req.tn else tn)
    if not target_tn:
        raise HTTPException(status_code=400, detail="Transaction note (tn) is required")

    res = await db.execute(select(Payment).where(Payment.upi_tn == target_tn))
    payment = res.scalars().first()
    if not payment:
        raise HTTPException(status_code=404, detail="Transaction not found")

    payment.status = "paid"
    inv_res = await db.execute(select(Invoice).where(Invoice.id == payment.invoice_id))
    invoice = inv_res.scalars().first()
    if invoice:
        invoice.status = "paid"
        invoice.payment_method = "upi"

    await db.commit()
    return {"status": "success", "message": f"Simulated UPI payment verified for {target_tn}"}


@router.post("/upi/confirm-paid")
async def confirm_upi_payment(
    req: UpiConfirmPaidRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Explicitly confirms UPI payment when buyer or vendor clicks 'I Have Paid' / confirms settlement,
    optionally recording the 12-digit UPI UTR / bank reference number.
    Marks both Payment and Invoice as 'paid' instantly.
    """
    target_tn = req.tn.strip() if req.tn else None
    if not target_tn:
        raise HTTPException(status_code=400, detail="Transaction reference (tn) is required")

    res = await db.execute(select(Payment).where(Payment.upi_tn == target_tn))
    payment = res.scalars().first()
    if not payment:
        raise HTTPException(status_code=404, detail="Transaction not found or expired")

    payment.status = "paid"
    if req.utr and req.utr.strip():
        payment.razorpay_payment_id = req.utr.strip()  # Store UTR in general reference field

    inv_res = await db.execute(select(Invoice).where(Invoice.id == payment.invoice_id))
    invoice = inv_res.scalars().first()
    if invoice:
        invoice.status = "paid"
        invoice.payment_method = "upi"

    await db.commit()
    logger.info("Explicit UPI payment confirmation settled for invoice %s (tn=%s, utr=%s)", payment.invoice_id, target_tn, req.utr)
    return {
        "status": "success",
        "message": "UPI payment confirmed and settled successfully",
        "invoice_id": payment.invoice_id,
        "payment_id": payment.id,
    }


@router.post("/public/confirm-cash")
async def public_confirm_cash(
    req: PublicCashConfirmRequest,
    db: AsyncSession = Depends(get_db),
):
    """Allows buyer or merchant to mark an invoice as paid via Cash."""
    res = await db.execute(select(Invoice).where(Invoice.id == req.invoice_id))
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    invoice.status = "paid"
    invoice.payment_method = "cash"

    pay_res = await db.execute(
        select(Payment).where(Payment.invoice_id == invoice.id, Payment.status == "pending")
    )
    payment = pay_res.scalars().first()
    if payment:
        payment.status = "paid"
        payment.payment_method = "cash"
    else:
        payment = Payment(
            business_profile_id=invoice.business_profile_id,
            invoice_id=invoice.id,
            amount=invoice.grand_total,
            payment_method="cash",
            currency="inr",
            status="paid",
        )
        db.add(payment)

    await db.commit()
    logger.info("Invoice %s confirmed paid via Cash", invoice.id)
    return {"status": "success", "message": "Invoice marked as paid in cash", "invoice_id": invoice.id}


# ==========================================
# RAZORPAY OFFICIAL PAYMENT GATEWAY ENDPOINTS
# ==========================================


async def _create_razorpay_order_for_invoice(
    invoice: Invoice,
    db: AsyncSession,
    requested_amount: Optional[float] = None,
    currency: str = "INR",
    allow_amount_override: bool = False,
) -> RazorpayOrderResponse:
    if invoice.status == "paid":
        raise HTTPException(status_code=400, detail="This invoice has already been paid")

    grand_total = float(invoice.grand_total or 0.0)
    payable_amount = (
        float(requested_amount)
        if allow_amount_override and requested_amount is not None and requested_amount > 0
        else grand_total
    )
    if payable_amount < 1.0:
        raise HTTPException(
            status_code=400,
            detail="Minimum online payment amount via Razorpay is ₹1.00.",
        )

    receipt = f"inv_{invoice.invoice_number}"[:40]
    notes = {
        "invoice_id": str(invoice.id),
        "invoice_number": str(invoice.invoice_number),
        "business_profile_id": str(invoice.business_profile_id),
    }

    try:
        order_data = await asyncio.to_thread(
            create_order,
            payable_amount,
            receipt,
            currency,
            notes,
        )
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))
    except Exception as exc:
        logger.error(
            "Razorpay order creation failed for invoice %s: %s",
            invoice.id,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=502,
            detail=f"Razorpay order creation failed: {str(exc)}",
        )

    order_id = order_data.get("id")
    payment = Payment(
        business_profile_id=invoice.business_profile_id,
        invoice_id=invoice.id,
        amount=payable_amount,
        payment_method="razorpay",
        currency=(order_data.get("currency") or currency or "INR").lower(),
        razorpay_order_id=order_id,
        status="created",
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)

    business_name = (
        invoice.business_profile.business_name
        if getattr(invoice, "business_profile", None) and invoice.business_profile.business_name
        else "KrishiConnect"
    )
    customer = getattr(invoice, "customer", None)
    raw_phone = (customer.phone or "").strip() if customer and customer.phone else None
    prefill = RazorpayPrefill(
        name=customer.name if customer else None,
        email=customer.email if customer else None,
        contact=raw_phone,
    )

    return RazorpayOrderResponse(
        id=order_id,
        order_id=order_id,
        amount=int(order_data.get("amount", int(round(payable_amount * 100)))),
        amount_inr=round(payable_amount, 2),
        currency=(order_data.get("currency") or "INR").upper(),
        receipt=order_data.get("receipt") or receipt,
        status=order_data.get("status") or "created",
        key_id=(
            settings.RAZORPAY_KEY_ID.strip()
            if is_razorpay_configured()
            else "rzp_test_simulated"
        ),
        invoice_id=invoice.id,
        invoice_number=invoice.invoice_number,
        business_name=business_name,
        prefill=prefill,
        notes=notes,
        is_simulated=bool(order_data.get("is_simulated", False)),
    )


async def _verify_and_settle_razorpay_payment(
    req: PaymentVerify,
    db: AsyncSession,
    business_profile_id: Optional[str] = None,
) -> RazorpayVerifyResponse:
    query = select(Payment).where(Payment.razorpay_order_id == req.razorpay_order_id)
    if business_profile_id:
        query = query.where(Payment.business_profile_id == business_profile_id)
    res = await db.execute(query)
    payment = res.scalars().first()
    if not payment:
        raise HTTPException(status_code=404, detail="Razorpay payment order not found")

    if req.invoice_id and str(req.invoice_id) != str(payment.invoice_id):
        raise HTTPException(status_code=400, detail="Order does not match the specified invoice")

    if not verify_signature(
        req.razorpay_order_id,
        req.razorpay_payment_id,
        req.razorpay_signature,
    ):
        raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature")

    rp_method: Optional[str] = None
    rp_payment = await asyncio.to_thread(fetch_payment, req.razorpay_payment_id)
    if rp_payment:
        rp_order_id = rp_payment.get("order_id")
        if rp_order_id and rp_order_id != req.razorpay_order_id:
            raise HTTPException(status_code=400, detail="Payment order ID mismatch")
        rp_status = (rp_payment.get("status") or "").lower()
        if rp_status == "failed":
            payment.status = "failed"
            payment.razorpay_payment_id = req.razorpay_payment_id
            await db.commit()
            raise HTTPException(status_code=400, detail="Payment failed at Razorpay gateway")
        rp_method = rp_payment.get("method")

    payment.status = "paid"
    payment.payment_method = "razorpay"
    payment.razorpay_payment_id = req.razorpay_payment_id
    payment.razorpay_signature = req.razorpay_signature

    inv_res = await db.execute(select(Invoice).where(Invoice.id == payment.invoice_id))
    invoice = inv_res.scalars().first()
    if invoice:
        invoice.status = "paid"
        invoice.payment_method = "razorpay"

    await db.commit()
    return RazorpayVerifyResponse(
        success=True,
        status="paid",
        invoice_id=payment.invoice_id,
        payment_id=payment.id,
        razorpay_order_id=req.razorpay_order_id,
        razorpay_payment_id=req.razorpay_payment_id,
        amount=payment.amount,
        currency=(payment.currency or "INR").upper(),
        method=rp_method,
        message="Payment verified via Razorpay. Invoice marked as Paid.",
    )


@router.get("/razorpay/config", response_model=RazorpayConfigResponse)
async def get_razorpay_config():
    """Returns the public Razorpay Key ID and operating mode for frontend Checkout.js."""
    configured = is_razorpay_configured()
    return RazorpayConfigResponse(
        key_id=settings.RAZORPAY_KEY_ID.strip() if configured else "rzp_test_simulated",
        currency="INR",
        is_configured=configured,
        mode=get_razorpay_mode(),
    )


@router.post("/razorpay/create-order", response_model=RazorpayOrderResponse)
async def create_razorpay_order(
    req: RazorpayOrderCreateRequest,
    profile: BusinessProfile = Depends(get_current_business_profile),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Authenticated vendor endpoint: creates an official Razorpay Order for an invoice.
    """
    res = await db.execute(
        select(Invoice)
        .where(
            Invoice.id == str(req.invoice_id),
            Invoice.business_profile_id == profile.id,
        )
        .options(selectinload(Invoice.customer), selectinload(Invoice.business_profile))
    )
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    order_response = await _create_razorpay_order_for_invoice(
        invoice=invoice,
        db=db,
        requested_amount=req.amount,
        currency=req.currency,
        allow_amount_override=True,
    )
    await log_audit(
        "create_razorpay_order",
        current_user.id,
        profile.id,
        "payment",
        order_response.order_id,
        {"invoice_id": invoice.id, "amount_inr": order_response.amount_inr},
    )
    return order_response


@router.post("/public/razorpay/create-order", response_model=RazorpayOrderResponse)
async def create_public_razorpay_order(
    req: RazorpayOrderCreateRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Public buyer endpoint: creates an official Razorpay Order for an invoice on /pay/[id].
    Always uses authoritative server-side invoice grand_total.
    """
    res = await db.execute(
        select(Invoice)
        .where(Invoice.id == str(req.invoice_id))
        .options(selectinload(Invoice.customer), selectinload(Invoice.business_profile))
    )
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    return await _create_razorpay_order_for_invoice(
        invoice=invoice,
        db=db,
        currency=req.currency,
        allow_amount_override=False,
    )


@router.post("/razorpay/verify", response_model=RazorpayVerifyResponse)
async def verify_razorpay_payment(
    req: PaymentVerify,
    profile: BusinessProfile = Depends(get_current_business_profile),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Authenticated vendor endpoint: verifies Razorpay Checkout signature and settles invoice."""
    result = await _verify_and_settle_razorpay_payment(
        req=req,
        db=db,
        business_profile_id=profile.id,
    )
    await log_audit(
        "verify_razorpay_payment",
        current_user.id,
        profile.id,
        "payment",
        result.payment_id or req.razorpay_payment_id,
        {
            "status": "paid",
            "razorpay_order_id": req.razorpay_order_id,
            "razorpay_payment_id": req.razorpay_payment_id,
        },
    )
    return result


@router.post("/public/razorpay/verify", response_model=RazorpayVerifyResponse)
async def verify_public_razorpay_payment(
    req: PaymentVerify,
    db: AsyncSession = Depends(get_db),
):
    """Public buyer endpoint: cryptographically verifies Razorpay signature and settles invoice."""
    return await _verify_and_settle_razorpay_payment(req=req, db=db)


@router.post("/razorpay/webhook")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(None, alias="x-razorpay-signature"),
    db: AsyncSession = Depends(get_db),
):
    """
    Official Razorpay Webhook Handler:
    Verifies X-Razorpay-Signature (or authenticates via Razorpay API when webhook secret is unset)
    and updates Payment + Invoice records for payment.captured, order.paid, and payment.failed.
    """
    body_bytes = await request.body()
    body_str = body_bytes.decode("utf-8", errors="ignore")

    try:
        event = json.loads(body_str)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    webhook_secret_set = bool(
        (settings.RAZORPAY_WEBHOOK_SECRET or "").strip()
        and "your_webhook" not in settings.RAZORPAY_WEBHOOK_SECRET.lower()
    )
    if webhook_secret_set:
        if not verify_webhook_signature(body_str, x_razorpay_signature or ""):
            raise HTTPException(status_code=400, detail="Invalid Razorpay webhook signature")

    event_type = event.get("event", "")
    payload_obj = event.get("payload", {})
    payment_entity = payload_obj.get("payment", {}).get("entity", {})
    order_entity = payload_obj.get("order", {}).get("entity", {})

    order_id = payment_entity.get("order_id") or order_entity.get("id")
    payment_id = payment_entity.get("id")
    notes = payment_entity.get("notes") or order_entity.get("notes") or {}
    invoice_id = notes.get("invoice_id") if isinstance(notes, dict) else None

    if not webhook_secret_set and is_razorpay_configured():
        # Double-check with Razorpay REST API directly so unsigned requests cannot forge state
        verified_via_api = False
        if payment_id:
            rp_pay = await asyncio.to_thread(fetch_payment, payment_id)
            if rp_pay and rp_pay.get("id") == payment_id:
                rp_order_match = (not order_id) or (not rp_pay.get("order_id")) or (rp_pay.get("order_id") == order_id)
                if rp_order_match and event_type in ("payment.captured", "order.paid") and rp_pay.get("status") in ("captured", "authorized"):
                    verified_via_api = True
                elif rp_order_match and event_type == "payment.failed" and rp_pay.get("status") == "failed":
                    verified_via_api = True
        elif order_id:
            rp_ord = await asyncio.to_thread(fetch_order, order_id)
            if rp_ord and rp_ord.get("id") == order_id and rp_ord.get("status") == "paid":
                verified_via_api = True

        if not verified_via_api:
            raise HTTPException(status_code=400, detail="Could not authenticate Razorpay webhook event")

    logger.info("Received Razorpay webhook event: %s (order=%s, payment=%s)", event_type, order_id, payment_id)

    payment = None
    if order_id:
        res = await db.execute(select(Payment).where(Payment.razorpay_order_id == order_id))
        payment = res.scalars().first()

    if event_type in ("payment.captured", "order.paid"):
        if payment:
            payment.status = "paid"
            payment.payment_method = "razorpay"
            if payment_id:
                payment.razorpay_payment_id = payment_id
            invoice_id = payment.invoice_id

        if invoice_id:
            inv_res = await db.execute(select(Invoice).where(Invoice.id == invoice_id))
            invoice = inv_res.scalars().first()
            if invoice:
                invoice.status = "paid"
                invoice.payment_method = "razorpay"

        await db.commit()
    elif event_type == "payment.failed":
        if payment and payment.status != "paid":
            payment.status = "failed"
            if payment_id:
                payment.razorpay_payment_id = payment_id
            await db.commit()

    return {"status": "ok", "event": event_type}


@router.post("/create-order")
async def create_payment_order(
    req: PaymentCreateOrder,
    profile: BusinessProfile = Depends(get_current_business_profile),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Legacy Razorpay create-order endpoint preserved for backward compatibility."""
    res = await db.execute(
        select(Invoice)
        .where(Invoice.id == str(req.invoice_id), Invoice.business_profile_id == profile.id)
        .options(selectinload(Invoice.customer), selectinload(Invoice.business_profile))
    )
    invoice = res.scalars().first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    order_response = await _create_razorpay_order_for_invoice(
        invoice=invoice,
        db=db,
        requested_amount=req.amount,
        allow_amount_override=True,
    )
    await log_audit(
        "create_payment_order",
        current_user.id,
        profile.id,
        "payment",
        order_response.order_id,
        {"invoice_id": invoice.id},
    )
    return order_response.model_dump()


@router.post("/verify")
async def verify_payment(
    req: PaymentVerify,
    profile: BusinessProfile = Depends(get_current_business_profile),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Legacy Razorpay verify endpoint preserved for backward compatibility."""
    result = await _verify_and_settle_razorpay_payment(
        req=req,
        db=db,
        business_profile_id=profile.id,
    )
    await log_audit(
        "verify_payment",
        current_user.id,
        profile.id,
        "payment",
        result.payment_id or req.razorpay_payment_id,
        {"status": "paid"},
    )
    return {
        "status": "success",
        "success": True,
        "payment_status": result.status,
        "invoice_id": result.invoice_id,
        "payment_id": result.payment_id,
        "razorpay_order_id": result.razorpay_order_id,
        "razorpay_payment_id": result.razorpay_payment_id,
    }


@router.post("/webhook")
async def razorpay_legacy_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(None, alias="x-razorpay-signature"),
    db: AsyncSession = Depends(get_db),
):
    """Legacy Razorpay webhook alias."""
    return await razorpay_webhook(request=request, x_razorpay_signature=x_razorpay_signature, db=db)


@router.get("/invoice/{invoice_id}", response_model=List[PaymentResponse])
async def get_invoice_payments(
    invoice_id: str,
    profile: BusinessProfile = Depends(get_current_business_profile),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(Payment)
        .where(Payment.invoice_id == invoice_id, Payment.business_profile_id == profile.id)
        .order_by(desc(Payment.created_at))
    )
    return res.scalars().all()
