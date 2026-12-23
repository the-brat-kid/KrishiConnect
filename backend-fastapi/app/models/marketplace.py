import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, DateTime, Text, ForeignKey, Integer
from sqlalchemy.orm import relationship
from app.core.database import Base


class BuyerDemand(Base):
    """Procurement demand posted by F&O Buyers or Small-Scale Industrialists by location."""
    __tablename__ = "buyer_demands"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    buyer_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    buyer_name = Column(String(150), nullable=False)
    buyer_company = Column(String(200), nullable=False)
    buyer_phone = Column(String(30), nullable=True)
    crop_name = Column(String(120), nullable=False, index=True)
    category = Column(String(80), default="Grains & Cereals")
    state = Column(String(100), nullable=False, index=True)
    district = Column(String(100), nullable=False, index=True)
    mandi_location = Column(String(200), nullable=False)
    quantity_quintals = Column(Float, nullable=False, default=100.0)
    target_price_per_quintal = Column(Float, nullable=False, default=2500.0)
    quality_grade = Column(String(80), default="FAQ / Grade-A")
    delivery_deadline = Column(String(40), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(40), default="open")  # open, bidding, awarded, closed
    created_at = Column(DateTime, default=datetime.utcnow)

    bids = relationship("MarketBid", back_populates="demand", cascade="all, delete-orphan", foreign_keys="MarketBid.demand_id")


class FarmerHarvestLot(Base):
    """Produce harvest lot listed by verified Farmers for F&O Buyers to inspect & bid on."""
    __tablename__ = "farmer_harvest_lots"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    farmer_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    farmer_name = Column(String(150), nullable=False)
    farmer_phone = Column(String(30), nullable=True)
    crop_name = Column(String(120), nullable=False, index=True)
    category = Column(String(80), default="Grains & Cereals")
    state = Column(String(100), nullable=False, index=True)
    district = Column(String(100), nullable=False, index=True)
    location = Column(String(200), nullable=False)
    quantity_quintals = Column(Float, nullable=False, default=50.0)
    min_bid_price_per_quintal = Column(Float, nullable=False, default=2400.0)
    quality_grade = Column(String(80), default="Grade-A")
    harvest_date = Column(String(40), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(40), default="open")  # open, awarded, sold
    created_at = Column(DateTime, default=datetime.utcnow)

    bids = relationship("MarketBid", back_populates="lot", cascade="all, delete-orphan", foreign_keys="MarketBid.lot_id")


class MarketBid(Base):
    """Two-way auction bid: F&O Buyer bidding on FarmerHarvestLot OR Farmer bidding to fulfill BuyerDemand."""
    __tablename__ = "market_bids"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    target_type = Column(String(30), nullable=False, index=True)  # "harvest_lot" | "buyer_demand"
    demand_id = Column(String(36), ForeignKey("buyer_demands.id", ondelete="CASCADE"), nullable=True, index=True)
    lot_id = Column(String(36), ForeignKey("farmer_harvest_lots.id", ondelete="CASCADE"), nullable=True, index=True)

    bidder_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    bidder_name = Column(String(150), nullable=False)
    bidder_role = Column(String(50), nullable=False)
    bidder_location = Column(String(150), default="India")
    bid_price_per_quintal = Column(Float, nullable=False)
    quantity_quintals = Column(Float, nullable=False)
    message = Column(Text, nullable=True)
    status = Column(String(30), default="pending")  # pending, accepted, rejected, outbid
    created_at = Column(DateTime, default=datetime.utcnow)

    demand = relationship("BuyerDemand", back_populates="bids", foreign_keys=[demand_id])
    lot = relationship("FarmerHarvestLot", back_populates="bids", foreign_keys=[lot_id])
