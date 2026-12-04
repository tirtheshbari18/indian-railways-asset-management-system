"""Work-order lifecycle, defect conversion, and role-based approval gate tests."""

from tests.conftest import auth_header


def test_work_order_approval_gate_and_full_lifecycle(client_and_db):
    client, _ = client_and_db
    insp_headers = auth_header(client, "inspector", "Inspc@1234")
    eng_headers = auth_header(client, "engineer", "Engnr@1234")
    sup_headers = auth_header(client, "supervisor", "Super@1234")

    # 1. Inspector reports defect and converts to work order
    def_res = client.post(
        "/api/v1/defects",
        headers=insp_headers,
        json={
            "asset_id": 1,
            "title": "Concourse Drainage Cracked Pipe",
            "description": "Hairline fracture in cast-iron downspout near concourse east.",
            "severity": "HIGH",
        },
    )
    assert def_res.status_code == 201
    defect_id = def_res.json()["id"]

    wo_res = client.post(f"/api/v1/defects/{defect_id}/create-work-order", headers=insp_headers)
    assert wo_res.status_code == 201
    wo_id = wo_res.json()["id"]
    assert wo_res.json()["status"] == "PENDING_APPROVAL"

    # 2. Engineer CANNOT approve work order (403 Forbidden)
    eng_approve = client.post(
        f"/api/v1/work-orders/{wo_id}/approve",
        headers=eng_headers,
        json={"decision": "APPROVE", "notes": "Trying self-approval"},
    )
    assert eng_approve.status_code == 403

    # 3. Supervisor approves work order
    sup_approve = client.post(
        f"/api/v1/work-orders/{wo_id}/approve",
        headers=sup_headers,
        json={"decision": "APPROVE", "notes": "Approved for immediate repair"},
    )
    assert sup_approve.status_code == 200
    assert sup_approve.json()["status"] == "APPROVED"

    # 4. Engineer starts and completes work order
    start_res = client.post(f"/api/v1/work-orders/{wo_id}/start", headers=eng_headers)
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "IN_PROGRESS"

    comp_res = client.post(
        f"/api/v1/work-orders/{wo_id}/complete",
        headers=eng_headers,
        json={
            "actual_cost_inr": 42500,
            "completion_notes": "Replaced cracked downspout and pressure tested.",
            "asset_condition_after": "GOOD",
        },
    )
    assert comp_res.status_code == 200
    assert comp_res.json()["status"] == "COMPLETED"
    assert comp_res.json()["actual_cost_inr"] == 42500

    # 5. Engineer cannot close; Supervisor closes
    eng_close = client.post(f"/api/v1/work-orders/{wo_id}/close", headers=eng_headers)
    assert eng_close.status_code == 403

    sup_close = client.post(f"/api/v1/work-orders/{wo_id}/close", headers=sup_headers)
    assert sup_close.status_code == 200
    assert sup_close.json()["status"] == "CLOSED"
