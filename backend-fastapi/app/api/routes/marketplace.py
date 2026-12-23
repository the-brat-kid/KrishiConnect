import uuid
from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, func
from app.core.database import get_db
from app.core.security import get_password_hash
from app.core.roles import ROLE_FARMER, ROLE_FNO_BUYER, ROLE_INDUSTRIALIST, normalize_role
from app.api.deps import get_current_user, get_optional_current_user, require_verified_kyc
from app.models.user import User
from app.models.business_profile import BusinessProfile
from app.models.marketplace import BuyerDemand, FarmerHarvestLot, MarketBid
from app.schemas.marketplace import (
    BuyerDemandCreate,
    BuyerDemandResponse,
    FarmerHarvestLotCreate,
    FarmerHarvestLotResponse,
    MarketBidCreate,
    MarketBidStatusUpdate,
    MarketBidResponse,
)
from app.services.audit_service import log_audit

router = APIRouter()


async def _ensure_seed_marketplace_data(db: AsyncSession):
    """Seed pan-India F&O buyer demands and farmer harvest lots if database is empty."""
    has_demand = (await db.execute(select(BuyerDemand.id).limit(1))).scalar_one_or_none() is not None
    has_lot = (await db.execute(select(FarmerHarvestLot.id).limit(1))).scalar_one_or_none() is not None
    if has_demand and has_lot:
        return

    # Ensure system showcase users exist
    seed_accounts = [
        {
            "id": "seed-buyer-apex",
            "email": "apex.buyer@krishiconnect.in",
            "full_name": "Rajesh Malhotra",
            "phone": "9811122233",
            "role": ROLE_FNO_BUYER,
            "business_name": "Apex Grain Mills Ltd",
            "state": "Punjab",
            "district": "Ludhiana",
            "address": "Khanna Grain Market, Punjab",
        },
        {
            "id": "seed-buyer-freshexport",
            "email": "export.buyer@krishiconnect.in",
            "full_name": "Vikram Deshmukh",
            "phone": "9822011223",
            "role": ROLE_FNO_BUYER,
            "business_name": "Sahyadri FreshExport Co.",
            "state": "Maharashtra",
            "district": "Nashik",
            "address": "Lasalgaon APMC Yard, Nashik, Maharashtra",
        },
        {
            "id": "seed-farmer-bargarh",
            "email": "bargarh.farmer@krishiconnect.in",
            "full_name": "Subash Pradhan",
            "phone": "9437211009",
            "role": ROLE_FARMER,
            "business_name": "Pradhan Krishi Farm",
            "state": "Odisha",
            "district": "Bargarh",
            "address": "Attabira Canal Belt, Bargarh, Odisha",
        },
        {
            "id": "seed-farmer-nashik",
            "email": "nashik.farmer@krishiconnect.in",
            "full_name": "Santosh Pawar",
            "phone": "9823044556",
            "role": ROLE_FARMER,
            "business_name": "Pawar Horticulture Farms",
            "state": "Maharashtra",
            "district": "Nashik",
            "address": "Pimpalgaon Baswant, Nashik, Maharashtra",
        },
        {
            "id": "seed-farmer-khanna",
            "email": "khanna.farmer@krishiconnect.in",
            "full_name": "Harpreet Singh Gill",
            "phone": "9814122334",
            "role": ROLE_FARMER,
            "business_name": "Gill Agro Producer Farm",
            "state": "Punjab",
            "district": "Ludhiana",
            "address": "Khanna Mandi Belt, Punjab",
        },
    ]

    for acc in seed_accounts:
        res = await db.execute(select(User).where(User.email == acc["email"]))
        u = res.scalars().first()
        if not u:
            u = User(
                id=acc["id"],
                full_name=acc["full_name"],
                email=acc["email"],
                hashed_password=get_password_hash("seed_secure_pw_2026"),
                phone=acc["phone"],
                role=acc["role"],
                onboarding_completed=True,
                kyc_status="VERIFIED",
                kyc_method="PAN",
                kyc_masked_id="SEXXP1234K",
                kyc_name=acc["full_name"],
                kyc_verified_at=datetime.utcnow(),
            )
            db.add(u)
            await db.flush()
            bp = BusinessProfile(
                user_id=u.id,
                business_name=acc["business_name"],
                business_type=acc["role"],
                state=acc["state"],
                district=acc["district"],
                address=acc["address"],
                phone=acc["phone"],
            )
            db.add(bp)
            await db.flush()

    if not has_demand:
        seed_demands = [
            BuyerDemand(
                id="dem-punjab-basmati",
                buyer_user_id="seed-buyer-apex",
                buyer_name="Rajesh Malhotra",
                buyer_company="Apex Grain Mills Ltd",
                buyer_phone="9811122233",
                crop_name="Organic Basmati Paddy (1121)",
                category="Grains & Cereals",
                state="Punjab",
                district="Ludhiana",
                mandi_location="Khanna APMC Grain Market",
                quantity_quintals=500.0,
                target_price_per_quintal=4200.0,
                quality_grade="Moisture < 14% • Export FAQ",
                delivery_deadline="2027-01-15",
                notes="Immediate mill-gate RTGS settlement upon moisture inspection.",
                status="open",
            ),
            BuyerDemand(
                id="dem-mh-onion",
                buyer_user_id="seed-buyer-freshexport",
                buyer_name="Vikram Deshmukh",
                buyer_company="Sahyadri FreshExport Co.",
                buyer_phone="9822011223",
                crop_name="Red Nashik Onion (Grade-A)",
                category="Vegetables",
                state="Maharashtra",
                district="Nashik",
                mandi_location="Lasalgaon Onion APMC",
                quantity_quintals=300.0,
                target_price_per_quintal=2950.0,
                quality_grade="55mm+ Export Bulb",
                delivery_deadline="2027-01-10",
                notes="Container loading at Lasalgaon cold bay.",
                status="open",
            ),
            BuyerDemand(
                id="dem-od-paddy",
                buyer_user_id="seed-buyer-apex",
                buyer_name="Rajesh Malhotra",
                buyer_company="Apex Grain Mills Ltd",
                buyer_phone="9811122233",
                crop_name="Swarna Paddy (Raw)",
                category="Grains & Cereals",
                state="Odisha",
                district="Bargarh",
                mandi_location="Attabira / Bargarh APMC Yard",
                quantity_quintals=800.0,
                target_price_per_quintal=2380.0,
                quality_grade="FAQ Grade-A",
                delivery_deadline="2027-01-20",
                notes="Bulk F&O procurement lot for eastern rice mills.",
                status="open",
            ),
            BuyerDemand(
                id="dem-mp-maize",
                buyer_user_id="seed-buyer-freshexport",
                buyer_name="Vikram Deshmukh",
                buyer_company="Sahyadri FreshExport Co.",
                buyer_phone="9822011223",
                crop_name="Yellow Maize (Dry)",
                category="Grains & Cereals",
                state="Madhya Pradesh",
                district="Indore",
                mandi_location="Indore Choithram Mandi",
                quantity_quintals=1000.0,
                target_price_per_quintal=2420.0,
                quality_grade="Moisture < 12%",
                delivery_deadline="2027-01-25",
                notes="Feed & starch industrial procurement.",
                status="open",
            ),
            BuyerDemand(
                id="dem-od-turmeric",
                buyer_user_id="seed-buyer-freshexport",
                buyer_name="Vikram Deshmukh",
                buyer_company="Sahyadri FreshExport Co.",
                buyer_phone="9822011223",
                crop_name="Kandhamal Turmeric Finger",
                category="Spices",
                state="Odisha",
                district="Khordha",
                mandi_location="Bhubaneswar Unit-1 / Kandhamal Hub",
                quantity_quintals=150.0,
                target_price_per_quintal=14500.0,
                quality_grade="Curcumin > 4.5%",
                delivery_deadline="2027-02-05",
                notes="GI-certified organic turmeric lots required.",
                status="open",
            ),
        ]
        for d in seed_demands:
            db.add(d)

    if not has_lot:
        seed_lots = [
            FarmerHarvestLot(
                id="lot-bargarh-paddy",
                farmer_user_id="seed-farmer-bargarh",
                farmer_name="Subash Pradhan",
                farmer_phone="9437211009",
                crop_name="Swarna Paddy (Fresh Harvest)",
                category="Grains & Cereals",
                state="Odisha",
                district="Bargarh",
                location="Attabira Canal Belt, Bargarh",
                quantity_quintals=220.0,
                min_bid_price_per_quintal=2320.0,
                quality_grade="Grade-A (13% moisture)",
                harvest_date="2026-12-18",
                notes="Ready in 50kg gunny bags; loading support at farm gate.",
                status="open",
            ),
            FarmerHarvestLot(
                id="lot-nashik-onion",
                farmer_user_id="seed-farmer-nashik",
                farmer_name="Santosh Pawar",
                farmer_phone="9823044556",
                crop_name="Red Nashik Onion",
                category="Vegetables",
                state="Maharashtra",
                district="Nashik",
                location="Pimpalgaon Baswant, Nashik",
                quantity_quintals=180.0,
                min_bid_price_per_quintal=2850.0,
                quality_grade="Export 55mm+ Double Patti",
                harvest_date="2026-12-20",
                notes="Cured & sorted in ventilated shade.",
                status="open",
            ),
            FarmerHarvestLot(
                id="lot-khanna-basmati",
                farmer_user_id="seed-farmer-khanna",
                farmer_name="Harpreet Singh Gill",
                farmer_phone="9814122334",
                crop_name="Organic Basmati Paddy (1121)",
                category="Grains & Cereals",
                state="Punjab",
                district="Ludhiana",
                location="Khanna Mandi Belt, Punjab",
                quantity_quintals=340.0,
                min_bid_price_per_quintal=4050.0,
                quality_grade="Super Fine Extra Long",
                harvest_date="2026-12-15",
                notes="Lab moisture tested 13.2%, ready for F&O buyer auction.",
                status="open",
            ),
        ]
        for l in seed_lots:
            db.add(l)

    await db.commit()


@router.get("/location-demands")
async def get_location_demand_intelligence(
    state: Optional[str] = Query(None),
    crop: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Aggregates location-wise crop demand & available farmer supply so F&O Buyers
    can immediately see which location has demand for which crop.
    """
    await _ensure_seed_marketplace_data(db)

    demands_res = await db.execute(select(BuyerDemand).order_by(desc(BuyerDemand.created_at)))
    demands = demands_res.scalars().all()

    lots_res = await db.execute(select(FarmerHarvestLot).order_by(desc(FarmerHarvestLot.created_at)))
    lots = lots_res.scalars().all()

    # Build location + crop demand matrix
    matrix: Dict[str, Dict[str, Any]] = {}
    for d in demands:
        if state and state.lower() != "all" and d.state.lower() != state.lower():
            continue
        if crop and crop.lower() not in d.crop_name.lower():
            continue
        key = f"{d.state}::{d.district}::{d.crop_name.lower()}"
        if key not in matrix:
            matrix[key] = {
                "state": d.state,
                "district": d.district,
                "mandi_location": d.mandi_location,
                "crop_name": d.crop_name,
                "category": d.category,
                "demand_quintals": 0.0,
                "supply_quintals": 0.0,
                "avg_target_price": 0.0,
                "demand_count": 0,
                "supply_lots": 0,
                "_price_sum": 0.0,
            }
        entry = matrix[key]
        entry["demand_quintals"] += float(d.quantity_quintals or 0)
        entry["demand_count"] += 1
        entry["_price_sum"] += float(d.target_price_per_quintal or 0)

    for l in lots:
        if state and state.lower() != "all" and l.state.lower() != state.lower():
            continue
        if crop and crop.lower() not in l.crop_name.lower():
            continue
        # Match by state + district + crop keyword
        matched_key = None
        for k, entry in matrix.items():
            if entry["state"].lower() == l.state.lower() and (
                entry["crop_name"].lower().split()[0] in l.crop_name.lower()
                or l.crop_name.lower().split()[0] in entry["crop_name"].lower()
            ):
                matched_key = k
                break
        if matched_key is None:
            matched_key = f"{l.state}::{l.district}::{l.crop_name.lower()}"
            matrix[matched_key] = {
                "state": l.state,
                "district": l.district,
                "mandi_location": l.location,
                "crop_name": l.crop_name,
                "category": l.category,
                "demand_quintals": 0.0,
                "supply_quintals": 0.0,
                "avg_target_price": float(l.min_bid_price_per_quintal or 0),
                "demand_count": 0,
                "supply_lots": 0,
                "_price_sum": 0.0,
            }
        matrix[matched_key]["supply_quintals"] += float(l.quantity_quintals or 0)
        matrix[matched_key]["supply_lots"] += 1

    location_matrix = []
    for entry in matrix.values():
        if entry["demand_count"] > 0:
            entry["avg_target_price"] = round(entry["_price_sum"] / entry["demand_count"], 2)
        entry.pop("_price_sum", None)
        gap = entry["demand_quintals"] - entry["supply_quintals"]
        entry["supply_gap_quintals"] = round(gap, 1)
        entry["demand_intensity"] = (
            "High Deficit" if gap > 200 else ("Active Demand" if entry["demand_quintals"] > 0 else "Surplus Supply")
        )
        location_matrix.append(entry)

    location_matrix.sort(key=lambda x: (x["demand_quintals"], x["supply_quintals"]), reverse=True)

    return {
        "locations": location_matrix,
        "total_demand_quintals": round(sum(d.quantity_quintals for d in demands), 1),
        "total_supply_quintals": round(sum(l.quantity_quintals for l in lots), 1),
        "active_demands_count": len(demands),
        "active_lots_count": len(lots),
    }


@router.get("/farmers")
async def list_farmers_for_buyers(
    state: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Allow F&O Buyers to view verified/registered farmers, their locations, and active harvest lots."""
    await _ensure_seed_marketplace_data(db)

    res = await db.execute(
        select(User, BusinessProfile)
        .outerjoin(BusinessProfile, BusinessProfile.user_id == User.id)
        .where(User.role == ROLE_FARMER)
        .order_by(User.full_name)
    )
    rows = res.all()

    lots_res = await db.execute(select(FarmerHarvestLot))
    all_lots = lots_res.scalars().all()
    lots_by_farmer: Dict[str, List[FarmerHarvestLot]] = {}
    for l in all_lots:
        lots_by_farmer.setdefault(l.farmer_user_id, []).append(l)

    farmers = []
    for u, bp in rows:
        f_state = (bp.state if bp else None) or "India"
        f_district = (bp.district if bp else None) or ""
        f_location = (bp.address if bp else None) or f"{f_district}, {f_state}".strip(", ")

        if state and state.lower() != "all" and f_state.lower() != state.lower():
            continue
        if search:
            q = search.lower().strip()
            farmer_lots = lots_by_farmer.get(u.id, [])
            crop_match = any(q in l.crop_name.lower() for l in farmer_lots)
            if (
                q not in (u.full_name or "").lower()
                and q not in f_location.lower()
                and q not in f_state.lower()
                and not crop_match
            ):
                continue

        farmer_lots = lots_by_farmer.get(u.id, [])
        farmers.append({
            "id": u.id,
            "full_name": u.full_name,
            "farm_name": bp.business_name if bp else u.full_name,
            "phone": u.phone or (bp.phone if bp else None),
            "state": f_state,
            "district": f_district,
            "location": f_location,
            "kyc_status": (u.kyc_status or "PENDING").upper(),
            "kyc_method": u.kyc_method,
            "is_verified": (u.kyc_status or "PENDING").upper() == "VERIFIED",
            "active_lots_count": len(farmer_lots),
            "crops": list({l.crop_name for l in farmer_lots}),
            "total_available_quintals": round(sum(l.quantity_quintals for l in farmer_lots if l.status == "open"), 1),
        })

    return farmers


@router.get("/demands", response_model=List[BuyerDemandResponse])
async def list_demands(
    state: Optional[str] = Query(None),
    crop: Optional[str] = Query(None),
    mine_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    await _ensure_seed_marketplace_data(db)

    query = select(BuyerDemand)
    if mine_only and current_user:
        query = query.where(BuyerDemand.buyer_user_id == current_user.id)
    if state and state.lower() != "all":
        query = query.where(BuyerDemand.state.ilike(f"%{state}%"))
    if crop:
        query = query.where(BuyerDemand.crop_name.ilike(f"%{crop}%"))

    res = await db.execute(query.order_by(desc(BuyerDemand.created_at)))
    demands = res.scalars().all()

    bids_res = await db.execute(
        select(MarketBid.demand_id, func.count(MarketBid.id))
        .where(MarketBid.demand_id.isnot(None))
        .group_by(MarketBid.demand_id)
    )
    bid_counts = {row[0]: row[1] for row in bids_res.all()}

    out = []
    for d in demands:
        item = BuyerDemandResponse.model_validate(d)
        item.bid_count = bid_counts.get(d.id, 0)
        out.append(item)
    return out


@router.post("/demands", response_model=BuyerDemandResponse, status_code=status.HTTP_201_CREATED)
async def create_buyer_demand(
    req: BuyerDemandCreate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == current_user.id))
    profile = prof_res.scalars().first()

    demand = BuyerDemand(
        id=str(uuid.uuid4()),
        buyer_user_id=current_user.id,
        buyer_name=current_user.full_name,
        buyer_company=(profile.business_name if profile else current_user.full_name),
        buyer_phone=current_user.phone or (profile.phone if profile else None),
        crop_name=req.crop_name.strip(),
        category=req.category.strip(),
        state=req.state.strip(),
        district=req.district.strip(),
        mandi_location=req.mandi_location.strip(),
        quantity_quintals=req.quantity_quintals,
        target_price_per_quintal=req.target_price_per_quintal,
        quality_grade=req.quality_grade,
        delivery_deadline=req.delivery_deadline,
        notes=req.notes,
        status="open",
    )
    db.add(demand)
    await db.commit()
    await db.refresh(demand)

    await log_audit("create_buyer_demand", current_user.id, profile.id if profile else None, "buyer_demand", demand.id, req.model_dump())
    res = BuyerDemandResponse.model_validate(demand)
    res.bid_count = 0
    return res


@router.get("/lots", response_model=List[FarmerHarvestLotResponse])
async def list_harvest_lots(
    state: Optional[str] = Query(None),
    crop: Optional[str] = Query(None),
    mine_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    await _ensure_seed_marketplace_data(db)

    query = select(FarmerHarvestLot)
    if mine_only and current_user:
        query = query.where(FarmerHarvestLot.farmer_user_id == current_user.id)
    if state and state.lower() != "all":
        query = query.where(FarmerHarvestLot.state.ilike(f"%{state}%"))
    if crop:
        query = query.where(FarmerHarvestLot.crop_name.ilike(f"%{crop}%"))

    res = await db.execute(query.order_by(desc(FarmerHarvestLot.created_at)))
    lots = res.scalars().all()

    # Fetch farmer verification states and bid stats
    user_ids = list({l.farmer_user_id for l in lots})
    verified_map: Dict[str, bool] = {}
    if user_ids:
        u_res = await db.execute(select(User.id, User.kyc_status).where(User.id.in_(user_ids)))
        verified_map = {row[0]: (row[1] or "PENDING").upper() == "VERIFIED" for row in u_res.all()}

    bids_res = await db.execute(
        select(MarketBid.lot_id, func.count(MarketBid.id), func.max(MarketBid.bid_price_per_quintal))
        .where(MarketBid.lot_id.isnot(None))
        .group_by(MarketBid.lot_id)
    )
    bid_stats = {row[0]: (row[1], row[2]) for row in bids_res.all()}

    out = []
    for l in lots:
        item = FarmerHarvestLotResponse.model_validate(l)
        item.farmer_kyc_verified = verified_map.get(l.farmer_user_id, False)
        cnt, mx = bid_stats.get(l.id, (0, None))
        item.bid_count = cnt
        item.highest_bid = mx
        out.append(item)
    return out


@router.post("/lots", response_model=FarmerHarvestLotResponse, status_code=status.HTTP_201_CREATED)
async def create_harvest_lot(
    req: FarmerHarvestLotCreate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == current_user.id))
    profile = prof_res.scalars().first()

    lot = FarmerHarvestLot(
        id=str(uuid.uuid4()),
        farmer_user_id=current_user.id,
        farmer_name=current_user.full_name,
        farmer_phone=current_user.phone or (profile.phone if profile else None),
        crop_name=req.crop_name.strip(),
        category=req.category.strip(),
        state=req.state.strip(),
        district=req.district.strip(),
        location=req.location.strip(),
        quantity_quintals=req.quantity_quintals,
        min_bid_price_per_quintal=req.min_bid_price_per_quintal,
        quality_grade=req.quality_grade.strip(),
        harvest_date=req.harvest_date,
        notes=req.notes,
        status="open",
    )
    db.add(lot)
    await db.commit()
    await db.refresh(lot)

    await log_audit("create_harvest_lot", current_user.id, profile.id if profile else None, "farmer_harvest_lot", lot.id, req.model_dump())
    res = FarmerHarvestLotResponse.model_validate(lot)
    res.farmer_kyc_verified = True
    res.bid_count = 0
    return res


@router.get("/bids", response_model=List[MarketBidResponse])
async def list_bids(
    lot_id: Optional[str] = Query(None),
    demand_id: Optional[str] = Query(None),
    mine_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    query = select(MarketBid)
    if lot_id:
        query = query.where(MarketBid.lot_id == lot_id)
    if demand_id:
        query = query.where(MarketBid.demand_id == demand_id)
    if mine_only and current_user:
        query = query.where(MarketBid.bidder_user_id == current_user.id)

    res = await db.execute(query.order_by(desc(MarketBid.created_at)))
    bids = res.scalars().all()

    # Enrich with crop name & location
    lot_ids = [b.lot_id for b in bids if b.lot_id]
    demand_ids = [b.demand_id for b in bids if b.demand_id]
    lot_map: Dict[str, FarmerHarvestLot] = {}
    demand_map: Dict[str, BuyerDemand] = {}
    if lot_ids:
        lr = await db.execute(select(FarmerHarvestLot).where(FarmerHarvestLot.id.in_(lot_ids)))
        lot_map = {x.id: x for x in lr.scalars().all()}
    if demand_ids:
        dr = await db.execute(select(BuyerDemand).where(BuyerDemand.id.in_(demand_ids)))
        demand_map = {x.id: x for x in dr.scalars().all()}

    out = []
    for b in bids:
        item = MarketBidResponse.model_validate(b)
        if b.lot_id and b.lot_id in lot_map:
            item.crop_name = lot_map[b.lot_id].crop_name
            item.location_label = f"{lot_map[b.lot_id].district}, {lot_map[b.lot_id].state}"
        elif b.demand_id and b.demand_id in demand_map:
            item.crop_name = demand_map[b.demand_id].crop_name
            item.location_label = f"{demand_map[b.demand_id].district}, {demand_map[b.demand_id].state}"
        out.append(item)
    return out


@router.post("/bids", response_model=MarketBidResponse, status_code=status.HTTP_201_CREATED)
async def place_bid(
    req: MarketBidCreate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == current_user.id))
    profile = prof_res.scalars().first()
    bidder_loc = (
        f"{profile.district}, {profile.state}"
        if profile and profile.district and profile.state
        else (profile.address if profile and profile.address else "India")
    )

    crop_name = None
    location_label = None

    if req.target_type == "harvest_lot":
        if not req.lot_id:
            raise HTTPException(status_code=400, detail="lot_id is required when bidding on a harvest lot.")
        lr = await db.execute(select(FarmerHarvestLot).where(FarmerHarvestLot.id == req.lot_id))
        lot = lr.scalars().first()
        if not lot:
            raise HTTPException(status_code=404, detail="Farmer harvest lot not found.")
        if lot.farmer_user_id == current_user.id:
            raise HTTPException(status_code=400, detail="You cannot bid on your own harvest lot.")
        crop_name = lot.crop_name
        location_label = f"{lot.district}, {lot.state}"
    elif req.target_type == "buyer_demand":
        if not req.demand_id:
            raise HTTPException(status_code=400, detail="demand_id is required when bidding on a buyer demand.")
        dr = await db.execute(select(BuyerDemand).where(BuyerDemand.id == req.demand_id))
        demand = dr.scalars().first()
        if not demand:
            raise HTTPException(status_code=404, detail="Buyer demand not found.")
        if demand.buyer_user_id == current_user.id:
            raise HTTPException(status_code=400, detail="You cannot bid on your own buyer demand.")
        demand.status = "bidding"
        crop_name = demand.crop_name
        location_label = f"{demand.district}, {demand.state}"
    else:
        raise HTTPException(status_code=400, detail="target_type must be 'harvest_lot' or 'buyer_demand'.")

    bid = MarketBid(
        id=str(uuid.uuid4()),
        target_type=req.target_type,
        demand_id=req.demand_id if req.target_type == "buyer_demand" else None,
        lot_id=req.lot_id if req.target_type == "harvest_lot" else None,
        bidder_user_id=current_user.id,
        bidder_name=(profile.business_name if profile else current_user.full_name),
        bidder_role=normalize_role(current_user.role),
        bidder_location=bidder_loc,
        bid_price_per_quintal=req.bid_price_per_quintal,
        quantity_quintals=req.quantity_quintals,
        message=req.message,
        status="pending",
    )
    db.add(bid)
    await db.commit()
    await db.refresh(bid)

    await log_audit("place_market_bid", current_user.id, profile.id if profile else None, "market_bid", bid.id, req.model_dump())

    res = MarketBidResponse.model_validate(bid)
    res.crop_name = crop_name
    res.location_label = location_label
    return res


@router.patch("/bids/{bid_id}/status", response_model=MarketBidResponse)
async def update_bid_status(
    bid_id: str,
    req: MarketBidStatusUpdate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    br = await db.execute(select(MarketBid).where(MarketBid.id == bid_id))
    bid = br.scalars().first()
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found.")

    if req.status not in ("accepted", "rejected"):
        raise HTTPException(status_code=400, detail="Status must be 'accepted' or 'rejected'.")

    if bid.lot_id:
        lr = await db.execute(select(FarmerHarvestLot).where(FarmerHarvestLot.id == bid.lot_id))
        lot = lr.scalars().first()
        if not lot or lot.farmer_user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Only the farmer owning this harvest lot can accept or reject bids.")
        if req.status == "accepted":
            lot.status = "awarded"
    elif bid.demand_id:
        dr = await db.execute(select(BuyerDemand).where(BuyerDemand.id == bid.demand_id))
        demand = dr.scalars().first()
        if not demand or demand.buyer_user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Only the buyer owning this demand can accept or reject bids.")
        if req.status == "accepted":
            demand.status = "awarded"

    bid.status = req.status
    await db.commit()
    await db.refresh(bid)
    return MarketBidResponse.model_validate(bid)
