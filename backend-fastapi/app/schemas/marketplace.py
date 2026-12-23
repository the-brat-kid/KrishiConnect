from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

class ListingCreate(BaseModel):
    role_type: str = Field(..., description="fno_buyer, equipment_renter, cold_storage_operator, soil_lab, freight_operator")
    title: str
    category: str
    location: str
    quantity_or_capacity: Optional[str] = None
    price_or_rate: Optional[str] = None
    contact_phone: Optional[str] = None

class ListingResponse(BaseModel):
    id: int
    user_id: int
    role_type: str
    title: str
    category: str
    location: str
    quantity_or_capacity: Optional[str] = None
    price_or_rate: Optional[str] = None
    contact_phone: Optional[str] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
