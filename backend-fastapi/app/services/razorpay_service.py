import logging
import uuid
from typing import Optional, Dict, Any
import razorpay
from app.core.config import settings

logger = logging.getLogger("krishiconnect.razorpay")

_PLACEHOLDER_MARKERS = ("your_key", "your_razorpay", "placeholder", "change_me")


def _is_non_placeholder(value: Optional[str]) -> bool:
    if not value or not value.strip():
        return False
    lowered = value.strip().lower()
    return not any(marker in lowered for marker in _PLACEHOLDER_MARKERS)


def is_razorpay_configured() -> bool:
    """Returns True when valid Razorpay Key ID and Key Secret are configured."""
    return _is_non_placeholder(settings.RAZORPAY_KEY_ID) and _is_non_placeholder(
        settings.RAZORPAY_KEY_SECRET
    )


def get_razorpay_mode() -> str:
    """Returns 'live', 'test', or 'unconfigured' based on RAZORPAY_KEY_ID prefix."""
    key_id = (settings.RAZORPAY_KEY_ID or "").strip()
    if not is_razorpay_configured():
        return "unconfigured"
    if key_id.startswith("rzp_live_"):
        return "live"
    if key_id.startswith("rzp_test_"):
        return "test"
    return "test"


def get_client() -> Optional[razorpay.Client]:
    """Returns an authenticated official Razorpay SDK client, or None if unconfigured."""
    if not is_razorpay_configured():
        return None
    return razorpay.Client(
        auth=(settings.RAZORPAY_KEY_ID.strip(), settings.RAZORPAY_KEY_SECRET.strip())
    )


def create_order(
    amount: float,
    receipt: str,
    currency: str = "INR",
    notes: Optional[Dict[str, Any]] = None,
    payment_capture: int = 1,
) -> Dict[str, Any]:
    """
    Creates an order using Razorpay's official Orders API (POST /v1/orders).
    Amount is accepted in major units (INR) and converted to paise (subunits).
    """
    amount_paise = int(round(float(amount) * 100))
    if amount_paise < 100:
        raise ValueError("Minimum Razorpay payment amount is ₹1.00 (100 paise).")

    safe_currency = (currency or "INR").strip().upper()
    # Razorpay strictly limits receipt to 40 characters
    safe_receipt = (receipt or f"rcpt_{uuid.uuid4().hex[:12]}").strip()[:40]

    clean_notes: Dict[str, str] = {}
    if notes:
        for k, v in list(notes.items())[:15]:
            if v is not None:
                clean_notes[str(k)[:64]] = str(v)[:256]

    client = get_client()
    if not client:
        logger.warning("Razorpay keys not configured; returning simulated test order.")
        return {
            "id": f"order_mock_{uuid.uuid4().hex[:14]}",
            "entity": "order",
            "amount": amount_paise,
            "amount_paid": 0,
            "amount_due": amount_paise,
            "currency": safe_currency,
            "receipt": safe_receipt,
            "status": "created",
            "notes": clean_notes,
            "is_simulated": True,
        }

    payload: Dict[str, Any] = {
        "amount": amount_paise,
        "currency": safe_currency,
        "receipt": safe_receipt,
        "payment_capture": payment_capture,
    }
    if clean_notes:
        payload["notes"] = clean_notes

    order = client.order.create(data=payload)
    if isinstance(order, dict):
        order.setdefault("is_simulated", False)
    return order


def verify_signature(order_id: str, payment_id: str, signature: str) -> bool:
    """
    Cryptographically verifies the Razorpay Checkout HMAC-SHA256 payment signature
    using the official SDK utility (`razorpay_order_id|razorpay_payment_id`).
    """
    if not order_id or not payment_id or not signature:
        return False

    client = get_client()
    if not client:
        # Fail closed unless this is explicitly a simulated order generated locally
        return order_id.startswith("order_mock_")

    try:
        client.utility.verify_payment_signature(
            {
                "razorpay_order_id": order_id,
                "razorpay_payment_id": payment_id,
                "razorpay_signature": signature,
            }
        )
        return True
    except Exception as exc:
        logger.warning(
            "Razorpay signature verification failed for order=%s payment=%s: %s",
            order_id,
            payment_id,
            exc,
        )
        return False


def fetch_payment(payment_id: str) -> Optional[Dict[str, Any]]:
    """Fetches payment details from Razorpay's official Payments API."""
    if not payment_id or payment_id.startswith("pay_mock_"):
        return None
    client = get_client()
    if not client:
        return None
    try:
        return client.payment.fetch(payment_id)
    except Exception as exc:
        logger.warning("Could not fetch Razorpay payment %s: %s", payment_id, exc)
        return None


def fetch_order(order_id: str) -> Optional[Dict[str, Any]]:
    """Fetches order details from Razorpay's official Orders API."""
    if not order_id or order_id.startswith("order_mock_"):
        return None
    client = get_client()
    if not client:
        return None
    try:
        return client.order.fetch(order_id)
    except Exception as exc:
        logger.warning("Could not fetch Razorpay order %s: %s", order_id, exc)
        return None


def verify_webhook_signature(body: str, signature: str) -> bool:
    """
    Verifies X-Razorpay-Signature webhook header against RAZORPAY_WEBHOOK_SECRET.
    """
    webhook_secret = (settings.RAZORPAY_WEBHOOK_SECRET or "").strip()
    if not _is_non_placeholder(webhook_secret) or not signature:
        return False

    client = get_client()
    if not client:
        return False

    try:
        client.utility.verify_webhook_signature(body, signature, webhook_secret)
        return True
    except Exception as exc:
        logger.warning("Razorpay webhook signature verification failed: %s", exc)
        return False
