from datetime import datetime
from pydantic import BaseModel, EmailStr
from typing import Optional, Union
from uuid import UUID

class UserBase(BaseModel):
    full_name: str
    email: EmailStr
    phone: Optional[str] = None

class UserCreate(UserBase):
    password: str
    business_name: Optional[str] = None
    business_type: str
    upi_id: Optional[str] = None
    gst_number: Optional[str] = None
    address: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    specialty: Optional[str] = None

class UserResponse(UserBase):
    id: Union[UUID, str]
    role: Optional[str] = "farmer"
    onboarding_completed: bool = True
    kyc_status: Optional[str] = "PENDING"
    kyc_method: Optional[str] = None
    kyc_masked_id: Optional[str] = None
    kyc_name: Optional[str] = None
    kyc_verified_at: Optional[datetime] = None
    kyc_document_filename: Optional[str] = None

    class Config:
        from_attributes = True
