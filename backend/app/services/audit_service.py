"""Audit logging service for recording immutable system actions."""

from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.user import User


def log_audit(
    db: Session,
    *,
    actor: Optional[User],
    action: str,
    entity_type: str,
    entity_id: Optional[int],
    summary: str,
    details: Optional[Dict[str, Any]] = None,
) -> AuditLog:
    """Append an audit log entry within the current transaction."""
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_username=actor.username if actor else "system",
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        summary=summary,
        details_json=details,
    )
    db.add(entry)
    return entry
