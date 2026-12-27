import hashlib
import hmac
import json
import uuid
from datetime import date
from unittest.mock import patch

import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401 - register all SQLAlchemy tables on Base.metadata
from app.main import app
from app.core.config import settings
from app.core.database import Base, get_db
from app.models.user import User
from app.models.business_profile import BusinessProfile
from app.models.customer import Customer
from app.models.invoice import Invoice
from app.models.invoice_item import InvoiceItem
from app.models.payment import Payment


def sign_razorpay_payment(order_id: str, payment_id: str, secret: str) -> str:
    payload = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def sign_razorpay_webhook(body: str, webhook_secret: str) -> str:
    return hmac.new(
        webhook_secret.encode("utf-8"),
        body.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


@pytest_asyncio.fixture(scope="module")
async def rzp_env():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    session_factory = async_sessionmaker(
        engine, expire_on_commit=False, class_=AsyncSession
    )

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            yield client, session_factory
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()


async def _register_vendor_and_invoice(
    client: AsyncClient,
    session_factory,
    *,
    grand_total: float = 1250.50,
    invoice_number: str | None = None,
):
    email = f"rzp_{uuid.uuid4().hex[:8]}@krishiconnect.in"
    headers = {"X-Requested-With": "XMLHttpRequest"}
    reg = await client.post(
        "/api/v1/auth/register",
        headers=headers,
        json={
            "full_name": "Razorpay Test Farmer",
            "email": email,
            "password": "TestPassword@123",
            "phone": "9876543210",
            "role": "farmer",
            "business_name": "Krishi Razorpay Farms",
            "business_type": "farmer",
            "state": "Odisha",
            "district": "Khordha",
            "address": "Bhubaneswar Mandi Yard",
        },
    )
    assert reg.status_code in (200, 201), reg.text
    reg_data = reg.json()
    token = reg_data["access_token"]
    bp_id = reg_data["business_profile"]["id"]

    customer_id = str(uuid.uuid4())
    invoice_id = str(uuid.uuid4())
    inv_num = invoice_number or f"INV-RZP-{uuid.uuid4().hex[:6].upper()}"

    async with session_factory() as session:
        customer = Customer(
            id=customer_id,
            business_profile_id=bp_id,
            name="Mahesh Agro Buyers",
            email="mahesh@agrobuyers.in",
            phone="9123456789",
            address="Cuttack APMC",
        )
        invoice = Invoice(
            id=invoice_id,
            business_profile_id=bp_id,
            customer_id=customer_id,
            invoice_number=inv_num,
            date=date.today(),
            due_date=date.today(),
            subtotal=grand_total,
            gst_total=0.0,
            grand_total=grand_total,
            status="unpaid",
            payment_method="razorpay",
        )
        item = InvoiceItem(
            invoice_id=invoice_id,
            description="Organic Paddy - Grade A",
            quantity=1,
            unit_price=grand_total,
            gst_rate=0,
        )
        session.add(customer)
        await session.flush()
        session.add(invoice)
        await session.flush()
        session.add(item)
        await session.commit()

    return {
        "token": token,
        "auth_headers": {**headers, "Authorization": f"Bearer {token}"},
        "bp_id": bp_id,
        "customer_id": customer_id,
        "invoice_id": invoice_id,
        "invoice_number": inv_num,
    }


@pytest.mark.asyncio
async def test_razorpay_config_endpoint(rzp_env):
    client, _ = rzp_env
    res = await client.get("/api/v1/payments/razorpay/config")
    assert res.status_code == 200
    data = res.json()
    assert data["key_id"] == settings.RAZORPAY_KEY_ID
    assert data["key_id"].startswith("rzp_test_")
    assert data["currency"] == "INR"
    assert data["is_configured"] is True
    assert data["mode"] == "test"


@pytest.mark.asyncio
async def test_razorpay_public_order_and_signature_verification(rzp_env):
    client, session_factory = rzp_env
    ctx = await _register_vendor_and_invoice(client, session_factory, grand_total=450.75)

    # 1. Create real Razorpay test order via official Razorpay API
    create_res = await client.post(
        "/api/v1/payments/public/razorpay/create-order",
        json={"invoice_id": ctx["invoice_id"]},
    )
    assert create_res.status_code == 200, create_res.text
    order = create_res.json()
    assert order["order_id"].startswith("order_")
    assert order["id"] == order["order_id"]
    assert order["amount"] == 45075  # paise
    assert order["amount_inr"] == 450.75
    assert order["currency"] == "INR"
    assert order["key_id"] == settings.RAZORPAY_KEY_ID
    assert order["is_simulated"] is False
    assert order["prefill"]["name"] == "Mahesh Agro Buyers"
    assert order["prefill"]["email"] == "mahesh@agrobuyers.in"
    assert order["prefill"]["contact"] == "9123456789"

    # 2. Tampered signature must fail closed (HTTP 400)
    fake_pay_id = f"pay_{uuid.uuid4().hex[:14]}"
    bad_verify = await client.post(
        "/api/v1/payments/public/razorpay/verify",
        json={
            "razorpay_order_id": order["order_id"],
            "razorpay_payment_id": fake_pay_id,
            "razorpay_signature": "forged_signature_123",
            "invoice_id": ctx["invoice_id"],
        },
    )
    assert bad_verify.status_code == 400

    # 3. Valid HMAC-SHA256 signature must verify and settle the invoice
    valid_sig = sign_razorpay_payment(
        order["order_id"], fake_pay_id, settings.RAZORPAY_KEY_SECRET
    )
    with patch(
        "app.api.routes.payments.fetch_payment",
        return_value={
            "id": fake_pay_id,
            "order_id": order["order_id"],
            "status": "captured",
            "method": "upi",
        },
    ):
        good_verify = await client.post(
            "/api/v1/payments/public/razorpay/verify",
            json={
                "razorpay_order_id": order["order_id"],
                "razorpay_payment_id": fake_pay_id,
                "razorpay_signature": valid_sig,
                "invoice_id": ctx["invoice_id"],
            },
        )
    assert good_verify.status_code == 200, good_verify.text
    verify_data = good_verify.json()
    assert verify_data["success"] is True
    assert verify_data["status"] == "paid"
    assert verify_data["method"] == "upi"

    # 4. Invoice is now paid; duplicate order creation must be blocked
    inv_after = await client.get(f"/api/v1/invoices/public/{ctx['invoice_id']}")
    assert inv_after.status_code == 200
    assert inv_after.json()["status"] == "paid"
    assert inv_after.json()["payment_method"] == "razorpay"

    dup_order = await client.post(
        "/api/v1/payments/public/razorpay/create-order",
        json={"invoice_id": ctx["invoice_id"]},
    )
    assert dup_order.status_code == 400


@pytest.mark.asyncio
async def test_razorpay_authenticated_and_legacy_endpoints(rzp_env):
    client, session_factory = rzp_env
    ctx = await _register_vendor_and_invoice(client, session_factory, grand_total=1200.0)

    # Authenticated create-order
    create_res = await client.post(
        "/api/v1/payments/razorpay/create-order",
        headers=ctx["auth_headers"],
        json={"invoice_id": ctx["invoice_id"]},
    )
    assert create_res.status_code == 200, create_res.text
    order = create_res.json()
    assert order["order_id"].startswith("order_")
    assert order["amount"] == 120000

    # Authenticated verify via legacy /verify alias
    pay_id = f"pay_{uuid.uuid4().hex[:14]}"
    sig = sign_razorpay_payment(order["order_id"], pay_id, settings.RAZORPAY_KEY_SECRET)
    with patch("app.api.routes.payments.fetch_payment", return_value=None):
        verify_res = await client.post(
            "/api/v1/payments/verify",
            headers=ctx["auth_headers"],
            json={
                "razorpay_order_id": order["order_id"],
                "razorpay_payment_id": pay_id,
                "razorpay_signature": sig,
                "invoice_id": ctx["invoice_id"],
            },
        )
    assert verify_res.status_code == 200, verify_res.text
    vdata = verify_res.json()
    assert vdata["status"] == "success"
    assert vdata["success"] is True

    # Confirm invoice payments listing includes the settled payment
    list_res = await client.get(
        f"/api/v1/payments/invoice/{ctx['invoice_id']}",
        headers=ctx["auth_headers"],
    )
    assert list_res.status_code == 200
    payments = list_res.json()
    assert len(payments) == 1
    assert payments[0]["status"] == "paid"
    assert payments[0]["payment_method"] == "razorpay"
    assert payments[0]["razorpay_order_id"] == order["order_id"]


@pytest.mark.asyncio
async def test_razorpay_minimum_amount_rejected(rzp_env):
    client, session_factory = rzp_env
    ctx = await _register_vendor_and_invoice(client, session_factory, grand_total=0.50)

    res = await client.post(
        "/api/v1/payments/public/razorpay/create-order",
        json={"invoice_id": ctx["invoice_id"]},
    )
    assert res.status_code == 400
    assert "1.00" in res.json()["detail"]


@pytest.mark.asyncio
async def test_razorpay_webhook_signature_and_settlement(rzp_env, monkeypatch):
    client, session_factory = rzp_env
    ctx = await _register_vendor_and_invoice(client, session_factory, grand_total=890.0)

    create_res = await client.post(
        "/api/v1/payments/public/razorpay/create-order",
        json={"invoice_id": ctx["invoice_id"]},
    )
    assert create_res.status_code == 200
    order_id = create_res.json()["order_id"]
    pay_id = f"pay_{uuid.uuid4().hex[:14]}"

    webhook_secret = "whsec_krishiconnect_test_secret"
    monkeypatch.setattr(settings, "RAZORPAY_WEBHOOK_SECRET", webhook_secret)

    payload = json.dumps(
        {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": pay_id,
                        "order_id": order_id,
                        "status": "captured",
                        "notes": {"invoice_id": ctx["invoice_id"]},
                    }
                }
            },
        }
    )

    # Invalid webhook signature rejected
    bad_wh = await client.post(
        "/api/v1/payments/razorpay/webhook",
        content=payload,
        headers={
            "Content-Type": "application/json",
            "X-Razorpay-Signature": "bad_sig",
        },
    )
    assert bad_wh.status_code == 400

    # Valid webhook signature settles invoice
    good_sig = sign_razorpay_webhook(payload, webhook_secret)
    good_wh = await client.post(
        "/api/v1/payments/razorpay/webhook",
        content=payload,
        headers={
            "Content-Type": "application/json",
            "X-Razorpay-Signature": good_sig,
        },
    )
    assert good_wh.status_code == 200, good_wh.text
    assert good_wh.json()["status"] == "ok"

    async with session_factory() as session:
        inv_res = await session.execute(
            select(Invoice).where(Invoice.id == ctx["invoice_id"])
        )
        inv = inv_res.scalars().first()
        assert inv is not None
        assert inv.status == "paid"
        assert inv.payment_method == "razorpay"

        pay_res = await session.execute(
            select(Payment).where(Payment.razorpay_order_id == order_id)
        )
        pay = pay_res.scalars().first()
        assert pay is not None
        assert pay.status == "paid"
        assert pay.razorpay_payment_id == pay_id
