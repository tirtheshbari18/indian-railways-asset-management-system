"""Document and photo attachment upload/download endpoints."""

import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.asset import Asset
from app.models.attachment import ATTACHMENT_ENTITY_TYPES, Attachment
from app.models.defect import Defect
from app.models.inspection import Inspection
from app.models.user import User
from app.models.work_order import WorkOrder
from app.schemas import AttachmentOut
from app.services.audit_service import log_audit

router = APIRouter(prefix="/attachments", tags=["Attachments"])

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".txt",
    ".csv",
    ".json",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
}


def _verify_entity_exists(db: Session, entity_type: str, entity_id: int) -> None:
    model_map = {
        "ASSET": Asset,
        "INSPECTION": Inspection,
        "DEFECT": Defect,
        "WORK_ORDER": WorkOrder,
    }
    model = model_map.get(entity_type)
    if not model or db.query(model).filter(model.id == entity_id).first() is None:
        raise HTTPException(status_code=404, detail=f"{entity_type} #{entity_id} not found.")


@router.get("", response_model=List[AttachmentOut])
def list_attachments(
    entity_type: Optional[str] = Query(default=None),
    entity_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    query = db.query(Attachment)
    if entity_type:
        query = query.filter(Attachment.entity_type == entity_type.upper())
    if entity_id:
        query = query.filter(Attachment.entity_id == entity_id)
    return query.order_by(Attachment.created_at.desc()).all()


@router.post("", response_model=AttachmentOut, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    entity_type: str = Form(...),
    entity_id: int = Form(...),
    description: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    normalized_type = entity_type.strip().upper()
    if normalized_type not in ATTACHMENT_ENTITY_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid entity_type '{entity_type}'. Allowed: {', '.join(ATTACHMENT_ENTITY_TYPES)}",
        )
    _verify_entity_exists(db, normalized_type, entity_id)

    original_name = Path(file.filename or "upload.bin").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    contents = await file.read()
    if len(contents) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(contents) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File size exceeds maximum limit of {settings.MAX_UPLOAD_MB} MB.",
        )

    stored_name = f"{uuid.uuid4().hex}{ext}"
    target_path = settings.upload_path / stored_name
    target_path.write_bytes(contents)

    attachment = Attachment(
        entity_type=normalized_type,
        entity_id=entity_id,
        original_filename=original_name,
        stored_filename=stored_name,
        content_type=file.content_type or "application/octet-stream",
        file_size_bytes=len(contents),
        description=description,
        uploaded_by_id=actor.id,
    )
    db.add(attachment)
    db.flush()
    log_audit(
        db,
        actor=actor,
        action="ATTACHMENT_UPLOADED",
        entity_type=normalized_type,
        entity_id=entity_id,
        summary=f"Uploaded attachment '{original_name}' ({len(contents)} bytes).",
    )
    db.commit()
    db.refresh(attachment)
    return attachment


@router.get("/{attachment_id}/download")
def download_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    att = db.query(Attachment).filter(Attachment.id == attachment_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Attachment not found.")
    file_path = get_settings().upload_path / att.stored_filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Attachment file missing on server storage.")
    return FileResponse(
        path=str(file_path),
        media_type=att.content_type,
        filename=att.original_filename,
    )


@router.delete("/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    att = db.query(Attachment).filter(Attachment.id == attachment_id).first()
    if not att:
        raise HTTPException(status_code=404, detail="Attachment not found.")
    file_path = get_settings().upload_path / att.stored_filename
    if file_path.exists():
        file_path.unlink()
    orig_name = att.original_filename
    db.delete(att)
    log_audit(
        db,
        actor=actor,
        action="ATTACHMENT_DELETED",
        entity_type="ATTACHMENT",
        entity_id=attachment_id,
        summary=f"Deleted attachment '{orig_name}'.",
    )
    db.commit()
    return None
