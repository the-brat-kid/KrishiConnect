import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.api.deps import get_current_user, get_optional_current_user, require_verified_kyc
from app.models.user import User
from app.models.business_profile import BusinessProfile
from app.models.equipment import EquipmentListing, EquipmentBooking
from app.schemas.equipment import (
    EquipmentCreate,
    EquipmentUpdate,
    EquipmentResponse,
    EquipmentBookingCreate,
    EquipmentBookingStatusUpdate,
    EquipmentBookingResponse,
)
from app.services.audit_service import log_audit

router = APIRouter()

SEED_EQUIPMENT = [
    {
        "id": "eq-tr-01",
        "owner_name": "KhetiSetu Bhubaneswar Hub",
        "contact_phone": "+91 94370 12845",
        "name": "Mahindra 575 DI XP Plus",
        "brand": "Mahindra",
        "model": "575 DI XP Plus",
        "category": "tractors",
        "power_hp": "47 HP",
        "specs": "8 Forward + 2 Reverse, Dual Clutch, 1500 kg Hydraulic Lift Capacity",
        "capacity": "4-Cylinder ELS Engine",
        "price_per_hour": 850.0,
        "price_per_acre": 1350.0,
        "price_per_day": 3200.0,
        "primary_pricing": "hour",
        "location": "Bhubaneswar Mandi Hub",
        "district": "Khurda",
        "state": "Odisha",
        "operator_included": True,
        "fuel_policy": "operator",
        "verified": True,
        "rating": 4.9,
        "total_bookings": 142,
        "is_available": True,
        "status": "Available",
    },
    {
        "id": "eq-tr-02",
        "owner_name": "Cuttack Sadar Agri Rentals",
        "contact_phone": "+91 94371 45890",
        "name": "John Deere 5050 D GearPro",
        "brand": "John Deere",
        "model": "5050 D",
        "category": "tractors",
        "power_hp": "50 HP",
        "specs": "Collarshift transmission, Oil Immersed Disc Brakes, Dual PTO",
        "capacity": "3-Cylinder Turbocharged",
        "price_per_hour": 950.0,
        "price_per_acre": 1450.0,
        "price_per_day": 3600.0,
        "primary_pricing": "hour",
        "location": "Cuttack Sadar Agri Center",
        "district": "Cuttack",
        "state": "Odisha",
        "operator_included": True,
        "fuel_policy": "operator",
        "verified": True,
        "rating": 4.8,
        "total_bookings": 98,
        "is_available": True,
        "status": "Available",
    },
    {
        "id": "eq-hv-02",
        "owner_name": "Balasore Coastal Harvesters",
        "contact_phone": "+91 94375 88219",
        "name": "Preet 987 Wheel Combine Harvester",
        "brand": "Preet",
        "model": "987 Heavy Duty",
        "category": "harvesters",
        "power_hp": "101 HP",
        "specs": "14 Feet Cutter Bar, Hydraulic unloading auger, 2400L Grain Tank",
        "capacity": "Paddy, Wheat, Soya, Mustard",
        "price_per_hour": 2400.0,
        "price_per_acre": 1750.0,
        "price_per_day": 11000.0,
        "primary_pricing": "acre",
        "location": "Balasore Coastal Hub",
        "district": "Balasore",
        "state": "Odisha",
        "operator_included": True,
        "fuel_policy": "operator",
        "verified": True,
        "rating": 4.8,
        "total_bookings": 184,
        "is_available": True,
        "status": "Available",
    },
    {
        "id": "eq-tl-01",
        "owner_name": "Jatni Machinery Center",
        "contact_phone": "+91 94370 12845",
        "name": "Shaktiman Regular Light Rotavator 7ft",
        "brand": "Shaktiman",
        "model": "Semi Champion 48 Blades",
        "category": "tillage",
        "power_hp": "45-55 HP Required",
        "specs": "Boron steel L/C blades, Multi-speed gearbox, Side gear drive",
        "capacity": "Working width: 2.1 m",
        "price_per_hour": 450.0,
        "price_per_acre": 650.0,
        "price_per_day": 1800.0,
        "primary_pricing": "acre",
        "location": "Jatni Agro Center",
        "district": "Khurda",
        "state": "Odisha",
        "operator_included": False,
        "fuel_policy": "renter",
        "verified": True,
        "rating": 4.9,
        "total_bookings": 410,
        "is_available": True,
        "status": "Available",
    },
    {
        "id": "eq-sp-01",
        "owner_name": "Garuda Kisan Drone Fleet",
        "contact_phone": "+91 94370 12845",
        "name": "Garuda Kisan Agri Drone 16L",
        "brand": "Garuda Aerospace",
        "model": "Kisan 16L Hexacopter",
        "category": "sprayers",
        "power_hp": "Electric / Dual 22000mAh Lipo",
        "specs": "DGCA Certified Remote Pilot, GPS Waypoint auto-spray, Micron droplet misting nozzle",
        "capacity": "16 Litre Tank, 6-8 minutes/acre",
        "price_per_hour": 1200.0,
        "price_per_acre": 450.0,
        "price_per_day": 3500.0,
        "primary_pricing": "acre",
        "location": "Bhubaneswar Innovation Center",
        "district": "Khurda",
        "state": "Odisha",
        "operator_included": True,
        "fuel_policy": "included",
        "verified": True,
        "rating": 5.0,
        "total_bookings": 520,
        "is_available": True,
        "status": "Available",
    },
    {
        "id": "eq-ir-01",
        "owner_name": "Kendrapara Solar Agri Hub",
        "contact_phone": "+91 94376 77123",
        "name": "Shakti 5 HP Solar Submersible Water Pump",
        "brand": "Shakti Pumps",
        "model": "SP-5HP Solar DC Hub",
        "category": "irrigation",
        "power_hp": "5 HP Solar DC",
        "specs": "Mobile trailer mounted with 4.8 kW foldable solar panels, High discharge 250,000 L/day",
        "capacity": "Up to 250 ft head",
        "price_per_hour": 200.0,
        "price_per_acre": 350.0,
        "price_per_day": 1400.0,
        "primary_pricing": "day",
        "location": "Kendrapara Coastal Field Hub",
        "district": "Kendrapara",
        "state": "Odisha",
        "operator_included": False,
        "fuel_policy": "included",
        "verified": True,
        "rating": 4.9,
        "total_bookings": 178,
        "is_available": True,
        "status": "Available",
    },
]


async def _seed_equipment_if_empty(db: AsyncSession):
    existing = await db.execute(select(EquipmentListing.id).limit(1))
    if existing.scalar_one_or_none() is not None:
        return
    for item in SEED_EQUIPMENT:
        db.add(EquipmentListing(**item))
    await db.commit()


@router.get("", response_model=List[EquipmentResponse])
async def list_equipment(
    category: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    available_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
):
    await _seed_equipment_if_empty(db)
    query = select(EquipmentListing)
    if category and category.lower() != "all":
        query = query.where(EquipmentListing.category == category.lower())
    if district and district.lower() != "all":
        query = query.where(EquipmentListing.district.ilike(f"%{district}%"))
    if state and state.lower() != "all":
        query = query.where(EquipmentListing.state.ilike(f"%{state}%"))
    if available_only:
        query = query.where(EquipmentListing.is_available == True)

    res = await db.execute(query.order_by(desc(EquipmentListing.created_at)))
    items = res.scalars().all()
    if search and search.strip():
        q = search.lower().strip()
        items = [
            i for i in items
            if q in i.name.lower()
            or q in i.brand.lower()
            or q in i.location.lower()
            or q in i.district.lower()
            or (i.specs and q in i.specs.lower())
        ]
    return items


@router.get("/my-listings", response_model=List[EquipmentResponse])
async def get_my_equipment(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _seed_equipment_if_empty(db)
    res = await db.execute(
        select(EquipmentListing)
        .where(EquipmentListing.owner_user_id == current_user.id)
        .order_by(desc(EquipmentListing.created_at))
    )
    return res.scalars().all()


@router.post("", response_model=EquipmentResponse, status_code=status.HTTP_201_CREATED)
async def create_equipment_listing(
    req: EquipmentCreate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == current_user.id))
    profile = prof_res.scalars().first()

    if not req.price_per_hour and not req.price_per_acre and not req.price_per_day:
        raise HTTPException(status_code=400, detail="Provide at least one rental rate (hourly, per-acre, or daily).")

    item = EquipmentListing(
        id=str(uuid.uuid4()),
        owner_user_id=current_user.id,
        owner_name=(profile.business_name if profile else current_user.full_name),
        contact_phone=req.contact_phone or current_user.phone or (profile.phone if profile else "+91 90000 00000"),
        name=req.name.strip(),
        brand=req.brand.strip(),
        model=req.model.strip(),
        category=req.category.strip().lower(),
        power_hp=req.power_hp,
        specs=req.specs,
        capacity=req.capacity,
        price_per_hour=req.price_per_hour,
        price_per_acre=req.price_per_acre,
        price_per_day=req.price_per_day,
        primary_pricing=req.primary_pricing,
        location=req.location.strip(),
        district=req.district.strip(),
        state=req.state.strip(),
        operator_included=req.operator_included,
        fuel_policy=req.fuel_policy,
        verified=True,
        is_available=True,
        status="Available",
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await log_audit("create_equipment", current_user.id, profile.id if profile else None, "equipment", item.id, req.model_dump())
    return item


@router.patch("/{equipment_id}", response_model=EquipmentResponse)
async def update_equipment_listing(
    equipment_id: str,
    req: EquipmentUpdate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(EquipmentListing).where(EquipmentListing.id == equipment_id))
    item = res.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Equipment listing not found.")
    if item.owner_user_id and item.owner_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only update your own equipment listings.")

    data = req.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(item, k, v)
    if "is_available" in data and "status" not in data:
        item.status = "Available" if data["is_available"] else "Booked"
    await db.commit()
    await db.refresh(item)
    return item


@router.post("/{equipment_id}/book", response_model=EquipmentBookingResponse, status_code=status.HTTP_201_CREATED)
async def book_equipment(
    equipment_id: str,
    req: EquipmentBookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    await _seed_equipment_if_empty(db)
    res = await db.execute(select(EquipmentListing).where(EquipmentListing.id == equipment_id))
    eq = res.scalars().first()
    if not eq:
        raise HTTPException(status_code=404, detail="Equipment not found.")
    if not eq.is_available:
        raise HTTPException(status_code=400, detail="This equipment is currently unavailable for booking.")

    unit = req.pricing_unit.lower()
    if unit == "acre" and eq.price_per_acre:
        rate = eq.price_per_acre
    elif unit == "day" and eq.price_per_day:
        rate = eq.price_per_day
    else:
        rate = eq.price_per_hour or eq.price_per_acre or eq.price_per_day or 800.0

    total = round(rate * req.duration_units, 2)

    booking = EquipmentBooking(
        id=str(uuid.uuid4()),
        equipment_id=eq.id,
        renter_user_id=eq.owner_user_id,
        farmer_user_id=current_user.id if current_user else None,
        equipment_name=eq.name,
        farmer_name=req.farmer_name.strip(),
        farmer_phone=req.farmer_phone.strip(),
        village=req.village.strip(),
        district=req.district.strip(),
        pricing_unit=unit,
        duration_units=req.duration_units,
        booking_date=req.booking_date,
        needs_operator=req.needs_operator,
        total_amount=total,
        notes=req.notes,
        status="pending",
    )
    eq.total_bookings = (eq.total_bookings or 0) + 1
    db.add(booking)
    await db.commit()
    await db.refresh(booking)
    return booking


@router.get("/bookings/incoming", response_model=List[EquipmentBookingResponse])
async def list_incoming_equipment_bookings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(EquipmentBooking)
        .join(EquipmentListing, EquipmentListing.id == EquipmentBooking.equipment_id)
        .where(
            (EquipmentBooking.renter_user_id == current_user.id)
            | (EquipmentListing.owner_user_id == current_user.id)
        )
        .order_by(desc(EquipmentBooking.created_at))
    )
    return res.scalars().all()


@router.get("/bookings/my", response_model=List[EquipmentBookingResponse])
async def list_my_equipment_bookings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(EquipmentBooking)
        .where(
            (EquipmentBooking.farmer_user_id == current_user.id)
            | (EquipmentBooking.farmer_phone == (current_user.phone or "__none__"))
        )
        .order_by(desc(EquipmentBooking.created_at))
    )
    return res.scalars().all()


@router.patch("/bookings/{booking_id}/status", response_model=EquipmentBookingResponse)
async def update_equipment_booking_status(
    booking_id: str,
    req: EquipmentBookingStatusUpdate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(EquipmentBooking).where(EquipmentBooking.id == booking_id))
    booking = res.scalars().first()
    if not booking:
        raise HTTPException(status_code=404, detail="Equipment booking not found.")
    if booking.renter_user_id and booking.renter_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the equipment owner can update this booking status.")

    valid_statuses = {"pending", "accepted", "dispatched", "completed", "cancelled"}
    if req.status not in valid_statuses:
        raise HTTPException(status_code=400, detail="Invalid booking status.")

    booking.status = req.status

    # Update equipment availability automatically on dispatch / complete
    eq_res = await db.execute(select(EquipmentListing).where(EquipmentListing.id == booking.equipment_id))
    eq = eq_res.scalars().first()
    if eq:
        if req.status == "dispatched":
            eq.is_available = False
            eq.status = "Booked"
        elif req.status in ("completed", "cancelled"):
            eq.is_available = True
            eq.status = "Available"

    await db.commit()
    await db.refresh(booking)
    return booking
