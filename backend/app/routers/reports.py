"""Dashboard KPIs and lifecycle cost reporting endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas import DashboardSummary, LifecycleCostReport
from app.services.csv_service import export_lifecycle_report_csv
from app.services.lifecycle_service import compute_dashboard_summary, compute_lifecycle_cost_report

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


@router.get("/dashboard", response_model=DashboardSummary)
def get_dashboard_summary(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return compute_dashboard_summary(db)


@router.get("/lifecycle-cost", response_model=LifecycleCostReport)
def get_lifecycle_cost_report(
    category_id: Optional[int] = Query(default=None),
    department: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return compute_lifecycle_cost_report(db, category_id=category_id, department=department)


@router.get("/lifecycle-cost/csv")
def export_lifecycle_cost_csv(
    category_id: Optional[int] = Query(default=None),
    department: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    report = compute_lifecycle_cost_report(db, category_id=category_id, department=department)
    csv_data = export_lifecycle_report_csv(report)
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="rams_lifecycle_cost_report.csv"'},
    )
