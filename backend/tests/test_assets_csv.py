"""Asset CRUD, QR payload generation, CSV import/export, and attachment tests."""

from tests.conftest import auth_header


def test_create_asset_generates_qr_payload_and_exports_csv(client_and_db):
    client, _ = client_and_db
    eng_headers = auth_header(client, "engineer", "Engnr@1234")

    res = client.post(
        "/api/v1/assets",
        headers=eng_headers,
        json={
            "asset_code": "TEST-ELC-999",
            "name": "Test OHE Auto Transformer",
            "category_id": 5,
            "location_id": 1,
            "owner_department": "Electrical & Traction",
            "acquisition_cost_inr": 1500000,
            "expected_lifespan_years": 25,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["asset_code"] == "TEST-ELC-999"
    assert data["qr_payload"] == "RAMS-ASSET:TEST-ELC-999"

    csv_res = client.get("/api/v1/assets/export/csv", headers=eng_headers)
    assert csv_res.status_code == 200
    assert "TEST-ELC-999" in csv_res.text


def test_csv_import_validates_rows_and_skips_duplicates(client_and_db):
    client, _ = client_and_db
    sup_headers = auth_header(client, "supervisor", "Super@1234")

    csv_content = (
        "asset_code,name,category_code,location_code,owner_department,status,condition,acquisition_cost_inr\n"
        "CSV-NEW-101,Imported Waiting Shelter,BLD,LOC-NDLS-DEMO,Civil Engineering,ACTIVE,GOOD,500000\n"
        "DEMO-BLD-001,Duplicate Existing Code,BLD,LOC-NDLS-DEMO,Civil Engineering,ACTIVE,GOOD,1000\n"
        "CSV-BAD-102,Unknown Category Row,NOPE,LOC-NDLS-DEMO,Civil Engineering,ACTIVE,GOOD,1000\n"
    )
    res = client.post(
        "/api/v1/assets/import/csv",
        headers=sup_headers,
        files={"file": ("import.csv", csv_content.encode("utf-8"), "text/csv")},
    )
    assert res.status_code == 200, res.text
    summary = res.json()
    assert summary["created_count"] == 1
    assert summary["skipped_count"] == 1
    assert summary["error_count"] == 1


def test_attachment_upload_download_and_extension_validation(client_and_db):
    client, _ = client_and_db
    eng_headers = auth_header(client, "engineer", "Engnr@1234")

    bad_res = client.post(
        "/api/v1/attachments",
        headers=eng_headers,
        data={"entity_type": "ASSET", "entity_id": "1"},
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_res.status_code == 400

    ok_res = client.post(
        "/api/v1/attachments",
        headers=eng_headers,
        data={"entity_type": "ASSET", "entity_id": "1", "description": "Inspection notes"},
        files={"file": ("notes.txt", b"Transformer test log OK", "text/plain")},
    )
    assert ok_res.status_code == 201, ok_res.text
    att_id = ok_res.json()["id"]

    dl_res = client.get(f"/api/v1/attachments/{att_id}/download", headers=eng_headers)
    assert dl_res.status_code == 200
    assert dl_res.content == b"Transformer test log OK"
