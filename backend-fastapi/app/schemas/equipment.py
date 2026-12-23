from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class EquipmentCreate(BaseModel):
    name: str
    brand: str
    model: str = "Standard"
    category: str = Field(..., description="tractors, harvesters, tillage, sowing, sprayers, irrigation")
    power_hp: Optional[str] = None
    specs: Optional[str] = None
    capacity: Optional[str] = None
    price_per_hour: Optional[float] = None
    price_per_acre: Optional[float] = None
    price_per_day: Optional[float] = None
    primary_pricing: str = "hour"
    location: str
    district: str
    state: str = "Odisha"
    operator_included: bool = True
    fuel_policy: str = "operator"
    contact_phone: Optional[str] = None


class EquipmentUpdate(BaseModel):
    is_available: Optional[bool] = None
    status: Optional[str] = None
    price_per_hour: Optional[float] = None
    price_per_acre: Optional[float] = None
    price_per_day: Optional[float] = None


class EquipmentResponse(BaseModel):
    id: str
    owner_user_id: Optional[str] = None
    owner_name: str
    contact_phone: str
    name: str
    brand: str
    model: str
    category: str
    power_hp: Optional[str] = None
    specs: Optional[str] = None
    capacity: Optional[str] = None
    price_per_hour: Optional[float] = None
    price_per_acre: Optional[float] = None
    price_per_day: Optional[float] = None
    primary_pricing: str
    location: str
    district: str
    state: str
    operator_included: bool
    fuel_policy: str
    verified: bool
    rating: float
    total_bookings: int
    is_available: bool
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class EquipmentBookingCreate(BaseModel):
    farmer_name: str
    farmer_phone: str
    village: str
    district: str
    pricing_unit: str = "hour"
    duration_units: int = Field(4, gt=0)
    booking_date: str
    needs_operator: bool = True
    notes: Optional[str] = None


class EquipmentBookingStatusUpdate(BaseModel):
    status: str = Field(..., description="pending, accepted, dispatched, completed, cancelled")


class EquipmentBookingResponse(BaseModel):
    id: str
    equipment_id: str
    renter_user_id: Optional[str] = None
    farmer_user_id: Optional[str] = None
    equipment_name: str
    farmer_name: str
    farmer_phone: str
    village: str
    district: str
    pricing_unit: str
    duration_units: int
    booking_date: str
    needs_operator: bool
    total_amount: float
    notes: Optional[str] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
