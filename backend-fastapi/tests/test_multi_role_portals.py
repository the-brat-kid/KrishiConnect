import pytest
import pytest_asyncio
from unittest.mock import patch
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401 - register all SQLAlchemy tables on Base.metadata
from app.main import app
from app.core.database import Base, get_db
from app.services.aadhaar_kyc_service import verify_verhoeff_checksum


VALID_PNG = b"\x89PNG\r\n\x1a\n" + (b"\x00" * 240)
VALID_JPEG = b"\xff\xd8\xff\xe0" + (b"\x00" * 240)
FAKE_EXE = b"MZ\x90\x00" + (b"\x00" * 240)


def make_verhoeff_aadhaar(prefix11: str) -> str:
    """Compute a valid 12-digit Verhoeff Aadhaar number from an 11-digit numeric prefix."""
    for d in "0123456789":
        cand = prefix11 + d
        if verify_verhoeff_checksum(cand):
            return cand
    raise AssertionError("Failed to compute Verhoeff check digit")


async def register_and_onboard(
    client: AsyncClient,
    *,
    email: str,
    password: str,
    full_name: str,
    role: str,
    phone: str,
    business_name: str,
    state: str = "Odisha",
    district: str = "Khordha",
) -> str:
    headers = {"X-Requested-With": "XMLHttpRequest"}
    reg = await client.post(
        "/api/v1/auth/register",
        headers=headers,
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "phone": phone,
            "role": role,
            "business_name": business_name,
            "business_type": role,
            "state": state,
            "district": district,
            "address": f"{district} Mandi Gate",
        },
    )
    assert reg.status_code in (200, 201), reg.text
    token = reg.json()["access_token"]
    assert reg.json()["user"]["kyc_status"] == "PENDING"
    assert reg.json()["user"]["role"] == role
    return token


@pytest_asyncio.fixture(scope="module")
async def portal_client():
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()


@pytest.mark.asyncio
async def test_google_login_requires_onboarding_and_kyc(portal_client: AsyncClient):
    headers = {"X-Requested-With": "XMLHttpRequest"}

    with patch(
        "app.api.routes.auth._fetch_google_user_info",
        return_value={"email": "new.google.buyer@krishiconnect.in", "name": "Priya Buyer"},
    ):
        resp = await portal_client.post(
            "/api/v1/auth/google",
            headers=headers,
            json={"access_token": "mock_google_access_token"},
        )

    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["user"]["role"] == "pending"
    assert data["user"]["onboarding_completed"] is False
    assert data["user"]["kyc_status"] == "PENDING"

    google_token = data["access_token"]

    # Complete onboarding profile and role selection
    onboard = await portal_client.post(
        "/api/v1/auth/onboarding",
        headers={**headers, "Authorization": f"Bearer {google_token}"},
        json={
            "role": "fno_buyer",
            "full_name": "Priya Deshmukh",
            "phone": "9811223344",
            "business_name": "Sahyadri Agri Futures Pvt Ltd",
            "state": "Maharashtra",
            "district": "Nashik",
            "address": "Lasalgaon Yard",
        },
    )
    assert onboard.status_code == 200, onboard.text
    ob_user = onboard.json()["user"]
    assert ob_user["role"] == "fno_buyer"
    assert ob_user["onboarding_completed"] is True
    # Still unverified until PAN or Aadhaar is verified!
    assert ob_user["kyc_status"] == "PENDING"


@pytest.mark.asyncio
async def test_kyc_gates_and_pan_aadhaar_verification(portal_client: AsyncClient):
    headers = {"X-Requested-With": "XMLHttpRequest"}

    buyer_token = await register_and_onboard(
        portal_client,
        email="kyc.buyer@krishiconnect.in",
        password="Password123!",
        full_name="Rajiv Trader",
        role="fno_buyer",
        phone="9820011001",
        business_name="Malwa Grains F&O",
        state="Madhya Pradesh",
        district="Indore",
    )

    # Unverified F&O Buyer must be blocked (403 KYC_REQUIRED) before creating demand
    blocked = await portal_client.post(
        "/api/v1/marketplace/demands",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        json={
            "crop_name": "Sharbati Wheat",
            "category": "Grains & Cereals",
            "state": "Madhya Pradesh",
            "district": "Indore",
            "mandi_location": "Choithram Mandi",
            "quantity_quintals": 250,
            "target_price_per_quintal": 3100,
        },
    )
    assert blocked.status_code == 403, blocked.text
    detail = blocked.json()["detail"]
    assert isinstance(detail, dict) and detail["code"] == "KYC_REQUIRED"

    # Fake executable upload rejected
    bad_file = await portal_client.post(
        "/api/v1/kyc/pan/verify",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        data={"pan_number": "ABCPK1234F", "full_name": "Rajiv Trader", "dob": "1990-05-12"},
        files={"file": ("evil.pdf", FAKE_EXE, "application/pdf")},
    )
    assert bad_file.status_code == 400

    # Valid PAN + JPEG magic bytes verifies user
    pan_ok = await portal_client.post(
        "/api/v1/kyc/pan/verify",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        data={"pan_number": "ABCPK1234F", "full_name": "Rajiv Trader", "dob": "1990-05-12"},
        files={"file": ("pan.jpg", VALID_JPEG, "image/jpeg")},
    )
    assert pan_ok.status_code == 200, pan_ok.text
    assert pan_ok.json()["status"] == "VERIFIED"
    assert pan_ok.json()["kyc_method"] == "PAN"

    # Aadhaar Verhoeff rejection test for farmer
    farmer_token = await register_and_onboard(
        portal_client,
        email="kyc.farmer@krishiconnect.in",
        password="Password123!",
        full_name="Mahesh Patra",
        role="farmer",
        phone="9437011002",
        business_name="Patra Organic Farm",
        state="Odisha",
        district="Bargarh",
    )

    valid_aadhaar = make_verhoeff_aadhaar("23456789012")
    wrong_digit = str((int(valid_aadhaar[-1]) + 1) % 10)
    bad_aadhaar = valid_aadhaar[:-1] + wrong_digit

    aadhaar_fail = await portal_client.post(
        "/api/v1/kyc/aadhaar/verify-document",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        data={
            "aadhaar_number": bad_aadhaar,
            "full_name": "Mahesh Patra",
            "dob": "1985-04-02",
            "pincode": "768028",
        },
        files={"file": ("aadhaar.png", VALID_PNG, "image/png")},
    )
    assert aadhaar_fail.status_code == 400, aadhaar_fail.text

    aadhaar_ok = await portal_client.post(
        "/api/v1/kyc/aadhaar/verify-document",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        data={
            "aadhaar_number": valid_aadhaar,
            "full_name": "Mahesh Patra",
            "dob": "1985-04-02",
            "pincode": "768028",
        },
        files={"file": ("aadhaar.png", VALID_PNG, "image/png")},
    )
    assert aadhaar_ok.status_code == 200, aadhaar_ok.text
    assert aadhaar_ok.json()["status"] == "VERIFIED"
    assert aadhaar_ok.json()["kyc_method"] == "AADHAAR_DOC"

    kyc_status = await portal_client.get(
        "/api/v1/kyc/status",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
    )
    assert kyc_status.status_code == 200
    assert kyc_status.json()["is_verified"] is True


@pytest.mark.asyncio
async def test_fno_buyer_and_farmer_cross_role_bidding_flow(portal_client: AsyncClient):
    headers = {"X-Requested-With": "XMLHttpRequest"}

    buyer_token = await register_and_onboard(
        portal_client,
        email="flow.buyer@krishiconnect.in",
        password="Password123!",
        full_name="Anand F&O Procurement",
        role="fno_buyer",
        phone="9811155501",
        business_name="Narmada Agro F&O",
        state="Madhya Pradesh",
        district="Ujjain",
    )
    farmer_token = await register_and_onboard(
        portal_client,
        email="flow.farmer@krishiconnect.in",
        password="Password123!",
        full_name="Ramesh Swain",
        role="farmer",
        phone="9437255502",
        business_name="Swain Green Acre",
        state="Odisha",
        district="Khordha",
    )

    # Verify both users via PAN & Aadhaar
    await portal_client.post(
        "/api/v1/kyc/pan/verify",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        data={"pan_number": "AAACA7788K", "full_name": "Anand F&O Procurement", "dob": "1988-01-15"},
        files={"file": ("pan.png", VALID_PNG, "image/png")},
    )
    farmer_aadhaar = make_verhoeff_aadhaar("34567890123")
    await portal_client.post(
        "/api/v1/kyc/aadhaar/verify-document",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        data={
            "aadhaar_number": farmer_aadhaar,
            "full_name": "Ramesh Swain",
            "dob": "1982-08-19",
            "pincode": "751003",
        },
        files={"file": ("aadhaar.jpg", VALID_JPEG, "image/jpeg")},
    )

    # 1. Buyer creates location-based RFQ demand
    demand_res = await portal_client.post(
        "/api/v1/marketplace/demands",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        json={
            "crop_name": "Golden Soya Bean",
            "category": "Oilseeds",
            "state": "Madhya Pradesh",
            "district": "Ujjain",
            "mandi_location": "Ujjain Krishi Upaj Mandi",
            "quantity_quintals": 400,
            "target_price_per_quintal": 4650,
            "quality_grade": "FAQ Clean < 12%",
        },
    )
    assert demand_res.status_code == 201, demand_res.text
    demand_id = demand_res.json()["id"]

    # Buyer can see location-demand intelligence containing Ujjain Golden Soya Bean
    loc_res = await portal_client.get(
        "/api/v1/marketplace/location-demands?state=Madhya%20Pradesh",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
    )
    assert loc_res.status_code == 200
    assert any(
        row["crop_name"] == "Golden Soya Bean" and row["district"] == "Ujjain"
        for row in loc_res.json()["locations"]
    )

    # 2. Farmer posts a harvest lot
    lot_res = await portal_client.post(
        "/api/v1/marketplace/lots",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={
            "crop_name": "Swarna Paddy Grade A",
            "category": "Grains & Cereals",
            "state": "Odisha",
            "district": "Khordha",
            "location": "Jatni Mandi Belt",
            "quantity_quintals": 120,
            "min_bid_price_per_quintal": 2350,
            "quality_grade": "Grade-A",
        },
    )
    assert lot_res.status_code == 201, lot_res.text
    lot_id = lot_res.json()["id"]

    # Buyer sees verified farmer in /farmers directory
    farmers_res = await portal_client.get(
        "/api/v1/marketplace/farmers",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
    )
    assert farmers_res.status_code == 200
    ramesh = next((f for f in farmers_res.json() if f["full_name"] == "Ramesh Swain"), None)
    assert ramesh is not None
    assert ramesh["is_verified"] is True

    # 3. Buyer bids on Farmer's harvest lot -> Farmer accepts -> Lot awarded
    buyer_bid = await portal_client.post(
        "/api/v1/marketplace/bids",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        json={
            "target_type": "harvest_lot",
            "lot_id": lot_id,
            "bid_price_per_quintal": 2480,
            "quantity_quintals": 120,
            "message": "Immediate payment via NEFT at Jatni gate.",
        },
    )
    assert buyer_bid.status_code == 201, buyer_bid.text
    lot_bid_id = buyer_bid.json()["id"]

    accept_lot_bid = await portal_client.patch(
        f"/api/v1/marketplace/bids/{lot_bid_id}/status",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={"status": "accepted"},
    )
    assert accept_lot_bid.status_code == 200, accept_lot_bid.text
    assert accept_lot_bid.json()["status"] == "accepted"

    # 4. Farmer counter-bids on Buyer's demand -> Buyer accepts
    farmer_bid = await portal_client.post(
        "/api/v1/marketplace/bids",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={
            "target_type": "buyer_demand",
            "demand_id": demand_id,
            "bid_price_per_quintal": 4600,
            "quantity_quintals": 150,
            "message": "Can supply 150 qtl within 5 days.",
        },
    )
    assert farmer_bid.status_code == 201, farmer_bid.text
    demand_bid_id = farmer_bid.json()["id"]

    accept_demand_bid = await portal_client.patch(
        f"/api/v1/marketplace/bids/{demand_bid_id}/status",
        headers={**headers, "Authorization": f"Bearer {buyer_token}"},
        json={"status": "accepted"},
    )
    assert accept_demand_bid.status_code == 200, accept_demand_bid.text
    assert accept_demand_bid.json()["status"] == "accepted"


@pytest.mark.asyncio
async def test_equipment_renter_transporter_cold_storage_and_soil_lab_flows(portal_client: AsyncClient):
    headers = {"X-Requested-With": "XMLHttpRequest"}

    # Register Renter, Soil Lab Owner, Transporter, Cold Storage Operator, and Farmer
    renter_token = await register_and_onboard(
        portal_client,
        email="flow.renter@krishiconnect.in",
        password="Password123!",
        full_name="Bikram Machinery",
        role="equipment_renter",
        phone="9437881101",
        business_name="Odisha Tractor Hub",
        state="Odisha",
        district="Cuttack",
    )
    soil_token = await register_and_onboard(
        portal_client,
        email="flow.soillab@krishiconnect.in",
        password="Password123!",
        full_name="Dr. Sunita Soil Clinic",
        role="soil_lab",
        phone="9437881102",
        business_name="Mahanadi Agro Soil Lab",
        state="Odisha",
        district="Cuttack",
    )
    transporter_token = await register_and_onboard(
        portal_client,
        email="flow.transport@krishiconnect.in",
        password="Password123!",
        full_name="Harjeet Logistics",
        role="transporter",
        phone="9814081103",
        business_name="Kisan Express Carriers",
        state="Punjab",
        district="Ludhiana",
    )
    cold_token = await register_and_onboard(
        portal_client,
        email="flow.cold@krishiconnect.in",
        password="Password123!",
        full_name="Sanjeev Cold Chain",
        role="cold_storage",
        phone="9822081104",
        business_name="Deccan Freeze Vault",
        state="Maharashtra",
        district="Nashik",
    )
    farmer_token = await register_and_onboard(
        portal_client,
        email="flow.farmer2@krishiconnect.in",
        password="Password123!",
        full_name="Kishore Panda",
        role="farmer",
        phone="9437081105",
        business_name="Panda Farm",
        state="Odisha",
        district="Cuttack",
    )

    # KYC gate blocks unverified renter & soil lab
    unverified_eq = await portal_client.post(
        "/api/v1/equipment",
        headers={**headers, "Authorization": f"Bearer {renter_token}"},
        json={
            "name": "John Deere 5050D 50HP",
            "brand": "John Deere",
            "model": "5050D",
            "category": "tractors",
            "price_per_hour": 850,
            "location": "Tangi Bypass",
            "district": "Cuttack",
            "state": "Odisha",
        },
    )
    assert unverified_eq.status_code == 403

    unverified_lab = await portal_client.post(
        "/api/v1/soil-health/labs",
        headers={**headers, "Authorization": f"Bearer {soil_token}"},
        json={
            "name": "Mahanadi Agro Soil Lab",
            "district": "Cuttack",
            "location": "Link Road Agro Complex",
            "state": "Odisha",
            "contact_phone": "9437881102",
            "base_fee": 250,
        },
    )
    assert unverified_lab.status_code == 403

    # Verify all service providers via PAN
    for idx, (tok, name, pan) in enumerate(
        [
            (renter_token, "Bikram Machinery", "BBBCP1111A"),
            (soil_token, "Dr. Sunita Soil Clinic", "CCCPP2222B"),
            (transporter_token, "Harjeet Logistics", "DDDPF3333C"),
            (cold_token, "Sanjeev Cold Chain", "EEEPD4444D"),
        ],
        start=1,
    ):
        # ensure 4th letter is valid PAN entity code ('P' or 'C' or 'F')
        fixed_pan = pan[:3] + "P" + pan[4:]
        vr = await portal_client.post(
            "/api/v1/kyc/pan/verify",
            headers={**headers, "Authorization": f"Bearer {tok}"},
            data={"pan_number": fixed_pan, "full_name": name, "dob": "1986-03-10"},
            files={"file": (f"pan{idx}.png", VALID_PNG, "image/png")},
        )
        assert vr.status_code == 200, vr.text

    # 1. Renter registers tractor -> Farmer books -> Renter accepts, dispatches, completes
    eq_res = await portal_client.post(
        "/api/v1/equipment",
        headers={**headers, "Authorization": f"Bearer {renter_token}"},
        json={
            "name": "John Deere 5050D 50HP",
            "brand": "John Deere",
            "model": "5050D",
            "category": "tractors",
            "price_per_hour": 850,
            "location": "Tangi Bypass",
            "district": "Cuttack",
            "state": "Odisha",
        },
    )
    assert eq_res.status_code == 201, eq_res.text
    eq_id = eq_res.json()["id"]

    book_eq = await portal_client.post(
        f"/api/v1/equipment/{eq_id}/book",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={
            "farmer_name": "Kishore Panda",
            "farmer_phone": "9437081105",
            "village": "Salipur",
            "district": "Cuttack",
            "pricing_unit": "hour",
            "duration_units": 5,
            "booking_date": "2027-01-05",
            "needs_operator": True,
        },
    )
    assert book_eq.status_code == 201, book_eq.text
    eq_booking_id = book_eq.json()["id"]
    assert book_eq.json()["total_amount"] == 4250.0

    incoming = await portal_client.get(
        "/api/v1/equipment/bookings/incoming",
        headers={**headers, "Authorization": f"Bearer {renter_token}"},
    )
    assert incoming.status_code == 200
    assert any(b["id"] == eq_booking_id for b in incoming.json())

    disp = await portal_client.patch(
        f"/api/v1/equipment/bookings/{eq_booking_id}/status",
        headers={**headers, "Authorization": f"Bearer {renter_token}"},
        json={"status": "dispatched"},
    )
    assert disp.status_code == 200
    assert disp.json()["status"] == "dispatched"

    # Confirm machinery availability flipped to False while dispatched
    eq_list = await portal_client.get("/api/v1/equipment")
    mine_eq = next(i for i in eq_list.json() if i["id"] == eq_id)
    assert mine_eq["is_available"] is False

    comp = await portal_client.patch(
        f"/api/v1/equipment/bookings/{eq_booking_id}/status",
        headers={**headers, "Authorization": f"Bearer {renter_token}"},
        json={"status": "completed"},
    )
    assert comp.status_code == 200
    assert comp.json()["status"] == "completed"

    # 2. Soil Lab registers shop -> Farmer books -> Lab submits report
    lab_res = await portal_client.post(
        "/api/v1/soil-health/labs",
        headers={**headers, "Authorization": f"Bearer {soil_token}"},
        json={
            "name": "Mahanadi Agro Soil Lab",
            "district": "Cuttack",
            "location": "Link Road Agro Complex",
            "state": "Odisha",
            "contact_phone": "9437881102",
            "base_fee": 250,
        },
    )
    assert lab_res.status_code == 201, lab_res.text
    lab_id = lab_res.json()["id"]

    apt_res = await portal_client.post(
        "/api/v1/soil-health/appointments",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={
            "lab_id": lab_id,
            "farmer_name": "Kishore Panda",
            "farmer_phone": "9437081105",
            "farm_district": "Cuttack",
            "village_or_area": "Salipur",
            "farm_size_acres": 3.5,
            "crop_planned": "Paddy",
            "soil_type": "Alluvial",
            "test_package": "12-Parameter Complete Health Card",
            "appointment_mode": "Doorstep Pickup",
            "appointment_date": "2027-01-06T09:00:00",
            "time_slot": "09:00 AM - 12:00 PM",
            "total_amount": 250,
        },
    )
    assert apt_res.status_code == 201, apt_res.text
    apt_id = apt_res.json()["id"]

    rep_res = await portal_client.patch(
        f"/api/v1/soil-health/appointments/{apt_id}/report",
        headers={**headers, "Authorization": f"Bearer {soil_token}"},
        json={
            "status": "report_ready",
            "ph_result": "6.5 Neutral",
            "npk_result": "N: Low, P: Medium, K: High",
            "report_summary": "Apply 40 kg/acre Urea split dose + 15 kg Zinc Sulphate.",
        },
    )
    assert rep_res.status_code == 200, rep_res.text
    assert rep_res.json()["ph_result"] == "6.5 Neutral"
    assert rep_res.json()["status"] == "report_ready"

    # 3. Transporter registers truck -> Farmer books -> Transporter accepts
    veh_res = await portal_client.post(
        "/api/v1/transport/vehicles",
        headers={**headers, "Authorization": f"Bearer {transporter_token}"},
        json={
            "vehicle_name": "BharatBenz 19ft Reefer",
            "vehicle_type": "reefer-cold",
            "registration_number": "PB10XX9901",
            "capacity_mt": 9.5,
            "base_location": "Khanna Mandi Gate",
            "district": "Ludhiana",
            "state": "Punjab",
            "operating_corridors": "Punjab - Delhi Azadpur",
            "rate_per_km": 62,
            "base_fare": 5000,
            "is_reefer": True,
        },
    )
    assert veh_res.status_code == 201, veh_res.text
    veh_id = veh_res.json()["id"]

    tbook = await portal_client.post(
        "/api/v1/transport/bookings",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={
            "vehicle_id": veh_id,
            "requester_name": "Kishore Panda",
            "requester_phone": "9437081105",
            "origin": "Cuttack, Odisha",
            "destination": "Kolkata APMC",
            "commodity": "Fresh Vegetables",
            "weight_mt": 5.0,
            "distance_km": 420.0,
            "pickup_date": "2027-01-08",
        },
    )
    assert tbook.status_code == 201, tbook.text
    tb_id = tbook.json()["id"]

    tupd = await portal_client.patch(
        f"/api/v1/transport/bookings/{tb_id}/status",
        headers={**headers, "Authorization": f"Bearer {transporter_token}"},
        json={"status": "accepted"},
    )
    assert tupd.status_code == 200
    assert tupd.json()["status"] == "accepted"

    # 4. Cold storage operator registers vault -> Farmer books -> Operator sees booking
    fac_res = await portal_client.post(
        "/api/v1/cold-storage/facilities",
        headers={**headers, "Authorization": f"Bearer {cold_token}"},
        json={
            "name": "Deccan Freeze Vault Unit-2",
            "location": "Pimpalgaon Onion Park",
            "district": "Nashik",
            "state": "Maharashtra",
            "total_capacity_quintals": 12000,
            "available_capacity_quintals": 10000,
            "daily_rate_per_quintal": 2.5,
            "suitable_crops": ["Onion", "Tomato"],
            "contact_phone": "+91 98220 81104",
        },
    )
    assert fac_res.status_code == 201, fac_res.text
    fac_id = fac_res.json()["id"]

    cbook = await portal_client.post(
        f"/api/v1/cold-storage/facilities/{fac_id}/book",
        headers={**headers, "Authorization": f"Bearer {farmer_token}"},
        json={
            "facility_id": fac_id,
            "crop_name": "Onion",
            "quantity_quintals": 100,
            "start_date": "2027-01-10T00:00:00",
            "end_date": "2027-02-09T00:00:00",
            "farmer_name": "Kishore Panda",
            "farmer_phone": "9437081105",
        },
    )
    assert cbook.status_code == 201, cbook.text
    cb_id = cbook.json()["id"]

    op_cbooks = await portal_client.get(
        "/api/v1/cold-storage/operator/bookings",
        headers={**headers, "Authorization": f"Bearer {cold_token}"},
    )
    assert op_cbooks.status_code == 200
    assert any(b["id"] == cb_id for b in op_cbooks.json())


@pytest.mark.asyncio
async def test_role_switching_in_settings_login_and_soil_lab_update(portal_client: AsyncClient):
    headers = {"X-Requested-With": "XMLHttpRequest"}

    # Start as farmer
    token = await register_and_onboard(
        portal_client,
        email="switcher@krishiconnect.in",
        password="Password123!",
        full_name="Switch User",
        role="farmer",
        phone="9437990011",
        business_name="Green Fields",
        state="Odisha",
        district="Khordha",
    )

    # 1. Updating business_type via Settings PUT /business-profile syncs user.role -> soil_lab
    upd = await portal_client.put(
        "/api/v1/business-profile",
        headers={**headers, "Authorization": f"Bearer {token}"},
        json={"business_type": "soil_lab", "business_name": "Kalinga Soil Lab & Clinic"},
    )
    assert upd.status_code == 200, upd.text
    me = await portal_client.get(
        "/api/v1/auth/me",
        headers={**headers, "Authorization": f"Bearer {token}"},
    )
    assert me.status_code == 200
    assert me.json()["user"]["role"] == "soil_lab"

    # Verify PAN so user can register and update their soil lab
    pan = await portal_client.post(
        "/api/v1/kyc/pan/verify",
        headers={**headers, "Authorization": f"Bearer {token}"},
        data={"pan_number": "SSWPK9988M", "full_name": "Switch User", "dob": "1991-02-02"},
        files={"file": ("pan.jpg", VALID_JPEG, "image/jpeg")},
    )
    assert pan.status_code == 200, pan.text

    lab = await portal_client.post(
        "/api/v1/soil-health/labs",
        headers={**headers, "Authorization": f"Bearer {token}"},
        json={
            "name": "Initial Soil Shop",
            "district": "Khordha",
            "location": "Rasulgarh Industrial Area",
            "state": "Odisha",
            "contact_phone": "9437990011",
            "base_fee": 199,
        },
    )
    assert lab.status_code == 201, lab.text
    lab_id = lab.json()["id"]

    # 2. Update registered soil lab via PATCH /soil-health/labs/{id}
    patched_lab = await portal_client.patch(
        f"/api/v1/soil-health/labs/{lab_id}",
        headers={**headers, "Authorization": f"Bearer {token}"},
        json={"name": "Updated Precision Soil Shop", "base_fee": 275},
    )
    assert patched_lab.status_code == 200, patched_lab.text
    assert patched_lab.json()["name"] == "Updated Precision Soil Shop"
    assert patched_lab.json()["base_fee"] == 275.0

    # 3. Logging in on /login with switch_role=True switches existing account to chosen portal (fno_buyer)
    relogin = await portal_client.post(
        "/api/v1/auth/login",
        headers=headers,
        json={
            "email": "switcher@krishiconnect.in",
            "password": "Password123!",
            "role": "fno_buyer",
            "switch_role": True,
        },
    )
    assert relogin.status_code == 200, relogin.text
    assert relogin.json()["user"]["role"] == "fno_buyer"
