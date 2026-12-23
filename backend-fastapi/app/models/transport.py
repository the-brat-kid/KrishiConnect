import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.core.database import Base


class TransportVehicle(Base):
    __tablename__ = "transport_vehicles"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    operator_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    operator_name = Column(String(150), nullable=False)
    operator_phone = Column(String(30), nullable=False)

    vehicle_name = Column(String(180), nullable=False)
    vehicle_type = Column(String(50), nullable=False, index=True)  # tata-ace, canter-14, truck-19, taurus-multi, reefer-cold
    registration_number = Column(String(40), nullable=False)
    capacity_mt = Column(Float, nullable=False, default=5.0)
    base_location = Column(String(200), nullable=False)
    district = Column(String(100), nullable=False, index=True)
    state = Column(String(100), nullable=False, default="Odisha")
    operating_corridors = Column(String(255), nullable=False, default="Pan-India APMC Corridors")
    rate_per_km = Column(Float, nullable=False, default=40.0)
    base_fare = Column(Float, nullable=False, default=2500.0)
    is_reefer = Column(Boolean, default=False)
    is_available = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    bookings = relationship("TransportBooking", back_populates="vehicle")


class TransportBooking(Base):
    __tablename__ = "transport_bookings"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    vehicle_id = Column(String(36), ForeignKey("transport_vehicles.id", ondelete="SET NULL"), nullable=True, index=True)
    operator_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    requester_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)

    requester_name = Column(String(150), nullable=False)
    requester_phone = Column(String(30), nullable=False)
    origin = Column(String(200), nullable=False)
    destination = Column(String(200), nullable=False)
    commodity = Column(String(150), nullable=False)
    weight_mt = Column(Float, nullable=False, default=5.0)
    distance_km = Column(Float, nullable=False, default=150.0)
    estimated_fare = Column(Float, nullable=False, default=7500.0)
    pickup_date = Column(String(30), nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(40), default="open")  # open, accepted, in_transit, delivered, cancelled
    created_at = Column(DateTime, default=datetime.utcnow)

    vehicle = relationship("TransportVehicle", back_populates="bookings")
