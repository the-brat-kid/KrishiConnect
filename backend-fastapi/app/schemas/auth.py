from pydantic import BaseModel, EmailStr
from typing import Optional
from app.schemas.user import UserResponse
from app.schemas.business_profile import BusinessProfileResponse

class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: Optional[str] = None
    switch_role: bool = False

class OtpSendRequest(BaseModel):
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    role: Optional[str] = None

class OtpVerifyRequest(BaseModel):
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    otp: str
    name: Optional[str] = None
    role: Optional[str] = None
    switch_role: bool = False

class FirebaseLoginRequest(BaseModel):
    id_token: str
    phone: Optional[str] = None
    name: Optional[str] = None
    role: Optional[str] = None
    switch_role: bool = False

class DemoLoginRequest(BaseModel):
    role: str = "farmer"

class GoogleLoginRequest(BaseModel):
    credential: Optional[str] = None
    id_token: Optional[str] = None
    access_token: Optional[str] = None
    role: Optional[str] = None
    switch_role: bool = False

class OnboardingRequest(BaseModel):
    role: str
    full_name: str
    phone: str
    business_name: Optional[str] = None
    state: str
    district: str
    address: Optional[str] = None
    gst_number: Optional[str] = None
    upi_id: Optional[str] = None
    specialty: Optional[str] = None

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str
    user: Optional[UserResponse] = None
    business_profile: Optional[BusinessProfileResponse] = None

class MeResponse(BaseModel):
    user: UserResponse
    business_profile: Optional[BusinessProfileResponse] = None

class RefreshRequest(BaseModel):
    refresh_token: str
