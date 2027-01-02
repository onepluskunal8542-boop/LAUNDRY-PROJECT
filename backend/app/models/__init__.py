"""SQLAlchemy ORM models (foundation subset; expanded alongside Phases 1–4)."""
from sqlalchemy import LargeBinary, CheckConstraint, DateTime, Integer, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

import uuid


class Base(DeclarativeBase):
    pass


class Shop(Base):
    __tablename__ = "shops"
    __table_args__ = (CheckConstraint("length(trim(name)) BETWEEN 1 AND 120", name="ck_shops_name"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="Asia/Kolkata")
    business_contact: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ShopSettings(Base):
    __tablename__ = "shop_settings"

    shop_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    receipt_header: Mapped[str] = mapped_column(String(200), nullable=False)
    receipt_footer: Mapped[str] = mapped_column(String(300), nullable=False)
    upi_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    upi_qr_storage_path: Mapped[str | None] = mapped_column(String(300), nullable=True)
    upi_qr_image: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    upi_qr_image_mime: Mapped[str | None] = mapped_column(String(20), nullable=True)
    upi_qr_image_updated_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    token_max: Mapped[int] = mapped_column(Integer, nullable=False, default=99999)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ShopMember(Base):
    __tablename__ = "shop_members"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shop_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, unique=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="owner")
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
