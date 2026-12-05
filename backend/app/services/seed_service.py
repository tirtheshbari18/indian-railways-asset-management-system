"""Synthetic demonstration seed data generator (clearly labelled non-official demo records)."""

from datetime import date, datetime, timedelta, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.asset import Asset
from app.models.category import AssetCategory
from app.models.defect import Defect
from app.models.inspection import Inspection
from app.models.location import Location
from app.models.maintenance import MaintenanceSchedule
from app.models.user import User
from app.models.work_order import WorkOrder
from app.security import hash_password
from app.services.audit_service import log_audit
from app.services.csv_service import build_qr_payload
from app.services.notification_service import sync_overdue_alerts


def seed_demo_data(db: Session) -> bool:
    """
    Populate initial synthetic demonstration dataset if database has no users yet.
    Returns True if seeding ran, False if database was already populated.
    """
    if db.query(User).first() is not None:
        return False

    try:
        return _populate_demo_data(db)
    except IntegrityError:
        # Another concurrent serverless worker seeded demo data first.
        db.rollback()
        return False


def _populate_demo_data(db: Session) -> bool:

    today = date.today()

    # 1. Demo Users (covering all 5 RBAC roles)
    users = [
        User(
            username="admin",
            email="admin.demo@rams-demo.example.com",
            full_name="Arjun Verma (Demo Admin)",
            hashed_password=hash_password("Admin@1234"),
            role="ADMIN",
            department="IT & Asset Governance (Demo)",
        ),
        User(
            username="supervisor",
            email="supervisor.demo@rams-demo.example.com",
            full_name="Meera Iyer (Demo Sr. Divisional Engineer)",
            hashed_password=hash_password("Super@1234"),
            role="SUPERVISOR",
            department="Civil & Divisional Maintenance (Demo)",
        ),
        User(
            username="engineer",
            email="engineer.demo@rams-demo.example.com",
            full_name="Rohan Kulkarni (Demo Maintenance Engineer)",
            hashed_password=hash_password("Engnr@1234"),
            role="ENGINEER",
            department="Electrical & Traction (Demo)",
        ),
        User(
            username="inspector",
            email="inspector.demo@rams-demo.example.com",
            full_name="Priya Nair (Demo Field Inspector)",
            hashed_password=hash_password("Inspc@1234"),
            role="INSPECTOR",
            department="Permanent Way & Inspection (Demo)",
        ),
        User(
            username="viewer",
            email="viewer.demo@rams-demo.example.com",
            full_name="Siddharth Rao (Demo Audit Viewer)",
            hashed_password=hash_password("Viewr@1234"),
            role="VIEWER",
            department="Finance & Lifecycle Audit (Demo)",
        ),
    ]
    db.add_all(users)
    db.flush()

    admin_user, supervisor_user, engineer_user, inspector_user, _viewer_user = users

    # 2. Asset Categories (all 7 required railway infrastructure categories)
    categories = [
        AssetCategory(
            code="BLD",
            name="Buildings",
            description="Station buildings, concourse halls, maintenance sheds, and relay rooms.",
            default_lifespan_years=45,
        ),
        AssetCategory(
            code="BRG",
            name="Bridges",
            description="Steel girder bridges, ROBs, FOBs, culverts, and abutment structures.",
            default_lifespan_years=60,
        ),
        AssetCategory(
            code="TRK",
            name="Track Components",
            description="Rails, turnouts, switches, sleepers, and fastening assemblies (inventory/maintenance records).",
            default_lifespan_years=15,
        ),
        AssetCategory(
            code="SIG",
            name="Signalling Equipment (Inventory Only)",
            description="Inventory and maintenance records for point machines, axle counters, and signal posts.",
            default_lifespan_years=15,
            inventory_only_notice="INVENTORY RECORD ONLY: No interlocking, configuration, or operational control interface.",
        ),
        AssetCategory(
            code="ELC",
            name="Electrical Assets",
            description="Traction substations, 25kV transformers, OHE masts, DG backup sets, and UPS units.",
            default_lifespan_years=25,
        ),
        AssetCategory(
            code="MCH",
            name="Machinery",
            description="Workshop lathes, tamping machines, overhead cranes, and hydraulic jacks.",
            default_lifespan_years=20,
        ),
        AssetCategory(
            code="STN",
            name="Station Equipment",
            description="Escalators, lifts, water coolers, PA amplifiers, and passenger concourse utilities.",
            default_lifespan_years=15,
        ),
    ]
    db.add_all(categories)
    db.flush()
    cat_map = {c.code: c for c in categories}

    # 3. Synthetic Locations (explicitly marked as synthetic demo coordinates)
    locations = [
        Location(
            code="LOC-NDLS-DEMO",
            name="Northern Corridor Hub Yard (Synthetic Demo)",
            zone_label="Demo Zone North",
            division_label="Demo Division Alpha",
            location_type="TERMINAL_YARD",
            latitude=28.6419,
            longitude=77.2195,
            km_chainage="KM 0+000 (Demo)",
            is_synthetic_demo=True,
            data_provenance="SYNTHETIC_DEMO_DATA",
        ),
        Location(
            code="LOC-BCT-DEMO",
            name="Western Traction Depot & Workshop (Synthetic Demo)",
            zone_label="Demo Zone West",
            division_label="Demo Division Beta",
            location_type="DEPOT",
            latitude=18.9696,
            longitude=72.8193,
            km_chainage="KM 138+400 (Demo)",
            is_synthetic_demo=True,
            data_provenance="SYNTHETIC_DEMO_DATA",
        ),
        Location(
            code="LOC-HWH-DEMO",
            name="Eastern River Crossing & Sub-Station (Synthetic Demo)",
            zone_label="Demo Zone East",
            division_label="Demo Division Gamma",
            location_type="BRIDGE_SECTION",
            latitude=22.5839,
            longitude=88.3426,
            km_chainage="KM 412+120 (Demo)",
            is_synthetic_demo=True,
            data_provenance="SYNTHETIC_DEMO_DATA",
        ),
        Location(
            code="LOC-MAS-DEMO",
            name="Southern Coastal Concourse & Relay Annex (Synthetic Demo)",
            zone_label="Demo Zone South",
            division_label="Demo Division Delta",
            location_type="STATION",
            latitude=13.0827,
            longitude=80.2750,
            km_chainage="KM 275+900 (Demo)",
            is_synthetic_demo=True,
            data_provenance="SYNTHETIC_DEMO_DATA",
        ),
        Location(
            code="LOC-SBC-DEMO",
            name="Deccan Junction Maintenance Shed (Synthetic Demo)",
            zone_label="Demo Zone South-West",
            division_label="Demo Division Epsilon",
            location_type="WORKSHOP",
            latitude=12.9784,
            longitude=77.5714,
            km_chainage="KM 356+050 (Demo)",
            is_synthetic_demo=True,
            data_provenance="SYNTHETIC_DEMO_DATA",
        ),
    ]
    db.add_all(locations)
    db.flush()
    loc_map = {loc.code: loc for loc in locations}

    # 4. Synthetic Assets across all 7 categories
    assets_data = [
        dict(
            asset_code="DEMO-BLD-001",
            name="Main Concourse Administrative & Waiting Block (Demo)",
            category_id=cat_map["BLD"].id,
            location_id=loc_map["LOC-NDLS-DEMO"].id,
            owner_department="Civil Engineering",
            status="ACTIVE",
            condition="GOOD",
            manufacturer="Synthetic Civil Contractors",
            model_number="SCC-CONC-2016",
            serial_number="SN-BLD-001",
            installation_date=today - timedelta(days=3200),
            warranty_expiry=today + timedelta(days=365),
            warranty_provider="Synthetic Structural Care",
            acquisition_cost_inr=18500000.0,
            expected_lifespan_years=45,
            is_safety_critical_inventory=False,
            notes="Synthetic demo building asset for concourse structural upkeep.",
        ),
        dict(
            asset_code="DEMO-BRG-002",
            name="Open-Web Steel Girder River Bridge Span #3 (Demo)",
            category_id=cat_map["BRG"].id,
            location_id=loc_map["LOC-HWH-DEMO"].id,
            owner_department="Civil Engineering (Bridges)",
            status="ACTIVE",
            condition="FAIR",
            manufacturer="Synthetic Heavy Structurals",
            model_number="SHS-OWG-45M",
            serial_number="SN-BRG-002",
            installation_date=today - timedelta(days=5400),
            warranty_expiry=today - timedelta(days=120),
            warranty_provider="Expired Builder Warranty",
            acquisition_cost_inr=64000000.0,
            expected_lifespan_years=60,
            is_safety_critical_inventory=True,
            notes="Scheduled ultrasonic rivet & bearing inspection record (synthetic demo).",
        ),
        dict(
            asset_code="DEMO-TRK-003",
            name="60kg 1-in-12 Curved Switch Turnout Assembly (Demo)",
            category_id=cat_map["TRK"].id,
            location_id=loc_map["LOC-NDLS-DEMO"].id,
            owner_department="Permanent Way / Track",
            status="UNDER_MAINTENANCE",
            condition="POOR",
            manufacturer="Synthetic Rail Works",
            model_number="SRW-60KG-112",
            serial_number="SN-TRK-003",
            installation_date=today - timedelta(days=2600),
            warranty_expiry=today + timedelta(days=45),
            warranty_provider="Synthetic Rail Works",
            acquisition_cost_inr=3200000.0,
            expected_lifespan_years=15,
            is_safety_critical_inventory=True,
            notes="Tongue rail wear observed during synthetic demo inspection.",
        ),
        dict(
            asset_code="DEMO-SIG-004",
            name="Point Machine Mechanical Housing #14B (Inventory Record Only)",
            category_id=cat_map["SIG"].id,
            location_id=loc_map["LOC-MAS-DEMO"].id,
            owner_department="Signalling & Telecom (Inventory Only)",
            status="ACTIVE",
            condition="GOOD",
            manufacturer="Synthetic Signal Systems",
            model_number="SSS-PM-220-INV",
            serial_number="SN-SIG-004",
            installation_date=today - timedelta(days=1400),
            warranty_expiry=today + timedelta(days=60),
            warranty_provider="Synthetic Signal Systems",
            acquisition_cost_inr=920000.0,
            expected_lifespan_years=15,
            is_safety_critical_inventory=True,
            notes="Inventory and physical seal/housing maintenance record only; no interlocking control.",
        ),
        dict(
            asset_code="DEMO-ELC-005",
            name="25kV / 21.6 MVA Traction Power Transformer T1 (Demo)",
            category_id=cat_map["ELC"].id,
            location_id=loc_map["LOC-BCT-DEMO"].id,
            owner_department="Electrical & Traction",
            status="ACTIVE",
            condition="CRITICAL",
            manufacturer="Synthetic Power Transformers",
            model_number="SPT-25KV-21MVA",
            serial_number="SN-ELC-005",
            installation_date=today - timedelta(days=3800),
            warranty_expiry=today - timedelta(days=30),
            warranty_provider="Synthetic Power Care",
            acquisition_cost_inr=14200000.0,
            expected_lifespan_years=25,
            is_safety_critical_inventory=True,
            notes="Dissolved gas analysis warning logged in synthetic demo data.",
        ),
        dict(
            asset_code="DEMO-MCH-006",
            name="25-Ton Workshop EOT Overhead Crane Bay 2 (Demo)",
            category_id=cat_map["MCH"].id,
            location_id=loc_map["LOC-SBC-DEMO"].id,
            owner_department="Mechanical Workshop",
            status="ACTIVE",
            condition="EXCELLENT",
            manufacturer="Synthetic Crane & Hoist",
            model_number="SCH-EOT-25T",
            serial_number="SN-MCH-006",
            installation_date=today - timedelta(days=620),
            warranty_expiry=today + timedelta(days=840),
            warranty_provider="Synthetic Crane & Hoist",
            acquisition_cost_inr=5600000.0,
            expected_lifespan_years=20,
            is_safety_critical_inventory=False,
            notes="Annual load test certified in synthetic demo log.",
        ),
        dict(
            asset_code="DEMO-STN-007",
            name="Concourse Heavy-Duty Passenger Escalator Unit E2 (Demo)",
            category_id=cat_map["STN"].id,
            location_id=loc_map["LOC-MAS-DEMO"].id,
            owner_department="Electrical & Station Utilities",
            status="ACTIVE",
            condition="FAIR",
            manufacturer="Synthetic Vertical Mobility",
            model_number="SVM-HD-1000",
            serial_number="SN-STN-007",
            installation_date=today - timedelta(days=1900),
            warranty_expiry=today + timedelta(days=75),
            warranty_provider="Synthetic Vertical Mobility",
            acquisition_cost_inr=7800000.0,
            expected_lifespan_years=15,
            is_safety_critical_inventory=False,
            notes="Handrail tension adjustment due soon (synthetic demo).",
        ),
        dict(
            asset_code="DEMO-ELC-008",
            name="500 kVA Diesel Backup Generator Set #1 (Demo)",
            category_id=cat_map["ELC"].id,
            location_id=loc_map["LOC-NDLS-DEMO"].id,
            owner_department="Electrical & Station Utilities",
            status="OUT_OF_SERVICE",
            condition="POOR",
            manufacturer="Synthetic Gensets Pvt Ltd",
            model_number="SGP-500KVA",
            serial_number="SN-ELC-008",
            installation_date=today - timedelta(days=4100),
            warranty_expiry=today - timedelta(days=900),
            warranty_provider="Expired OEM",
            acquisition_cost_inr=4100000.0,
            expected_lifespan_years=18,
            is_safety_critical_inventory=False,
            notes="Alternator stator rewinding awaiting approval (synthetic demo).",
        ),
    ]

    asset_objs = []
    for item in assets_data:
        asset_objs.append(
            Asset(
                qr_payload=build_qr_payload(item["asset_code"]),
                data_provenance="SYNTHETIC_DEMO_DATA",
                created_by_id=admin_user.id,
                **item,
            )
        )
    db.add_all(asset_objs)
    db.flush()
    asset_map = {a.asset_code: a for a in asset_objs}

    # 5. Inspections
    inspections = [
        Inspection(
            asset_id=asset_map["DEMO-BRG-002"].id,
            inspector_id=inspector_user.id,
            inspection_date=today - timedelta(days=25),
            condition_observed="FAIR",
            findings="Minor surface oxidation on downstream gusset plate; rocker bearing grease intact.",
            measurements_json={"deflection_mm": 4.2, "corrosion_grade": "Level-1"},
            recommended_action="Schedule spot priming and epoxy coat in next quarter.",
            next_inspection_due=today + timedelta(days=155),
        ),
        Inspection(
            asset_id=asset_map["DEMO-TRK-003"].id,
            inspector_id=inspector_user.id,
            inspection_date=today - timedelta(days=9),
            condition_observed="POOR",
            findings="Gauge-face lateral wear of 7.5 mm on switch tongue rail; 2 loose elastic rail clips.",
            measurements_json={"gauge_mm": 1678.5, "lateral_wear_mm": 7.5},
            recommended_action="Raise corrective work order for tongue rail grinding/replacement.",
            next_inspection_due=today + timedelta(days=21),
        ),
        Inspection(
            asset_id=asset_map["DEMO-ELC-005"].id,
            inspector_id=engineer_user.id,
            inspection_date=today - timedelta(days=4),
            condition_observed="CRITICAL",
            findings="Transformer oil moisture at 34 ppm and elevated acetylene trace in DGA sample.",
            measurements_json={"oil_moisture_ppm": 34, "winding_temp_c": 78.4},
            recommended_action="Immediate oil filtration and bushing thermal scan.",
            next_inspection_due=today + timedelta(days=7),
        ),
    ]
    db.add_all(inspections)

    # 6. Defects
    defects = [
        Defect(
            defect_code="DEF-DEMO-001",
            asset_id=asset_map["DEMO-TRK-003"].id,
            reported_by_id=inspector_user.id,
            title="Switch Tongue Rail Wear Exceeds Threshold (Demo)",
            description="Observed 7.5mm lateral wear during routine walking inspection at yard entry.",
            severity="HIGH",
            status="WORK_ORDER_CREATED",
            detected_at=datetime.now(timezone.utc) - timedelta(days=9),
        ),
        Defect(
            defect_code="DEF-DEMO-002",
            asset_id=asset_map["DEMO-ELC-005"].id,
            reported_by_id=engineer_user.id,
            title="Elevated Moisture & DGA Gas Reading in 25kV Transformer (Demo)",
            description="Lab DGA test flags elevated acetylene and moisture requiring oil dehydration.",
            severity="CRITICAL",
            status="OPEN",
            detected_at=datetime.now(timezone.utc) - timedelta(days=4),
        ),
        Defect(
            defect_code="DEF-DEMO-003",
            asset_id=asset_map["DEMO-STN-007"].id,
            reported_by_id=inspector_user.id,
            title="Escalator Step Comb Plate Vibration (Demo)",
            description="Slight harmonic vibration noticed at upper landing comb plate.",
            severity="MEDIUM",
            status="UNDER_REVIEW",
            detected_at=datetime.now(timezone.utc) - timedelta(days=2),
        ),
    ]
    db.add_all(defects)
    db.flush()

    # 7. Preventive Maintenance Schedules (including overdue ones to trigger alert engine)
    schedules = [
        MaintenanceSchedule(
            asset_id=asset_map["DEMO-ELC-005"].id,
            title="Quarterly Transformer Oil BDV & Silica Gel Breather Check",
            frequency_days=90,
            last_performed_date=today - timedelta(days=105),
            next_due_date=today - timedelta(days=15),  # Overdue
            estimated_cost_inr=35000.0,
            checklist_notes="Check BDV (>60kV), oil level, silica gel color, and Buchholz relay.",
            assigned_department="Electrical & Traction",
            is_active=True,
            created_by_id=engineer_user.id,
        ),
        MaintenanceSchedule(
            asset_id=asset_map["DEMO-SIG-004"].id,
            title="Monthly Point Machine Housing Seal & Lubrication Check (Record Only)",
            frequency_days=30,
            last_performed_date=today - timedelta(days=36),
            next_due_date=today - timedelta(days=6),  # Overdue
            estimated_cost_inr=6500.0,
            checklist_notes="Verify external housing weatherproof gasket and record serial tag.",
            assigned_department="Signalling & Telecom (Inventory Only)",
            is_active=True,
            created_by_id=engineer_user.id,
        ),
        MaintenanceSchedule(
            asset_id=asset_map["DEMO-STN-007"].id,
            title="Monthly Escalator Safety Brake & Step Chain Lubrication",
            frequency_days=30,
            last_performed_date=today - timedelta(days=22),
            next_due_date=today + timedelta(days=8),
            estimated_cost_inr=18000.0,
            checklist_notes="Inspect skirt brushes, step chain tension, and emergency stop switch.",
            assigned_department="Electrical & Station Utilities",
            is_active=True,
            created_by_id=engineer_user.id,
        ),
        MaintenanceSchedule(
            asset_id=asset_map["DEMO-MCH-006"].id,
            title="Annual 25T EOT Crane Load & Wire Rope Certification",
            frequency_days=365,
            last_performed_date=today - timedelta(days=340),
            next_due_date=today + timedelta(days=25),
            estimated_cost_inr=42000.0,
            checklist_notes="Magnetic particle hook inspection, brake torque test, limit switches.",
            assigned_department="Mechanical Workshop",
            is_active=True,
            created_by_id=supervisor_user.id,
        ),
        MaintenanceSchedule(
            asset_id=asset_map["DEMO-BLD-001"].id,
            title="Semi-Annual Roof Drainage & Fire Hydrant Pressure Audit",
            frequency_days=180,
            last_performed_date=today - timedelta(days=150),
            next_due_date=today + timedelta(days=30),
            estimated_cost_inr=28000.0,
            checklist_notes="Clear rainwater downspouts, verify hydrant pressure gauge records.",
            assigned_department="Civil Engineering",
            is_active=True,
            created_by_id=supervisor_user.id,
        ),
    ]
    db.add_all(schedules)
    db.flush()

    # 8. Work Orders across lifecycle states (completed, in-progress, pending approval, overdue)
    work_orders = [
        WorkOrder(
            wo_number="WO-DEMO-2026-001",
            asset_id=asset_map["DEMO-MCH-006"].id,
            schedule_id=schedules[3].id,
            title="Annual Wire Rope Replacement & Crane Calibration (Demo)",
            description="Completed preventive hoist cable replacement and load cell check.",
            work_type="PREVENTIVE",
            priority="MEDIUM",
            status="CLOSED",
            estimated_cost_inr=125000.0,
            actual_cost_inr=118400.0,
            due_date=today - timedelta(days=20),
            requested_by_id=engineer_user.id,
            assigned_to_id=engineer_user.id,
            approved_by_id=supervisor_user.id,
            approved_at=datetime.now(timezone.utc) - timedelta(days=35),
            approval_notes="Approved under annual workshop safety budget.",
            completed_at=datetime.now(timezone.utc) - timedelta(days=21),
            completion_notes="Load tested at 125% SWL; no abnormalities.",
        ),
        WorkOrder(
            wo_number="WO-DEMO-2026-002",
            asset_id=asset_map["DEMO-TRK-003"].id,
            defect_id=defects[0].id,
            title="Switch Tongue Rail Replacement & Clip Fastening (Demo)",
            description="Replace worn 60kg tongue rail assembly and re-torque ERC fasteners.",
            work_type="CORRECTIVE",
            priority="HIGH",
            status="IN_PROGRESS",
            estimated_cost_inr=420000.0,
            due_date=today - timedelta(days=2),  # Overdue open WO
            requested_by_id=inspector_user.id,
            assigned_to_id=engineer_user.id,
            approved_by_id=supervisor_user.id,
            approved_at=datetime.now(timezone.utc) - timedelta(days=7),
            approval_notes="Approved for immediate track block execution.",
        ),
        WorkOrder(
            wo_number="WO-DEMO-2026-003",
            asset_id=asset_map["DEMO-ELC-008"].id,
            title="500 kVA DG Alternator Stator Rewinding (Demo)",
            description="Full stator rewinding, AVR replacement, and load bank testing.",
            work_type="CORRECTIVE",
            priority="HIGH",
            status="PENDING_APPROVAL",
            estimated_cost_inr=295000.0,
            due_date=today + timedelta(days=12),
            requested_by_id=engineer_user.id,
            assigned_to_id=engineer_user.id,
        ),
        WorkOrder(
            wo_number="WO-DEMO-2026-004",
            asset_id=asset_map["DEMO-ELC-005"].id,
            defect_id=defects[1].id,
            title="Emergency Transformer Oil Dehydration & Filtration (Demo)",
            description="Vacuum dehydration of 25kV transformer oil and secondary DGA verification.",
            work_type="EMERGENCY_REPAIR",
            priority="URGENT",
            status="PENDING_APPROVAL",
            estimated_cost_inr=185000.0,
            due_date=today + timedelta(days=3),
            requested_by_id=engineer_user.id,
        ),
        WorkOrder(
            wo_number="WO-DEMO-2026-005",
            asset_id=asset_map["DEMO-BRG-002"].id,
            title="Bridge Gusset Anti-Corrosive Epoxy Coating (Demo)",
            description="Surface grit cleaning and two-coat zinc-phosphate epoxy protection.",
            work_type="PREVENTIVE",
            priority="LOW",
            status="COMPLETED",
            estimated_cost_inr=210000.0,
            actual_cost_inr=198500.0,
            due_date=today - timedelta(days=45),
            requested_by_id=engineer_user.id,
            assigned_to_id=engineer_user.id,
            approved_by_id=supervisor_user.id,
            approved_at=datetime.now(timezone.utc) - timedelta(days=60),
            completed_at=datetime.now(timezone.utc) - timedelta(days=46),
            completion_notes="Coating DFT verified at 240 microns.",
        ),
    ]
    db.add_all(work_orders)
    db.flush()

    # 9. Sync overdue alerts & record initial audit entry
    sync_overdue_alerts(db, reference_date=today)
    log_audit(
        db,
        actor=admin_user,
        action="SYSTEM_SEED",
        entity_type="SYSTEM",
        entity_id=None,
        summary="Initialized synthetic demonstration dataset (locations, categories, 8 assets, schedules, defects, work orders).",
        details={"provenance": "SYNTHETIC_DEMO_DATA", "asset_count": len(asset_objs)},
    )
    db.commit()
    return True
