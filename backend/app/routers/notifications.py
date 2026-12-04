"""Overdue alert and notification endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.notification import Notification
from app.models.user import User
from app.schemas import NotificationOut
from app.services.notification_service import sync_overdue_alerts

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Notification).filter(
        or_(
            Notification.user_id == current_user.id,
            Notification.target_role == current_user.role,
            (Notification.user_id.is_(None) & Notification.target_role.is_(None)),
        )
    )
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    return query.order_by(Notification.is_read.asc(), Notification.created_at.desc()).limit(100).all()


@router.post("/sync")
def trigger_alert_sync(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    """Run overdue preventive maintenance, overdue work-order, and warranty checks."""
    created = sync_overdue_alerts(db)
    db.commit()
    return {"created_notifications": created}


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return notif


@router.post("/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updated = (
        db.query(Notification)
        .filter(
            Notification.is_read.is_(False),
            or_(
                Notification.user_id == current_user.id,
                Notification.target_role == current_user.role,
                (Notification.user_id.is_(None) & Notification.target_role.is_(None)),
            ),
        )
        .update({"is_read": True}, synchronize_session=False)
    )
    db.commit()
    return {"marked_read": updated}
