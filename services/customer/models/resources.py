from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import TYPE_CHECKING

from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


db = SQLAlchemy(model_class=Base)


class Customer(db.Model):
    __tablename__ = "customers"

    customer_id: Mapped[int] = mapped_column(
        "CustomerID", Integer, primary_key=True, autoincrement=True
    )
    name: Mapped[str] = mapped_column("Name", String(120), nullable=False)
    email: Mapped[str] = mapped_column(
        "Email", String(180), nullable=False, unique=True, index=True
    )
    password: Mapped[str] = mapped_column("Password", String(255), nullable=False)
    address: Mapped[str | None] = mapped_column("Address", String(255), nullable=True)

    # ER relationships anchored on CustomerID
    shopping_cart: Mapped[ShoppingCart | None] = relationship(
        back_populates="customer", uselist=False, cascade="all, delete-orphan"
    )
    orders: Mapped[list[Order]] = relationship(
        back_populates="customer", cascade="all, delete-orphan"
    )
    reviews: Mapped[list[ProductReview]] = relationship(
        back_populates="customer", cascade="all, delete-orphan"
    )

    def to_dict(self, *, include_password: bool = False) -> dict[str, object]:
        data: dict[str, object] = {
            "id": self.customer_id,
            "customerId": self.customer_id,
            "name": self.name,
            "email": self.email,
            "address": self.address or "",
        }
        if include_password:
            data["password"] = self.password
        return data


class ShoppingCart(db.Model):
    __tablename__ = "shopping_carts"
    __table_args__ = (
        UniqueConstraint("CustomerID", name="uq_shopping_carts_customer_id"),
    )

    cart_id: Mapped[int] = mapped_column(
        "CartID", Integer, primary_key=True, autoincrement=True
    )
    customer_id: Mapped[int] = mapped_column(
        "CustomerID",
        Integer,
        ForeignKey("customers.CustomerID", ondelete="CASCADE"),
        nullable=False,
    )

    customer: Mapped[Customer] = relationship(back_populates="shopping_cart")


class Order(db.Model):
    __tablename__ = "orders"
    __table_args__ = (Index("ix_orders_customer_id", "CustomerID"),)

    order_id: Mapped[int] = mapped_column(
        "OrderID", Integer, primary_key=True, autoincrement=True
    )
    customer_id: Mapped[int] = mapped_column(
        "CustomerID",
        Integer,
        ForeignKey("customers.CustomerID", ondelete="RESTRICT"),
        nullable=False,
    )
    order_date: Mapped[datetime] = mapped_column(
        "OrderDate",
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    total_amount: Mapped[Decimal] = mapped_column(
        "TotalAmount", Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    status: Mapped[str] = mapped_column(
        "Status", String(40), nullable=False, default="PENDING"
    )

    customer: Mapped[Customer] = relationship(back_populates="orders")


class ProductReview(db.Model):
    __tablename__ = "product_reviews"
    __table_args__ = (
        Index("ix_product_reviews_customer_id", "CustomerID"),
        Index("ix_product_reviews_product_id", "ProductID"),
    )

    review_id: Mapped[int] = mapped_column(
        "ReviewID", Integer, primary_key=True, autoincrement=True
    )
    # Kept as an indexed FK column here so migrations run cleanly even before
    # the product service's table is imported into the same metadata.
    product_id: Mapped[int] = mapped_column("ProductID", Integer, nullable=False)
    customer_id: Mapped[int] = mapped_column(
        "CustomerID",
        Integer,
        ForeignKey("customers.CustomerID", ondelete="CASCADE"),
        nullable=False,
    )
    rating: Mapped[int] = mapped_column("Rating", Integer, nullable=False)
    comment: Mapped[str | None] = mapped_column("Comment", Text, nullable=True)
    review_date: Mapped[datetime] = mapped_column(
        "ReviewDate",
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    customer: Mapped[Customer] = relationship(back_populates="reviews")


if TYPE_CHECKING:
    pass
