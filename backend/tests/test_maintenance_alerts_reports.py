"""Preventive maintenance, overdue alerts, lifecycle cost report, and audit tests."""

from tests.conftest import auth_header


def test_overdue_pm_sync_and_lifecycle_cost_report(client_and_db):
    client, _ = client_and_db
    viewer_headers = auth_header(client, "viewer", "Viewr@1234")

    # Dashboard KPIs reflect seeded overdue PM schedules & WOs
    dash_res = client.get("/api/v1/reports/dashboard", headers=viewer_headers)
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["total_assets"] >= 8
    assert dash["overdue_pm_schedules"] >= 2
    assert dash["pending_approval_work_orders"] >= 2

    # Lifecycle cost report aggregates acquisition + maintenance spend
    report_res = client.get("/api/v1/reports/lifecycle-cost", headers=viewer_headers)
    assert report_res.status_code == 200
    report = report_res.json()
    assert report["total_acquisition_cost_inr"] > 0
    assert report["total_maintenance_cost_inr"] > 0
    assert (
        round(report["total_acquisition_cost_inr"] + report["total_maintenance_cost_inr"], 2)
        == round(report["total_lifecycle_cost_inr"], 2)
    )

    # Audit log captures seeded and login events
    audit_res = client.get("/api/v1/audit-logs", headers=viewer_headers)
    assert audit_res.status_code == 200
    assert len(audit_res.json()) >= 2


def test_generate_work_order_from_pm_schedule(client_and_db):
    client, _ = client_and_db
    eng_headers = auth_header(client, "engineer", "Engnr@1234")

    sched_res = client.get("/api/v1/maintenance-schedules?overdue_only=true", headers=eng_headers)
    assert sched_res.status_code == 200
    overdue = sched_res.json()
    assert len(overdue) >= 1
    assert overdue[0]["is_overdue"] is True

    wo_res = client.post(
        f"/api/v1/maintenance-schedules/{overdue[0]['id']}/generate-work-order",
        headers=eng_headers,
    )
    assert wo_res.status_code == 201
    assert wo_res.json()["work_type"] == "PREVENTIVE"
    assert wo_res.json()["status"] == "PENDING_APPROVAL"
