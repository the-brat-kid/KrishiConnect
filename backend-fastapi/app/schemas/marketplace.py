from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class BuyerDemandCreate(BaseModel):
    crop_name: str
    category: str = "Grains & Cereals"
    state: str
    district: str
    mandi_location: str
    quantity_quintals: float = Field(..., gt=0)
    target_price_per_quintal: float = Field(..., gt=0)
    quality_grade: Optional[str] = "FAQ / Grade-A"
    delivery_deadline: Optional[str] = None
    notes: Optional[str] = None


class BuyerDemandResponse(BaseModel):
    id: str
    buyer_user_id: str
    buyer_name: str
    buyer_company: str
    buyer_phone: Optional[str] = None
    crop_name: str
    category: str
    state: str
    district: str
    mandi_location: str
    quantity_quintals: float
    target_price_per_quintal: float
    quality_grade: Optional[str] = None
    delivery_deadline: Optional[str] = None
    notes: Optional[str] = None
    status: str
    bid_count: int = 0
    created_at: datetime

    class Config:
        from_attributes = True


class FarmerHarvestLotCreate(BaseModel):
    crop_name: str
    category: str = "Grains & Cereals"
    state: str
    district: str
    location: str
    quantity_quintals: float = Field(..., gt=0)
    min_bid_price_per_quintal: float = Field(..., gt=0)
    quality_grade: str = "Grade-A"
    harvest_date: Optional[str] = None
    notes: Optional[str] = None


class FarmerHarvestLotResponse(BaseModel):
    id: str
    farmer_user_id: str
    farmer_name: str
    farmer_phone: Optional[str] = None
    farmer_kyc_verified: bool = False
    crop_name: str
    category: str
    state: str
    district: str
    location: str
    quantity_quintals: float
    min_bid_price_per_quintal: float
    quality_grade: str
    harvest_date: Optional[str] = None
    notes: Optional[str] = None
    status: str
    highest_bid: Optional[float] = None
    bid_count: int = 0
    created_at: datetime

    class Config:
        from_attributes = True


class MarketBidCreate(BaseModel):
    target_type: str = Field(..., description="harvest_lot or buyer_demand")
    lot_id: Optional[str] = None
    demand_id: Optional[str] = None
    bid_price_per_quintal: float = Field(..., gt=0)
    quantity_quintals: float = Field(..., gt=0)
    message: Optional[str] = None


class MarketBidStatusUpdate(BaseModel):
    status: str = Field(..., description="accepted or rejected")


class MarketBidResponse(BaseModel):
    id: str
    target_type: str
    demand_id: Optional[str] = None
    lot_id: Optional[str] = None
    bidder_user_id: str
    bidder_name: str
    bidder_role: str
    bidder_location: str
    bid_price_per_quintal: float
    quantity_quintals: float
    message: Optional[str] = None
    status: str
    crop_name: Optional[str] = None
    location_label: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
