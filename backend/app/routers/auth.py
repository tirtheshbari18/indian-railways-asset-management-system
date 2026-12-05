"""Authentication endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas import LoginRequest, TokenResponse, UserOut
from app.security import create_access_token, verify_password
from app.services.audit_service import log_audit

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate with username and password and receive a JWT access token."""
    username_clean = payload.username.strip()
    user = db.query(User).filter(User.username == username_clean).first()
    if not user:
        user = db.query(User).filter(func.lower(User.username) == username_clean.lower()).first()

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled. Contact an administrator.",
        )

    token = create_access_token(
        subject=user.username,
        role=user.role,
        extra_claims={"uid": user.id, "full_name": user.full_name},
    )
    log_audit(
        db,
        actor=user,
        action="USER_LOGIN",
        entity_type="USER",
        entity_id=user.id,
        summary=f"User '{user.username}' ({user.role}) signed in.",
    )
    db.commit()
    db.refresh(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the currently authenticated user profile."""
    return current_user
