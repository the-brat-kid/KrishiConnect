from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class TransportVehicleCreate(BaseModel):
    vehicle_name: str
    vehicle_type: str = "canter-14"
    registration_number: str
    capacity_mt: float = Field(..., gt=0)
    base_location: str
    district: str
    state: str = "Odisha"
    operating_corridors: str = "Pan-India APMC Corridors"
    rate_per_km: float = Field(..., gt=0)
    base_fare: float = Field(2000.0, ge=0)
    is_reefer: bool = False
    contact_phone: Optional[str] = None


class TransportVehicleUpdate(BaseModel):
    is_available: Optional[bool] = None
    rate_per_km: Optional[float] = None


class TransportVehicleResponse(BaseModel):
    id: str
    operator_user_id: Optional[str] = None
    operator_name: str
    operator_phone: str
    vehicle_name: str
    vehicle_type: str
    registration_number: str
    capacity_mt: float
    base_location: str
    district: str
    state: str
    operating_corridors: str
    rate_per_km: float
    base_fare: float
    is_reefer: bool
    is_available: bool
    created_at: datetime

    class Config:
        from_attributes = True


class TransportBookingCreate(BaseModel):
    vehicle_id: Optional[str] = None
    requester_name: str
    requester_phone: str
    origin: str
    destination: str
    commodity: str
    weight_mt: float = Field(..., gt=0)
    distance_km: float = Field(..., gt=0)
    estimated_fare: Optional[float] = None
    pickup_date: str
    notes: Optional[str] = None


class TransportBookingStatusUpdate(BaseModel):
    status: str = Field(..., description="open, accepted, in_transit, delivered, cancelled")


class TransportBookingResponse(BaseModel):
    id: str
    vehicle_id: Optional[str] = None
    operator_user_id: Optional[str] = None
    requester_user_id: Optional[str] = None
    requester_name: str
    requester_phone: str
    origin: str
    destination: str
    commodity: str
    weight_mt: float
    distance_km: float
    estimated_fare: float
    pickup_date: str
    notes: Optional[str] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
