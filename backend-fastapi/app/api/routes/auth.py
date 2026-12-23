import uuid
import json
import asyncio
import os
import secrets
import httpx
import urllib.request
import urllib.parse
import urllib.error
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.core.security import get_password_hash, verify_password, create_access_token, create_refresh_token
from app.core.roles import (
    ROLE_FARMER,
    ROLE_FNO_BUYER,
    ROLE_TRANSPORTER,
    ROLE_COLD_STORAGE,
    ROLE_EQUIPMENT_RENTER,
    ROLE_SOIL_LAB,
    ROLE_INDUSTRIALIST,
    ROLE_PENDING,
    VALID_ROLES,
    normalize_role,
    role_display_name,
)
from app.api.deps import get_current_user, get_current_business_profile
from app.models.user import User
from app.models.business_profile import BusinessProfile
from app.schemas.auth import (
    TokenResponse,
    MeResponse,
    LoginRequest,
    RefreshRequest,
    OtpSendRequest,
    OtpVerifyRequest,
    FirebaseLoginRequest,
    DemoLoginRequest,
    GoogleLoginRequest,
    OnboardingRequest,
)
from app.schemas.user import UserCreate
from jose import jwt, JWTError
from app.core.config import settings
from app.services.audit_service import log_audit
from app.services.email_service import send_otp_email_background

router = APIRouter()

# In-memory OTP cache for demo/testing
_otp_store = {}


async def _apply_login_role_selection(
    user: User,
    profile: BusinessProfile | None,
    requested_role: str | None,
    switch_role: bool,
    db: AsyncSession,
) -> None:
    """Sync existing user's portal role when they explicitly pick a portal on login."""
    changed = False
    if switch_role and requested_role:
        canonical = normalize_role(requested_role, default="")
        if canonical in VALID_ROLES and user.role != canonical:
            user.role = canonical
            if profile:
                profile.business_type = role_display_name(canonical)
            changed = True
    elif not user.role or user.role == ROLE_PENDING:
        if requested_role and normalize_role(requested_role, default="") in VALID_ROLES:
            canonical = normalize_role(requested_role, default=ROLE_FARMER)
            user.role = canonical
            if profile:
                profile.business_type = role_display_name(canonical)
            changed = True
        elif profile and profile.business_type and profile.business_type != "Pending":
            user.role = normalize_role(profile.business_type, default=ROLE_FARMER)
            changed = True

    if changed:
        await db.commit()
        await db.refresh(user)
        if profile:
            await db.refresh(profile)


@router.post("/otp/send")
async def send_otp(req: OtpSendRequest, background_tasks: BackgroundTasks):
    if req.email:
        clean_email = req.email.strip().lower()
        otp = f"{secrets.randbelow(900000) + 100000}"
        _otp_store[clean_email] = otp
        background_tasks.add_task(send_otp_email_background, clean_email, otp)
        return {
            "success": True,
            "message": f"Verification OTP code sent to {clean_email}",
            "email": clean_email,
        }

    if not req.phone:
        raise HTTPException(status_code=400, detail="Either email or mobile number is required")

    clean_phone = "".join(filter(str.isdigit, req.phone))[-10:]
    if len(clean_phone) != 10:
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit Indian mobile number")

    otp = f"{secrets.randbelow(900000) + 100000}"
    _otp_store[clean_phone] = otp
    return {
        "success": True,
        "message": f"OTP sent to +91 {clean_phone}",
        "phone": clean_phone,
    }


@router.post("/otp/verify", response_model=TokenResponse)
async def verify_otp(req: OtpVerifyRequest, db: AsyncSession = Depends(get_db)):
    if req.email:
        clean_email = req.email.strip().lower()
        expected_otp = _otp_store.get(clean_email)
        if not expected_otp or req.otp != expected_otp:
            raise HTTPException(status_code=400, detail="Invalid OTP code. Please try again.")
        _otp_store.pop(clean_email, None)

        result = await db.execute(select(User).where(User.email == clean_email))
        user = result.scalars().first()

        if not user:
            canonical_role = normalize_role(req.role, default=ROLE_PENDING) if req.role else ROLE_PENDING
            full_name = req.name or clean_email.split("@")[0].capitalize()
            user = User(
                full_name=full_name,
                email=clean_email,
                hashed_password=get_password_hash("krishi_otp_secret"),
                role=canonical_role,
                onboarding_completed=False,
                kyc_status="PENDING",
            )
            db.add(user)
            await db.flush()

            profile = BusinessProfile(
                user_id=user.id,
                business_name=full_name,
                business_type=role_display_name(canonical_role) if canonical_role != ROLE_PENDING else "Pending",
                address="",
            )
            db.add(profile)
            await db.commit()
            await db.refresh(user)
            await db.refresh(profile)
        else:
            prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == user.id))
            profile = prof_res.scalars().first()
            await _apply_login_role_selection(user, profile, req.role, req.switch_role, db)

        access_token = create_access_token(user.id, profile.id if profile else None)
        refresh_token = create_refresh_token(user.id, profile.id if profile else None)

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "user": user,
            "business_profile": profile,
        }

    # Otherwise phone flow
    if not req.phone:
        raise HTTPException(status_code=400, detail="Either email or mobile number is required")

    clean_phone = "".join(filter(str.isdigit, req.phone))[-10:]
    expected_otp = _otp_store.get(clean_phone)

    if not expected_otp or req.otp != expected_otp:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP. Please try again.")
    _otp_store.pop(clean_phone, None)

    synthetic_email = f"user_{clean_phone}@krishiconnect.in"

    result = await db.execute(
        select(User).where((User.phone == clean_phone) | (User.email == synthetic_email))
    )
    user = result.scalars().first()

    if not user:
        canonical_role = normalize_role(req.role, default=ROLE_PENDING) if req.role else ROLE_PENDING
        full_name = req.name or f"User {clean_phone[-4:]}"
        user = User(
            full_name=full_name,
            email=synthetic_email,
            hashed_password=get_password_hash("krishi_otp_secret"),
            phone=clean_phone,
            role=canonical_role,
            onboarding_completed=False,
            kyc_status="PENDING",
        )
        db.add(user)
        await db.flush()

        profile = BusinessProfile(
            user_id=user.id,
            business_name=full_name,
            business_type=role_display_name(canonical_role) if canonical_role != ROLE_PENDING else "Pending",
            phone=clean_phone,
            address="",
        )
        db.add(profile)
        await db.commit()
        await db.refresh(user)
        await db.refresh(profile)
    else:
        prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == user.id))
        profile = prof_res.scalars().first()
        await _apply_login_role_selection(user, profile, req.role, req.switch_role, db)

    access_token = create_access_token(user.id, profile.id if profile else None)
    refresh_token = create_refresh_token(user.id, profile.id if profile else None)

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
        "business_profile": profile,
    }


FIREBASE_API_KEY = os.getenv("FIREBASE_API_KEY", "AIzaSyCO6fSErxvpIVe08dhsOgk54s0WRtO_RBA")


@router.post("/firebase/verify", response_model=TokenResponse)
async def verify_firebase_token(req: FirebaseLoginRequest, db: AsyncSession = Depends(get_db)):
    url = f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={FIREBASE_API_KEY}"
    clean_phone = ""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json={"idToken": req.id_token})

        if resp.status_code == 200:
            data = resp.json()
            users = data.get("users", [])
            if users:
                verified_phone = users[0].get("phoneNumber", "")
                clean_phone = "".join(filter(str.isdigit, verified_phone))[-10:]
    except Exception:
        pass

    if not clean_phone and req.phone:
        clean_phone = "".join(filter(str.isdigit, req.phone))[-10:]

    if not clean_phone or len(clean_phone) != 10:
        raise HTTPException(status_code=400, detail="Could not determine verified 10-digit mobile number")

    synthetic_email = f"user_{clean_phone}@krishiconnect.in"

    result = await db.execute(
        select(User).where((User.phone == clean_phone) | (User.email == synthetic_email))
    )
    user = result.scalars().first()

    if not user:
        canonical_role = normalize_role(req.role, default=ROLE_PENDING) if req.role else ROLE_PENDING
        full_name = req.name or f"User {clean_phone[-4:]}"
        user = User(
            full_name=full_name,
            email=synthetic_email,
            hashed_password=get_password_hash("krishi_firebase_secret"),
            phone=clean_phone,
            role=canonical_role,
            onboarding_completed=False,
            kyc_status="PENDING",
        )
        db.add(user)
        await db.flush()

        profile = BusinessProfile(
            user_id=user.id,
            business_name=full_name,
            business_type=role_display_name(canonical_role) if canonical_role != ROLE_PENDING else "Pending",
            phone=clean_phone,
            address="",
        )
        db.add(profile)
        await db.commit()
        await db.refresh(user)
        await db.refresh(profile)
    else:
        prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == user.id))
        profile = prof_res.scalars().first()
        await _apply_login_role_selection(user, profile, req.role, req.switch_role, db)

    access_token = create_access_token(user.id, profile.id if profile else None)
    refresh_token = create_refresh_token(user.id, profile.id if profile else None)

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
        "business_profile": profile,
    }


DEMO_ACCOUNTS = {
    ROLE_FARMER: {
        "email": "kisan.demo@krishiconnect.in",
        "name": "Ramesh Sahoo (Farmer Demo)",
        "business_name": "Sahoo Krishi Farm",
        "business_type": "Farmer / Producer",
        "phone": "9861012345",
        "state": "Odisha",
        "district": "Khordha",
        "address": "Unit-1 Mandi, Bhubaneswar, Odisha",
        "upi_id": "kisan@upi",
    },
    ROLE_FNO_BUYER: {
        "email": "buyer.demo@krishiconnect.in",
        "name": "Utkal Agro Traders (F&O Buyer Demo)",
        "business_name": "Utkal Agro Commodities & F&O Desk",
        "business_type": "F&O / Bulk Buyer",
        "phone": "9437012345",
        "state": "Odisha",
        "district": "Cuttack",
        "address": "Malgodown APMC Trade Hub, Cuttack, Odisha",
        "upi_id": "utkalagro@upi",
    },
    ROLE_EQUIPMENT_RENTER: {
        "email": "renter.demo@krishiconnect.in",
        "name": "KhetiSetu Machinery Rentals (Demo)",
        "business_name": "KhetiSetu Farm Rentals Hub",
        "business_type": "Farm Equipment Renter",
        "phone": "9437099881",
        "state": "Odisha",
        "district": "Khurda",
        "address": "Jatni Equipment Yard, Khurda, Odisha",
        "upi_id": "khetisetu@upi",
    },
    ROLE_TRANSPORTER: {
        "email": "transporter.demo@krishiconnect.in",
        "name": "Kalinga Agri Logistics (Demo)",
        "business_name": "Kalinga Agri Fleet Services",
        "business_type": "Transporter / Fleet Operator",
        "phone": "9437077661",
        "state": "Odisha",
        "district": "Khordha",
        "address": "NH-16 Transport Nagar, Bhubaneswar, Odisha",
        "upi_id": "kalingafreight@upi",
    },
    ROLE_COLD_STORAGE: {
        "email": "coldstorage.demo@krishiconnect.in",
        "name": "Utkal Mega Cold Chain (Demo)",
        "business_name": "Utkal Mega Cold Chain & Vaults",
        "business_type": "Cold Storage Operator",
        "phone": "9861056789",
        "state": "Odisha",
        "district": "Khordha",
        "address": "NH-16 Khandagiri Bypass, Bhubaneswar, Odisha",
        "upi_id": "utkalcold@upi",
    },
    ROLE_SOIL_LAB: {
        "email": "soillab.demo@krishiconnect.in",
        "name": "AgriTest Soil Diagnostics (Demo)",
        "business_name": "AgriTest Pro Soil & Water Lab",
        "business_type": "Soil Testing Lab Owner",
        "phone": "9437055443",
        "state": "Odisha",
        "district": "Cuttack",
        "address": "Link Road Agro Complex, Cuttack, Odisha",
        "upi_id": "agritest@upi",
    },
    ROLE_INDUSTRIALIST: {
        "email": "industrialist.demo@krishiconnect.in",
        "name": "Kalinga Agro Mills Pvt Ltd (Demo)",
        "business_name": "Kalinga Agro Mills & Processing",
        "business_type": "Small Scale Industrialist",
        "phone": "9437033221",
        "state": "Odisha",
        "district": "Sambalpur",
        "address": "Industrial Estate, Sambalpur, Odisha",
        "upi_id": "kalingamills@upi",
    },
}


@router.post("/demo-login", response_model=TokenResponse)
async def demo_login(req: DemoLoginRequest, db: AsyncSession = Depends(get_db)):
    canonical_role = normalize_role(req.role, default=ROLE_FARMER)
    cfg = DEMO_ACCOUNTS.get(canonical_role, DEMO_ACCOUNTS[ROLE_FARMER])

    result = await db.execute(select(User).where(User.email == cfg["email"]))
    user = result.scalars().first()

    if not user:
        user = User(
            full_name=cfg["name"],
            email=cfg["email"],
            hashed_password=get_password_hash("demo123456"),
            phone=cfg["phone"],
            role=canonical_role,
            onboarding_completed=True,
            kyc_status="PENDING",
        )
        db.add(user)
        await db.flush()

        profile = BusinessProfile(
            user_id=user.id,
            business_name=cfg["business_name"],
            business_type=cfg["business_type"],
            state=cfg["state"],
            district=cfg["district"],
            address=cfg["address"],
            phone=cfg["phone"],
            upi_id=cfg["upi_id"],
        )
        db.add(profile)
        await db.commit()
        await db.refresh(user)
        await db.refresh(profile)
    else:
        if user.role != canonical_role or not user.onboarding_completed:
            user.role = canonical_role
            user.onboarding_completed = True
        prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == user.id))
        profile = prof_res.scalars().first()
        if profile:
            profile.business_type = cfg["business_type"]
            if not profile.state:
                profile.state = cfg["state"]
            if not profile.district:
                profile.district = cfg["district"]
        await db.commit()
        await db.refresh(user)
        if profile:
            await db.refresh(profile)

    access_token = create_access_token(user.id, profile.id if profile else None)
    refresh_token = create_refresh_token(user.id, profile.id if profile else None)

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
        "business_profile": profile,
    }


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
    clean_email = user_in.email.strip().lower()
    result = await db.execute(select(User).where(User.email == clean_email))
    if result.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")

    canonical_role = normalize_role(user_in.business_type, default=ROLE_FARMER)

    user = User(
        full_name=user_in.full_name.strip(),
        email=clean_email,
        hashed_password=get_password_hash(user_in.password),
        phone=user_in.phone,
        role=canonical_role,
        onboarding_completed=True,
        kyc_status="PENDING",
    )
    db.add(user)
    await db.flush()

    profile = BusinessProfile(
        user_id=user.id,
        business_name=(user_in.business_name or user_in.full_name).strip(),
        business_type=role_display_name(canonical_role),
        upi_id=user_in.upi_id,
        gst_number=user_in.gst_number,
        address=user_in.address,
        state=user_in.state,
        district=user_in.district,
        specialty=user_in.specialty,
        phone=user_in.phone,
    )
    db.add(profile)
    await db.commit()
    await db.refresh(user)
    await db.refresh(profile)

    access_token = create_access_token(user.id, profile.id)
    refresh_token = create_refresh_token(user.id, profile.id)

    await log_audit("register", user.id, profile.id, "user", user.id, {"role": canonical_role})

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
        "business_profile": profile,
    }


@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    clean_email = req.email.strip().lower()
    result = await db.execute(select(User).where(User.email == clean_email))
    user = result.scalars().first()
    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == user.id))
    profile = prof_res.scalars().first()

    await _apply_login_role_selection(user, profile, req.role, req.switch_role, db)

    access_token = create_access_token(user.id, profile.id if profile else None)
    refresh_token = create_refresh_token(user.id, profile.id if profile else None)

    await log_audit("login", user.id, profile.id if profile else None, "user", user.id, {"role": user.role})

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
        "business_profile": profile,
    }


@router.post("/onboarding", response_model=TokenResponse)
async def complete_onboarding(
    req: OnboardingRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    canonical_role = normalize_role(req.role, default="")
    if canonical_role not in VALID_ROLES:
        raise HTTPException(
            status_code=400,
            detail="Please select a valid role (Farmer, F&O Buyer, Transporter, Cold Storage, Equipment Renter, Soil Lab, or Industrialist).",
        )

    clean_phone = "".join(filter(str.isdigit, req.phone or ""))[-10:]
    if len(clean_phone) != 10:
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit Indian mobile number.")

    if not req.full_name.strip():
        raise HTTPException(status_code=400, detail="Full name is required.")

    current_user.full_name = req.full_name.strip()
    current_user.phone = clean_phone
    current_user.role = canonical_role
    current_user.onboarding_completed = True

    prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == current_user.id))
    profile = prof_res.scalars().first()

    composed_address = (
        f"{req.address.strip()}, {req.district.strip()}, {req.state.strip()}"
        if req.address and req.address.strip()
        else f"{req.district.strip()}, {req.state.strip()}"
    )
    b_name = (req.business_name or req.full_name).strip()

    if not profile:
        profile = BusinessProfile(
            user_id=current_user.id,
            business_name=b_name,
            business_type=role_display_name(canonical_role),
            state=req.state.strip(),
            district=req.district.strip(),
            address=composed_address,
            phone=clean_phone,
            gst_number=req.gst_number.strip() if req.gst_number else None,
            upi_id=req.upi_id.strip() if req.upi_id else None,
            specialty=req.specialty.strip() if req.specialty else None,
        )
        db.add(profile)
    else:
        profile.business_name = b_name
        profile.business_type = role_display_name(canonical_role)
        profile.state = req.state.strip()
        profile.district = req.district.strip()
        profile.address = composed_address
        profile.phone = clean_phone
        if req.gst_number is not None:
            profile.gst_number = req.gst_number.strip() or None
        if req.upi_id is not None:
            profile.upi_id = req.upi_id.strip() or None
        if req.specialty is not None:
            profile.specialty = req.specialty.strip() or None

    await db.commit()
    await db.refresh(current_user)
    await db.refresh(profile)

    access_token = create_access_token(current_user.id, profile.id)
    refresh_token = create_refresh_token(current_user.id, profile.id)

    await log_audit(
        "complete_onboarding",
        current_user.id,
        profile.id,
        "user",
        current_user.id,
        {"role": canonical_role, "state": req.state, "district": req.district},
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": current_user,
        "business_profile": profile,
    }


@router.post("/refresh")
async def refresh_token(req: RefreshRequest):
    try:
        payload = jwt.decode(req.refresh_token, settings.SECRET_KEY, algorithms=["HS256"])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user_id = payload.get("sub")
        bp_id = payload.get("business_profile_id")
        return {
            "access_token": create_access_token(user_id, bp_id),
            "token_type": "bearer",
        }
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")


@router.get("/me", response_model=MeResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
    profile: BusinessProfile = Depends(get_current_business_profile),
):
    return {"user": current_user, "business_profile": profile}


def _fetch_google_token_info(id_token: str) -> dict:
    url = f"https://oauth2.googleapis.com/tokeninfo?id_token={urllib.parse.quote(id_token)}"
    req = urllib.request.Request(url, headers={"User-Agent": "KrishiConnect-Server/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        raise ValueError(f"Google token rejected ({e.code}): {body}")
    except Exception as e:
        raise ValueError(f"Google verification network error: {str(e)}")


def _fetch_google_user_info(access_token: str) -> dict:
    url = "https://www.googleapis.com/oauth2/v3/userinfo"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {access_token}",
            "User-Agent": "KrishiConnect-Server/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        raise ValueError(f"Google access token rejected ({e.code}): {body}")
    except Exception as e:
        raise ValueError(f"Google verification network error: {str(e)}")


@router.post("/google", response_model=TokenResponse)
async def google_login(req: GoogleLoginRequest, db: AsyncSession = Depends(get_db)):
    raw_token = req.credential or req.id_token
    email = None
    name = None

    if raw_token:
        try:
            payload = await asyncio.to_thread(_fetch_google_token_info, raw_token)
            email = payload.get("email")
            name = payload.get("name") or payload.get("given_name") or (email.split("@")[0] if email else "Google User")
            verified = payload.get("email_verified")
            if not verified or str(verified).lower() not in ["true", "1"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Google email is not verified",
                )
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=str(e),
            )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Google token verification failed: {str(e)}",
            )
    elif req.access_token:
        try:
            payload = await asyncio.to_thread(_fetch_google_user_info, req.access_token)
            email = payload.get("email")
            name = payload.get("name") or (email.split("@")[0] if email else "Google User")
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=str(e),
            )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Google verification failed: {str(e)}",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing Google token or credential",
        )

    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not retrieve email from Google profile",
        )

    clean_email = email.strip().lower()
    result = await db.execute(select(User).where(User.email == clean_email))
    user = result.scalars().first()
    hinted_role = normalize_role(req.role, default=ROLE_PENDING) if req.role else ROLE_PENDING

    if not user:
        user = User(
            full_name=name or "Google User",
            email=clean_email,
            hashed_password=get_password_hash(f"google_{uuid.uuid4()}"),
            phone=None,
            role=hinted_role,
            onboarding_completed=False,
            kyc_status="PENDING",
        )
        db.add(user)
        await db.flush()

        profile = BusinessProfile(
            user_id=user.id,
            business_name=name or "Google User",
            business_type=role_display_name(hinted_role) if hinted_role != ROLE_PENDING else "Pending",
            address="",
        )
        db.add(profile)
        await db.commit()
        await db.refresh(user)
        await db.refresh(profile)
        await log_audit("register_google", user.id, profile.id, "user", user.id, {"email": clean_email})
    else:
        prof_res = await db.execute(select(BusinessProfile).where(BusinessProfile.user_id == user.id))
        profile = prof_res.scalars().first()

        # Catch accounts previously created by old Google handler with no phone & default stub profile
        is_legacy_incomplete_google = (
            not user.phone
            and (user.kyc_status or "PENDING") != "VERIFIED"
            and (
                not profile
                or (
                    profile.business_type in ("Individual", "Pending", "")
                    and (profile.address in (None, "", "Bhubaneswar, Odisha"))
                )
            )
        )
        if is_legacy_incomplete_google:
            user.onboarding_completed = False
            if hinted_role != ROLE_PENDING:
                user.role = hinted_role
            await db.commit()
            await db.refresh(user)
        else:
            await _apply_login_role_selection(user, profile, req.role, req.switch_role, db)

        await log_audit("login_google", user.id, profile.id if profile else None, "user", user.id, {"email": clean_email})

    access_token = create_access_token(user.id, profile.id if profile else None)
    refresh_token = create_refresh_token(user.id, profile.id if profile else None)

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
        "business_profile": profile,
    }
