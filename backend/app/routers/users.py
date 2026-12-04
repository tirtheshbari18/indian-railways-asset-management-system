"""User management endpoints (Admin only for mutations)."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.user import User
from app.schemas import UserCreate, UserOut, UserUpdate
from app.security import hash_password
from app.services.audit_service import log_audit

router = APIRouter(prefix="/users", tags=["Users & RBAC"])


@router.get("", response_model=List[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_roles(["ADMIN", "SUPERVISOR"])),
):
    return db.query(User).order_by(User.id.asc()).all()


@router.get("/assignees", response_model=List[UserOut])
def list_assignable_users(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    """Return active technical staff who can be assigned work orders."""
    return (
        db.query(User)
        .filter(User.is_active.is_(True), User.role.in_(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"]))
        .order_by(User.full_name.asc())
        .all()
    )


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles(["ADMIN"])),
):
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=409, detail=f"Username '{payload.username}' already exists.")
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=409, detail=f"Email '{payload.email}' already exists.")

    user = User(
        username=payload.username,
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        department=payload.department,
        is_active=True,
    )
    db.add(user)
    db.flush()
    log_audit(
        db,
        actor=admin,
        action="USER_CREATED",
        entity_type="USER",
        entity_id=user.id,
        summary=f"Created user '{user.username}' with role {user.role}.",
    )
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles(["ADMIN"])),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if payload.full_name is not None:
        user.full_name = payload.full_name
    if payload.role is not None:
        user.role = payload.role
    if payload.department is not None:
        user.department = payload.department
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.password is not None:
        user.hashed_password = hash_password(payload.password)

    log_audit(
        db,
        actor=admin,
        action="USER_UPDATED",
        entity_type="USER",
        entity_id=user.id,
        summary=f"Updated user '{user.username}' (role={user.role}, active={user.is_active}).",
    )
    db.commit()
    db.refresh(user)
    return user
