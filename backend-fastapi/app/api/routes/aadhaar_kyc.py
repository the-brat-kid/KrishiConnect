import os
import re
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.services.aadhaar_kyc_service import (
    verify_and_decode_aadhaar_qr,
    extract_qr_from_image,
    validate_aadhaar_number,
    validate_pan_number,
)
from app.services.audit_service import log_audit

router = APIRouter()
unified_kyc_router = APIRouter()

MAX_KYC_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
MIN_KYC_FILE_SIZE = 100  # 100 Bytes minimum (cannot be blank/dummy)

ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
}


def validate_and_sanitize_kyc_file(file: UploadFile, file_bytes: bytes) -> str:
    """
    Mandatory KYC file upload validator:
    - Enforces presence and non-empty byte payload
    - Enforces size constraints (100B to 10MB)
    - Validates binary magic signatures (preventing executable masking)
    - Sanitizes filename to prevent directory traversal
    """
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mandatory KYC file missing. You must upload an authentic document file.",
        )

    size = len(file_bytes)
    if size < MIN_KYC_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Uploaded KYC document is too small ({size} bytes). Minimum required is {MIN_KYC_FILE_SIZE} bytes.",
        )
    if size > MAX_KYC_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded KYC document exceeds the maximum 10MB size limit ({size / (1024 * 1024):.1f}MB).",
        )

    is_valid_format = False
    if file_bytes.startswith(b"\xff\xd8\xff"):
        is_valid_format = True
    elif file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        is_valid_format = True
    elif file_bytes.startswith(b"RIFF") and len(file_bytes) >= 12 and file_bytes[8:12] == b"WEBP":
        is_valid_format = True
    elif file_bytes.startswith(b"%PDF-"):
        is_valid_format = True

    if not is_valid_format:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid KYC file format: File header does not match a valid JPEG, PNG, WebP image or PDF document.",
        )

    raw_name = os.path.basename(file.filename.replace("\\", "/"))
    clean_name = re.sub(r"[^a-zA-Z0-9_.-]", "_", raw_name)
    if not clean_name or clean_name.startswith("."):
        clean_name = f"kyc_document_{int(datetime.utcnow().timestamp())}.dat"

    return clean_name


class VerifyQrRequest(BaseModel):
    qr_data: str = Field(..., description="Numeric Base-10 BigInt payload extracted from Aadhaar Secure QR")


class AadhaarKycResponse(BaseModel):
    success: bool
    message: str
    status: str
    name: str
    dob: str
    gender: str
    pincode: str
    state: str
    district: str
    address: str
    reference_id: str
    photo_base64: Optional[str] = None
    verified_at: str
    document_filename: Optional[str] = None
    kyc_method: Optional[str] = "AADHAAR_QR"
    masked_id: Optional[str] = None


def _build_kyc_status_payload(current_user: User) -> dict:
    kyc_status = (current_user.kyc_status or "PENDING").upper()
    return {
        "success": True,
        "is_verified": kyc_status == "VERIFIED",
        "kyc_status": kyc_status,
        "kyc_method": current_user.kyc_method,
        "kyc_masked_id": current_user.kyc_masked_id,
        "kyc_verified_at": current_user.kyc_verified_at.isoformat() if current_user.kyc_verified_at else None,
        "kyc_name": current_user.kyc_name,
        "kyc_dob": current_user.kyc_dob,
        "kyc_pincode": current_user.kyc_pincode,
        "kyc_document_uploaded": bool(current_user.kyc_document_filename),
        "kyc_document_filename": current_user.kyc_document_filename,
        "kyc_document_uploaded_at": current_user.kyc_document_uploaded_at.isoformat() if current_user.kyc_document_uploaded_at else None,
    }


@unified_kyc_router.get("/status")
async def get_unified_kyc_status(current_user: User = Depends(get_current_user)):
    """Retrieve unified Aadhaar or PAN verification status for the signed-in user."""
    return _build_kyc_status_payload(current_user)


@unified_kyc_router.post("/pan/verify")
async def verify_pan_kyc(
    pan_number: str = Form(..., description="10-character Indian PAN number (e.g. ABCDE1234F)"),
    full_name: str = Form(..., description="Full name as printed on PAN card"),
    dob: str = Form(..., description="Date of birth or incorporation (DD/MM/YYYY or YYYY-MM-DD)"),
    file: UploadFile = File(..., description="Mandatory PAN card image or PDF"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Verify user identity via Indian PAN Card + mandatory document upload.
    Validates PAN syntax & entity type code, validates uploaded file magic bytes,
    checks cross-account deduplication, and marks user KYC VERIFIED.
    """
    if not full_name or len(full_name.strip()) < 2:
        raise HTTPException(status_code=400, detail="Full name as printed on PAN card is required.")
    if not dob or len(dob.strip()) < 4:
        raise HTTPException(status_code=400, detail="Date of birth / incorporation is required.")

    pan_info = validate_pan_number(pan_number)
    file_bytes = await file.read()
    clean_filename = validate_and_sanitize_kyc_file(file, file_bytes)

    existing_q = await db.execute(
        select(User).where(User.kyc_dedup_hash == pan_info["dedup_hash"], User.id != current_user.id)
    )
    if existing_q.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This PAN card is already verified with another KrishiConnect account.",
        )

    now = datetime.utcnow()
    current_user.kyc_status = "VERIFIED"
    current_user.kyc_method = "PAN"
    current_user.kyc_masked_id = pan_info["masked"]
    current_user.kyc_verified_at = now
    current_user.kyc_name = full_name.strip()
    current_user.kyc_dob = dob.strip()
    current_user.kyc_dedup_hash = pan_info["dedup_hash"]
    current_user.kyc_document_filename = clean_filename
    current_user.kyc_document_uploaded_at = now

    await db.commit()
    await db.refresh(current_user)

    await log_audit(
        "pan_kyc_verified",
        current_user.id,
        None,
        "user",
        current_user.id,
        {"method": "PAN", "entity_type": pan_info["entity_type"], "masked": pan_info["masked"], "filename": clean_filename},
    )

    return {
        "success": True,
        "message": f"PAN Card ({pan_info['masked']} • {pan_info['entity_type']}) verified successfully.",
        "status": current_user.kyc_status,
        "kyc_method": "PAN",
        "masked_id": pan_info["masked"],
        "entity_type": pan_info["entity_type"],
        "name": current_user.kyc_name,
        "dob": current_user.kyc_dob,
        "document_filename": clean_filename,
        "verified_at": now.isoformat(),
    }


@router.get("/status")
async def get_aadhaar_kyc_status(
    current_user: User = Depends(get_current_user),
):
    """Retrieve current user's Aadhaar/PAN KYC verification status & mandatory document status."""
    return _build_kyc_status_payload(current_user)


@router.post("/upload-document")
async def upload_mandatory_kyc_document(
    file: UploadFile = File(..., description="Mandatory official Aadhaar/e-Aadhaar document (JPEG, PNG, WebP, PDF)"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    file_bytes = await file.read()
    clean_filename = validate_and_sanitize_kyc_file(file, file_bytes)

    current_user.kyc_document_filename = clean_filename
    current_user.kyc_document_uploaded_at = datetime.utcnow()

    await db.commit()
    await db.refresh(current_user)

    await log_audit(
        "kyc_document_uploaded",
        current_user.id,
        None,
        "user",
        current_user.id,
        {"filename": clean_filename, "size_bytes": len(file_bytes)},
    )

    return {
        "success": True,
        "message": f"Mandatory KYC document '{clean_filename}' validated and recorded successfully.",
        "filename": clean_filename,
        "size_bytes": len(file_bytes),
        "uploaded_at": current_user.kyc_document_uploaded_at.isoformat(),
    }


@router.post("/verify-document")
async def verify_aadhaar_document_and_number(
    aadhaar_number: str = Form(..., description="12-digit Aadhaar number"),
    full_name: str = Form(..., description="Full name on Aadhaar card"),
    dob: str = Form(..., description="Date of birth (DD/MM/YYYY or YYYY-MM-DD)"),
    pincode: str = Form(..., description="6-digit residential pincode"),
    file: UploadFile = File(..., description="Mandatory Aadhaar front/e-Aadhaar image or PDF"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Verify user identity using UIDAI Verhoeff-checksummed 12-digit Aadhaar number
    plus mandatory Aadhaar document upload (JPEG/PNG/WebP/PDF).
    """
    if not full_name or len(full_name.strip()) < 2:
        raise HTTPException(status_code=400, detail="Full name as printed on Aadhaar card is required.")
    clean_pin = "".join(ch for ch in (pincode or "") if ch.isdigit())
    if len(clean_pin) != 6:
        raise HTTPException(status_code=400, detail="Valid 6-digit residential pincode is required.")

    aadhaar_info = validate_aadhaar_number(aadhaar_number)
    file_bytes = await file.read()
    clean_filename = validate_and_sanitize_kyc_file(file, file_bytes)

    existing_q = await db.execute(
        select(User).where(User.kyc_dedup_hash == aadhaar_info["dedup_hash"], User.id != current_user.id)
    )
    if existing_q.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Aadhaar identity is already verified with another KrishiConnect account.",
        )

    now = datetime.utcnow()
    current_user.kyc_status = "VERIFIED"
    current_user.kyc_method = "AADHAAR_DOC"
    current_user.kyc_masked_id = aadhaar_info["masked"]
    current_user.kyc_verified_at = now
    current_user.kyc_name = full_name.strip()
    current_user.kyc_dob = dob.strip()
    current_user.kyc_pincode = clean_pin
    current_user.kyc_dedup_hash = aadhaar_info["dedup_hash"]
    current_user.kyc_document_filename = clean_filename
    current_user.kyc_document_uploaded_at = now

    await db.commit()
    await db.refresh(current_user)

    await log_audit(
        "aadhaar_doc_kyc_verified",
        current_user.id,
        None,
        "user",
        current_user.id,
        {"method": "AADHAAR_DOC", "masked": aadhaar_info["masked"], "filename": clean_filename},
    )

    return {
        "success": True,
        "message": f"Aadhaar ({aadhaar_info['masked']}) verified via Verhoeff checksum & official document.",
        "status": current_user.kyc_status,
        "kyc_method": "AADHAAR_DOC",
        "masked_id": aadhaar_info["masked"],
        "name": current_user.kyc_name,
        "dob": current_user.kyc_dob,
        "pincode": current_user.kyc_pincode,
        "document_filename": clean_filename,
        "verified_at": now.isoformat(),
    }


@router.post("/verify-qr", response_model=AadhaarKycResponse)
async def verify_aadhaar_qr(
    payload: VerifyQrRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = verify_and_decode_aadhaar_qr(payload.qr_data)

    dedup_hash = result["dedup_hash"]
    existing_q = await db.execute(
        select(User).where(User.kyc_dedup_hash == dedup_hash, User.id != current_user.id)
    )
    if existing_q.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Aadhaar identity is already verified with another KrishiConnect account.",
        )

    masked_ref = f"QR-{result['reference_id'][-4:]}" if result.get("reference_id") else "UIDAI-QR"
    current_user.kyc_status = "VERIFIED"
    current_user.kyc_method = "AADHAAR_QR"
    current_user.kyc_masked_id = masked_ref
    current_user.kyc_verified_at = datetime.utcnow()
    current_user.kyc_name = result["name"]
    current_user.kyc_dob = result["dob"]
    current_user.kyc_pincode = result["pincode"]
    current_user.kyc_dedup_hash = dedup_hash

    await db.commit()
    await db.refresh(current_user)

    await log_audit(
        "aadhaar_kyc_verified",
        current_user.id,
        None,
        "user",
        current_user.id,
        {"method": "qr_camera_scan", "matched_cert": result["matched_certificate"]},
    )

    return AadhaarKycResponse(
        success=True,
        message="Aadhaar cryptographically verified against official UIDAI public key.",
        status=current_user.kyc_status,
        name=result["name"],
        dob=result["dob"],
        gender=result["gender"],
        pincode=result["pincode"],
        state=result["state"],
        district=result["district"],
        address=result["address"],
        reference_id=result["reference_id"],
        photo_base64=result["photo_base64"],
        verified_at=result["verified_at"],
        document_filename=current_user.kyc_document_filename,
        kyc_method="AADHAAR_QR",
        masked_id=masked_ref,
    )


@router.post("/verify-image", response_model=AadhaarKycResponse)
async def verify_aadhaar_image(
    file: UploadFile = File(..., description="Mandatory uploaded image containing Aadhaar Secure QR"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    image_bytes = await file.read()
    clean_filename = validate_and_sanitize_kyc_file(file, image_bytes)

    qr_text = extract_qr_from_image(image_bytes)
    result = verify_and_decode_aadhaar_qr(qr_text)

    dedup_hash = result["dedup_hash"]
    existing_q = await db.execute(
        select(User).where(User.kyc_dedup_hash == dedup_hash, User.id != current_user.id)
    )
    if existing_q.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Aadhaar identity is already verified with another KrishiConnect account.",
        )

    masked_ref = f"QR-{result['reference_id'][-4:]}" if result.get("reference_id") else "UIDAI-QR"
    current_user.kyc_status = "VERIFIED"
    current_user.kyc_method = "AADHAAR_QR"
    current_user.kyc_masked_id = masked_ref
    current_user.kyc_verified_at = datetime.utcnow()
    current_user.kyc_name = result["name"]
    current_user.kyc_dob = result["dob"]
    current_user.kyc_pincode = result["pincode"]
    current_user.kyc_dedup_hash = dedup_hash
    current_user.kyc_document_filename = clean_filename
    current_user.kyc_document_uploaded_at = datetime.utcnow()

    await db.commit()
    await db.refresh(current_user)

    await log_audit(
        "aadhaar_kyc_verified",
        current_user.id,
        None,
        "user",
        current_user.id,
        {"method": "image_upload_zxing", "matched_cert": result["matched_certificate"], "filename": clean_filename},
    )

    return AadhaarKycResponse(
        success=True,
        message="Aadhaar cryptographically verified against official UIDAI public key from uploaded document.",
        status=current_user.kyc_status,
        name=result["name"],
        dob=result["dob"],
        gender=result["gender"],
        pincode=result["pincode"],
        state=result["state"],
        district=result["district"],
        address=result["address"],
        reference_id=result["reference_id"],
        photo_base64=result["photo_base64"],
        verified_at=result["verified_at"],
        document_filename=clean_filename,
        kyc_method="AADHAAR_QR",
        masked_id=masked_ref,
    )
