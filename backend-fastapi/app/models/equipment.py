import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, Integer, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.core.database import Base


class EquipmentListing(Base):
    __tablename__ = "equipment_listings"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    owner_name = Column(String(150), nullable=False, default="KhetiSetu Partner Hub")
    contact_phone = Column(String(30), nullable=False, default="+91 94370 12845")

    name = Column(String(200), nullable=False)
    brand = Column(String(100), nullable=False)
    model = Column(String(120), nullable=False, default="Standard")
    category = Column(String(50), nullable=False, index=True)  # tractors, harvesters, tillage, sowing, sprayers, irrigation
    power_hp = Column(String(80), nullable=True)
    specs = Column(Text, nullable=True)
    capacity = Column(String(120), nullable=True)

    price_per_hour = Column(Float, nullable=True)
    price_per_acre = Column(Float, nullable=True)
    price_per_day = Column(Float, nullable=True)
    primary_pricing = Column(String(20), default="hour")

    location = Column(String(200), nullable=False)
    district = Column(String(100), nullable=False, index=True)
    state = Column(String(100), nullable=False, default="Odisha")

    operator_included = Column(Boolean, default=True)
    fuel_policy = Column(String(30), default="operator")
    verified = Column(Boolean, default=True)
    rating = Column(Float, default=4.8)
    total_bookings = Column(Integer, default=0)
    is_available = Column(Boolean, default=True)
    status = Column(String(40), default="Available")  # Available, Booked, Maintenance
    created_at = Column(DateTime, default=datetime.utcnow)

    bookings = relationship("EquipmentBooking", back_populates="equipment", cascade="all, delete-orphan")


class EquipmentBooking(Base):
    __tablename__ = "equipment_bookings"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    equipment_id = Column(String(36), ForeignKey("equipment_listings.id", ondelete="CASCADE"), nullable=False, index=True)
    renter_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    farmer_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)

    equipment_name = Column(String(200), nullable=False)
    farmer_name = Column(String(150), nullable=False)
    farmer_phone = Column(String(30), nullable=False)
    village = Column(String(200), nullable=False)
    district = Column(String(100), nullable=False)

    pricing_unit = Column(String(20), default="hour")
    duration_units = Column(Integer, default=4)
    booking_date = Column(String(30), nullable=False)
    needs_operator = Column(Boolean, default=True)
    total_amount = Column(Float, nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(40), default="pending")  # pending, accepted, dispatched, completed, cancelled
    created_at = Column(DateTime, default=datetime.utcnow)

    equipment = relationship("EquipmentListing", back_populates="bookings")
