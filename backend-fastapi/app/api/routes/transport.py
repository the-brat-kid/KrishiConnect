import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.api.deps import get_current_user, get_optional_current_user, require_verified_kyc
from app.models.user import User
from app.models.business_profile import BusinessProfile
from app.models.transport import TransportVehicle, TransportBooking
from app.schemas.transport import (
    TransportVehicleCreate,
    TransportVehicleUpdate,
    TransportVehicleResponse,
    TransportBookingCreate,
    TransportBookingStatusUpdate,
    TransportBookingResponse,
)
from app.services.audit_service import log_audit

router = APIRouter()

SEED_VEHICLES = [
    {
        "id": "tr-veh-01",
        "operator_name": "Kalinga Agri Freight Movers",
        "operator_phone": "+91 94370 44112",
        "vehicle_name": "Eicher Pro 2059 14ft Canter",
        "vehicle_type": "canter-14",
        "registration_number": "OD-02-BZ-4418",
        "capacity_mt": 5.0,
        "base_location": "Unit-1 Mandi Transport Yard, Bhubaneswar",
        "district": "Khordha",
        "state": "Odisha",
        "operating_corridors": "Bhubaneswar ↔ Cuttack ↔ Kolkata ↔ Sambalpur",
        "rate_per_km": 38.0,
        "base_fare": 3200.0,
        "is_reefer": False,
        "is_available": True,
    },
    {
        "id": "tr-veh-02",
        "operator_name": "Sahyadri Reefer Cold-Chain Logistics",
        "operator_phone": "+91 98220 55441",
        "vehicle_name": "BharatBenz 1217R Reefer Cold Van",
        "vehicle_type": "reefer-cold",
        "registration_number": "MH-15-TR-8902",
        "capacity_mt": 8.0,
        "base_location": "Lasalgaon / Vashi Agro Corridor",
        "district": "Nashik",
        "state": "Maharashtra",
        "operating_corridors": "Nashik ↔ Mumbai ↔ Pune ↔ Bengaluru",
        "rate_per_km": 62.0,
        "base_fare": 7500.0,
        "is_reefer": True,
        "is_available": True,
    },
    {
        "id": "tr-veh-03",
        "operator_name": "Khanna Grain Haulage Syndicate",
        "operator_phone": "+91 98140 66210",
        "vehicle_name": "Ashok Leyland 2820 Taurus Multi-Axle",
        "vehicle_type": "taurus-multi",
        "registration_number": "PB-10-FG-7731",
        "capacity_mt": 22.0,
        "base_location": "Khanna Grain Market Transport Bay",
        "district": "Ludhiana",
        "state": "Punjab",
        "operating_corridors": "Punjab ↔ Delhi Azadpur ↔ Agra ↔ Mumbai",
        "rate_per_km": 72.0,
        "base_fare": 12000.0,
        "is_reefer": False,
        "is_available": True,
    },
]


async def _seed_vehicles_if_empty(db: AsyncSession):
    existing = await db.execute(select(TransportVehicle.id).limit(1))
    if existing.scalar_one_or_none() is not None:
        return
    for v in SEED_VEHICLES:
        db.add(TransportVehicle(**v))
    await db.commit()


@router.get("/vehicles", response_model=List[TransportVehicleResponse])
async def list_vehicles(
    state: Optional[str] = Query(None),
    vehicle_type: Optional[str] = Query(None),
    available_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
):
    await _seed_vehicles_if_empty(db)
    query = select(TransportVehicle)
    if state and state.lower() != "all":
        query = query.where(TransportVehicle.state.ilike(f"%{state}%"))
    if vehicle_type and vehicle_type.lower() != "all":
        query = query.where(TransportVehicle.vehicle_type == vehicle_type)
    if available_only:
        query = query.where(TransportVehicle.is_available == True)

    res = await db.execute(query.order_by(desc(TransportVehicle.created_at)))
    return res.scalars().all()


@router.get("/my-vehicles", response_model=List[TransportVehicleResponse])
async def get_my_vehicles(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(TransportVehicle)
        .where(TransportVehicle.operator_user_id == current_user.id)
        .order_by(desc(TransportVehicle.created_at))
    )
    return res.scalars().all()


@router.post("/vehicles", response_model=TransportVehicleResponse, status_code=status.HTTP_201_CREATED)
async def register_vehicle(
    req: TransportVehicleCreate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == current_user.id))
    profile = prof_res.scalars().first()

    veh = TransportVehicle(
        id=str(uuid.uuid4()),
        operator_user_id=current_user.id,
        operator_name=(profile.business_name if profile else current_user.full_name),
        operator_phone=req.contact_phone or current_user.phone or (profile.phone if profile else "+91 90000 00000"),
        vehicle_name=req.vehicle_name.strip(),
        vehicle_type=req.vehicle_type.strip(),
        registration_number=req.registration_number.strip().upper(),
        capacity_mt=req.capacity_mt,
        base_location=req.base_location.strip(),
        district=req.district.strip(),
        state=req.state.strip(),
        operating_corridors=req.operating_corridors.strip(),
        rate_per_km=req.rate_per_km,
        base_fare=req.base_fare,
        is_reefer=req.is_reefer,
        is_available=True,
    )
    db.add(veh)
    await db.commit()
    await db.refresh(veh)
    await log_audit("register_transport_vehicle", current_user.id, profile.id if profile else None, "transport_vehicle", veh.id, req.model_dump())
    return veh


@router.patch("/vehicles/{vehicle_id}", response_model=TransportVehicleResponse)
async def update_vehicle(
    vehicle_id: str,
    req: TransportVehicleUpdate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(TransportVehicle).where(TransportVehicle.id == vehicle_id))
    veh = res.scalars().first()
    if not veh:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    if veh.operator_user_id and veh.operator_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only manage your own fleet vehicles.")
    for k, v in req.model_dump(exclude_unset=True).items():
        setattr(veh, k, v)
    await db.commit()
    await db.refresh(veh)
    return veh


@router.get("/bookings", response_model=List[TransportBookingResponse])
async def list_transport_bookings(
    scope: str = Query("all", description="all, open_loads, my_requests, operator_jobs"),
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(TransportBooking)
    if scope == "open_loads":
        query = query.where(TransportBooking.status == "open")
    elif scope == "my_requests" and current_user:
        query = query.where(TransportBooking.requester_user_id == current_user.id)
    elif scope == "operator_jobs" and current_user:
        query = query.where(
            (TransportBooking.operator_user_id == current_user.id)
            | (TransportBooking.status == "open")
        )
    res = await db.execute(query.order_by(desc(TransportBooking.created_at)))
    return res.scalars().all()


@router.post("/bookings", response_model=TransportBookingResponse, status_code=status.HTTP_201_CREATED)
async def create_transport_booking(
    req: TransportBookingCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    operator_id = None
    computed_fare = req.estimated_fare
    if req.vehicle_id:
        vr = await db.execute(select(TransportVehicle).where(TransportVehicle.id == req.vehicle_id))
        veh = vr.scalars().first()
        if not veh:
            raise HTTPException(status_code=404, detail="Selected transport vehicle not found.")
        operator_id = veh.operator_user_id
        if computed_fare is None:
            computed_fare = round(max(veh.base_fare, req.distance_km * veh.rate_per_km), 2)
    if computed_fare is None:
        computed_fare = round(max(2500.0, req.distance_km * 42.0), 2)

    booking = TransportBooking(
        id=str(uuid.uuid4()),
        vehicle_id=req.vehicle_id,
        operator_user_id=operator_id,
        requester_user_id=current_user.id,
        requester_name=req.requester_name.strip(),
        requester_phone=req.requester_phone.strip(),
        origin=req.origin.strip(),
        destination=req.destination.strip(),
        commodity=req.commodity.strip(),
        weight_mt=req.weight_mt,
        distance_km=req.distance_km,
        estimated_fare=computed_fare,
        pickup_date=req.pickup_date,
        notes=req.notes,
        status="open",
    )
    db.add(booking)
    await db.commit()
    await db.refresh(booking)
    return booking


@router.patch("/bookings/{booking_id}/status", response_model=TransportBookingResponse)
async def update_transport_booking_status(
    booking_id: str,
    req: TransportBookingStatusUpdate,
    current_user: User = Depends(require_verified_kyc),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(TransportBooking).where(TransportBooking.id == booking_id))
    booking = res.scalars().first()
    if not booking:
        raise HTTPException(status_code=404, detail="Transport booking not found.")

    valid = {"open", "accepted", "in_transit", "delivered", "cancelled"}
    if req.status not in valid:
        raise HTTPException(status_code=400, detail="Invalid transport booking status.")

    if req.status == "accepted" and booking.operator_user_id is None:
        booking.operator_user_id = current_user.id
    elif booking.operator_user_id and booking.operator_user_id != current_user.id and booking.requester_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Unauthorized to update this transport job.")

    booking.status = req.status
    await db.commit()
    await db.refresh(booking)
    return booking
