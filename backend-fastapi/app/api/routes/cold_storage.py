from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.models.cold_storage import ColdStorageFacility, ColdStorageBooking
from app.models.user import User
from app.schemas.cold_storage import (
    FacilityCreate,
    FacilityResponse,
    FacilityUpdate,
    BookingCreate,
    BookingResponse,
    BookingStatusUpdate
)
from app.api.deps import get_current_user, require_verified_kyc
from app.core.security_middleware import escape_like_pattern

router = APIRouter()

SEED_FACILITIES = [
    {
        "id": "cs-up-1",
        "name": "Taj Agro Mega Cold Storage",
        "location": "Khandari APMC Agro Corridor",
        "district": "Agra",
        "state": "Uttar Pradesh",
        "pincode": "282002",
        "total_capacity_quintals": 25000.0,
        "available_capacity_quintals": 8400.0,
        "temp_min_celsius": 2.0,
        "temp_max_celsius": 4.0,
        "current_temp_celsius": 2.8,
        "humidity_percentage": 90.0,
        "daily_rate_per_quintal": 2.2,
        "suitable_crops": ["Potato", "Carrot", "Garlic", "Onion"],
        "contact_phone": "+91 94120 11223",
        "contact_person": "R. P. Singh",
        "has_backup_power": True,
        "has_cctv": True,
        "has_humidity_control": True,
        "is_active": True,
    },
    {
        "id": "cs-mh-1",
        "name": "Sahyadri Agro Cold Vault & Reefer",
        "location": "Mohadi Grape & Onion Hub, Dindori",
        "district": "Nashik",
        "state": "Maharashtra",
        "pincode": "422206",
        "total_capacity_quintals": 18000.0,
        "available_capacity_quintals": 5200.0,
        "temp_min_celsius": 0.0,
        "temp_max_celsius": 4.5,
        "current_temp_celsius": 1.5,
        "humidity_percentage": 92.0,
        "daily_rate_per_quintal": 2.8,
        "suitable_crops": ["Grapes", "Onion", "Pomegranate", "Tomato"],
        "contact_phone": "+91 98220 33445",
        "contact_person": "Nitin Kale",
        "has_backup_power": True,
        "has_cctv": True,
        "has_humidity_control": True,
        "is_active": True,
    },
    {
        "id": "cs-od-1",
        "name": "Kalinga Agri-Tech Cold Storage",
        "location": "Jagatpur Industrial Zone",
        "district": "Cuttack",
        "state": "Odisha",
        "pincode": "754021",
        "total_capacity_quintals": 8000.0,
        "available_capacity_quintals": 3100.0,
        "temp_min_celsius": 2.0,
        "temp_max_celsius": 6.0,
        "current_temp_celsius": 3.8,
        "humidity_percentage": 88.0,
        "daily_rate_per_quintal": 2.4,
        "suitable_crops": ["Potato", "Onion", "Ginger", "Carrot"],
        "contact_phone": "+91 94370 12345",
        "contact_person": "Sanjay Mohanty",
        "has_backup_power": True,
        "has_cctv": True,
        "has_humidity_control": True,
        "is_active": True,
    },
    {
        "id": "cs-od-2",
        "name": "Utkal Mega Cold Chain & Logistics",
        "location": "NH-16, Khandagiri Bypass",
        "district": "Khordha",
        "state": "Odisha",
        "pincode": "751030",
        "total_capacity_quintals": 10000.0,
        "available_capacity_quintals": 4600.0,
        "temp_min_celsius": 0.0,
        "temp_max_celsius": 4.0,
        "current_temp_celsius": 2.1,
        "humidity_percentage": 92.0,
        "daily_rate_per_quintal": 3.1,
        "suitable_crops": ["Tomato", "Apple", "Cauliflower", "Capsicum"],
        "contact_phone": "+91 98610 56789",
        "contact_person": "Prakash Rout",
        "has_backup_power": True,
        "has_cctv": True,
        "has_humidity_control": True,
        "is_active": True,
    },
]


async def _seed_facilities_if_empty(db: AsyncSession):
    existing = await db.execute(select(ColdStorageFacility.id).limit(1))
    if existing.scalar_one_or_none() is not None:
        return
    for fac in SEED_FACILITIES:
        db.add(ColdStorageFacility(**fac))
    await db.commit()


@router.get("/facilities", response_model=List[FacilityResponse])
async def list_facilities(
    district: Optional[str] = Query(None, description="Filter by district"),
    state: Optional[str] = Query(None, description="Filter by state"),
    crop: Optional[str] = Query(None, description="Filter by crop name"),
    min_capacity: Optional[float] = Query(None, description="Minimum available quintals"),
    db: AsyncSession = Depends(get_db)
):
    await _seed_facilities_if_empty(db)
    query = select(ColdStorageFacility).where(ColdStorageFacility.is_active == True)

    if district:
        safe_district = escape_like_pattern(district)
        query = query.where(ColdStorageFacility.district.ilike(f"%{safe_district}%"))
    if state and state.lower() != "all india":
        safe_state = escape_like_pattern(state)
        query = query.where(ColdStorageFacility.state.ilike(f"%{safe_state}%"))
    if min_capacity:
        query = query.where(ColdStorageFacility.available_capacity_quintals >= min_capacity)

    result = await db.execute(query.order_by(desc(ColdStorageFacility.created_at)))
    facilities = result.scalars().all()

    if crop:
        filtered = [f for f in facilities if any(crop.lower() in c.lower() for c in (f.suitable_crops or []))]
        return filtered

    return facilities


@router.post("/facilities", response_model=FacilityResponse, status_code=status.HTTP_201_CREATED)
async def create_facility(
    data: FacilityCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_kyc)
):
    facility = ColdStorageFacility(
        owner_user_id=current_user.id,
        **data.model_dump()
    )
    db.add(facility)
    await db.commit()
    await db.refresh(facility)
    return facility


@router.patch("/facilities/{facility_id}", response_model=FacilityResponse)
async def update_facility(
    facility_id: str,
    data: FacilityUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_kyc),
):
    res = await db.execute(select(ColdStorageFacility).where(ColdStorageFacility.id == facility_id))
    facility = res.scalar_one_or_none()
    if not facility:
        raise HTTPException(status_code=404, detail="Cold storage facility not found")
    if facility.owner_user_id and facility.owner_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the facility owner can update this storage unit.")

    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(facility, k, v)
    await db.commit()
    await db.refresh(facility)
    return facility


@router.get("/operator/facilities", response_model=List[FacilityResponse])
async def get_operator_facilities(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _seed_facilities_if_empty(db)
    res = await db.execute(
        select(ColdStorageFacility)
        .where(ColdStorageFacility.owner_user_id == current_user.id)
        .order_by(desc(ColdStorageFacility.created_at))
    )
    return res.scalars().all()


@router.get("/operator/bookings")
async def get_operator_bookings(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = await db.execute(
        select(ColdStorageBooking, ColdStorageFacility.name)
        .join(ColdStorageFacility, ColdStorageFacility.id == ColdStorageBooking.facility_id)
        .where(ColdStorageFacility.owner_user_id == current_user.id)
        .order_by(desc(ColdStorageBooking.created_at))
    )
    out = []
    for b, fac_name in res.all():
        out.append({
            "id": b.id,
            "facility_id": b.facility_id,
            "facility_name": fac_name,
            "user_id": b.user_id,
            "crop_name": b.crop_name,
            "quantity_quintals": b.quantity_quintals,
            "start_date": b.start_date.isoformat(),
            "end_date": b.end_date.isoformat(),
            "total_days": b.total_days,
            "daily_rate": b.daily_rate,
            "estimated_total_cost": b.estimated_total_cost,
            "farmer_name": b.farmer_name,
            "farmer_phone": b.farmer_phone,
            "status": b.status,
            "created_at": b.created_at.isoformat(),
        })
    return out


@router.get("/facilities/{facility_id}", response_model=FacilityResponse)
async def get_facility(facility_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ColdStorageFacility).where(ColdStorageFacility.id == facility_id))
    facility = result.scalar_one_or_none()
    if not facility:
        raise HTTPException(status_code=404, detail="Cold storage facility not found")
    return facility


@router.post("/facilities/{facility_id}/book", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
async def book_storage_space(
    facility_id: str,
    data: BookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    await _seed_facilities_if_empty(db)
    result = await db.execute(select(ColdStorageFacility).where(ColdStorageFacility.id == facility_id))
    facility = result.scalar_one_or_none()
    if not facility:
        raise HTTPException(status_code=404, detail="Cold storage facility not found")

    if facility.available_capacity_quintals < data.quantity_quintals:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient capacity. Only {facility.available_capacity_quintals} quintals available."
        )

    start_dt = data.start_date.replace(tzinfo=None) if data.start_date.tzinfo else data.start_date
    end_dt = data.end_date.replace(tzinfo=None) if data.end_date.tzinfo else data.end_date
    delta = (end_dt - start_dt).days
    total_days = max(delta, 1)
    estimated_cost = round(data.quantity_quintals * facility.daily_rate_per_quintal * total_days, 2)

    booking = ColdStorageBooking(
        facility_id=facility.id,
        user_id=current_user.id,
        crop_name=data.crop_name,
        quantity_quintals=data.quantity_quintals,
        start_date=start_dt,
        end_date=end_dt,
        total_days=total_days,
        daily_rate=facility.daily_rate_per_quintal,
        estimated_total_cost=estimated_cost,
        farmer_name=data.farmer_name,
        farmer_phone=data.farmer_phone,
        notes=data.notes,
        status="confirmed"
    )

    facility.available_capacity_quintals -= data.quantity_quintals

    db.add(booking)
    await db.commit()
    await db.refresh(booking)
    return booking


@router.get("/my-bookings", response_model=List[BookingResponse])
async def get_my_bookings(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await db.execute(
        select(ColdStorageBooking)
        .where(ColdStorageBooking.user_id == current_user.id)
        .order_by(ColdStorageBooking.created_at.desc())
    )
    return result.scalars().all()


@router.patch("/bookings/{booking_id}/status", response_model=BookingResponse)
async def update_booking_status(
    booking_id: str,
    data: BookingStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_kyc)
):
    result = await db.execute(select(ColdStorageBooking).where(ColdStorageBooking.id == booking_id))
    booking = result.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    booking.status = data.status
    await db.commit()
    await db.refresh(booking)
    return booking
