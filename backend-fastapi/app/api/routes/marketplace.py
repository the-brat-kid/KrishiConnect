from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional
from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.marketplace import MarketplaceListing
from app.schemas.marketplace import ListingCreate, ListingResponse
from app.services.audit_service import log_audit

router = APIRouter()

@router.get("", response_model=List[ListingResponse])
async def get_listings(role_type: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    query = select(MarketplaceListing)
    if role_type:
        query = query.where(MarketplaceListing.role_type == role_type)
    result = await db.execute(query.order_by(MarketplaceListing.created_at.desc()))
    return result.scalars().all()

@router.post("", response_model=ListingResponse)
async def create_listing(
    req: ListingCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    listing = MarketplaceListing(
        user_id=current_user.id,
        role_type=req.role_type,
        title=req.title,
        category=req.category,
        location=req.location,
        quantity_or_capacity=req.quantity_or_capacity,
        price_or_rate=req.price_or_rate,
        contact_phone=req.contact_phone,
        status="Active"
    )
    db.add(listing)
    await db.commit()
    await db.refresh(listing)
    await log_audit("create_marketplace_listing", current_user.id, listing.id, "marketplace_listing", listing.id, req.model_dump())
    return listing
