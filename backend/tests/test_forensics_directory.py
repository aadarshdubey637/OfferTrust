import pymupdf

from app.integrations.company_verification.registry import set_registry
from app.models import Organization
from app.models.enums import Role
from tests.helpers import auth, make_org, make_user, offer_pdf, upload


def _cand(client, email="c@example.com", name="Priya Sharma"):
    make_user(email, Role.CANDIDATE, name)
    return auth(client, email)


def _run(client, h, pdf, org=None):
    body = {"job_title": "Engineer"}
    if org:
        body["organization_id"] = str(org)
    o = client.post("/api/v1/offers", headers=h, json=body).json()
    upload(client, h, o["id"], pdf)
    v = client.get(f"/api/v1/offers/{o['id']}/verification", headers=h).json()
    return v, {c["check_type"]: c for c in v["checks"]}


def _codes(check):
    return {s["code"] for s in (check["details"] or {}).get("signals", [])}


def _reopen(pdf: bytes) -> pymupdf.Document:
    return pymupdf.open(stream=pdf, filetype="pdf")


# ---------------- document forensics ----------------
def test_clean_pdf_passes_forensics(client):
    _, c = _run(client, _cand(client), offer_pdf())
    assert c["DOCUMENT_FORENSICS"]["result"] == "PASS"
    assert "not proof" in c["DOCUMENT_FORENSICS"]["explanation"]


def test_editing_tool_and_incremental_save_are_flagged(client, tmp_path):
    path = tmp_path / "edited.pdf"
    path.write_bytes(offer_pdf())
    d = pymupdf.open(str(path))
    d.set_metadata({"producer": "iLovePDF", "creator": "iLovePDF"})
    d[0].insert_text((50, 800), "Amended compensation", fontsize=9)
    d.saveIncr()
    d.close()
    v, c = _run(client, _cand(client), path.read_bytes())
    assert c["DOCUMENT_FORENSICS"]["result"] == "WARN"
    assert {"EDITING_TOOL", "INCREMENTAL_UPDATE"} <= _codes(c["DOCUMENT_FORENSICS"])
    assert v["verification_status"] == "NEEDS_REVIEW"  # routed to a human, never auto-rejected


def test_hidden_white_text_and_mismatched_figure_font(client):
    d = _reopen(offer_pdf())
    d[0].insert_text((50, 700), "Guaranteed bonus 500,000", fontsize=10, color=(1, 1, 1))
    _, c = _run(client, _cand(client), d.tobytes())
    assert "HIDDEN_TEXT" in _codes(c["DOCUMENT_FORENSICS"]) and c["DOCUMENT_FORENSICS"]["result"] == "WARN"
    d = _reopen(offer_pdf())
    d[0].insert_text((300, 700), "INR 9,900,000", fontsize=10, fontname="cour")
    _, c = _run(client, _cand(client, "d@example.com"), d.tobytes())
    assert "NUMERIC_FONT_MISMATCH" in _codes(c["DOCUMENT_FORENSICS"])


def test_forensics_details_never_contain_document_text(client):
    d = _reopen(offer_pdf())
    d[0].insert_text((50, 700), "SECRETWORD 123456", fontsize=10, color=(1, 1, 1))
    _, c = _run(client, _cand(client), d.tobytes())
    assert "SECRETWORD" not in str(c)


# ---------------- sender identity ----------------
def test_sender_domain_matches_free_mail_and_mismatch(client):
    admin = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(admin, domain="acme.example")
    h = _cand(client)
    _, c = _run(client, h, offer_pdf(hr_email="rahul@acme.example"), org)
    assert c["SENDER_IDENTITY"]["result"] == "PASS"
    _, c = _run(client, h, offer_pdf(hr_email="hr@mail.acme.example", ref="X2"), org)
    assert c["SENDER_IDENTITY"]["result"] == "PASS"  # subdomain of the verified domain
    _, c = _run(client, h, offer_pdf(hr_email="recruiter.acme@gmail.com", ref="X3"), org)
    assert c["SENDER_IDENTITY"]["result"] == "WARN" and "free personal email" in c["SENDER_IDENTITY"]["explanation"]
    _, c = _run(client, h, offer_pdf(hr_email="hr@acme-careers.net", ref="X4"), org)
    assert c["SENDER_IDENTITY"]["result"] == "WARN" and "does not match" in c["SENDER_IDENTITY"]["explanation"]
    assert c["SENDER_IDENTITY"]["details"]["registry"] == "NOT_CONFIGURED"  # no registry is pretended to exist


def test_external_registry_is_optional_and_honest(client, db):
    admin = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(admin, domain="acme.example")
    row = db.get(Organization, org)
    row.registration_identifier = "U12345MH2020PTC123456"
    db.commit()

    class Registry:
        configured = True

        def __init__(self, rec):
            self.rec = rec

        def lookup(self, rid):
            return self.rec

    h = _cand(client)
    set_registry(Registry({"found": True, "legal_name": "Acme Technologies Pvt Ltd", "status": "ACTIVE"}))
    _, c = _run(client, h, offer_pdf(), org)
    assert c["SENDER_IDENTITY"]["result"] == "PASS" and c["SENDER_IDENTITY"]["details"]["registry"] == "MATCH"
    set_registry(Registry({"found": False}))
    _, c = _run(client, h, offer_pdf(ref="Y2"), org)
    assert c["SENDER_IDENTITY"]["result"] == "WARN" and c["SENDER_IDENTITY"]["details"]["registry"] == "NOT_FOUND"
    set_registry(Registry(None))  # lookup unavailable -> reported as unavailable, not as a pass or a failure
    _, c = _run(client, h, offer_pdf(ref="Y3"), org)
    assert c["SENDER_IDENTITY"]["details"]["registry"] == "UNAVAILABLE"
    set_registry(None)


def test_reviewer_can_acknowledge_forensics_warning(client):
    d = _reopen(offer_pdf())
    d[0].insert_text((50, 700), "x", fontsize=10, color=(1, 1, 1))
    h = _cand(client)
    o = client.post("/api/v1/offers", headers=h, json={"job_title": "Eng"}).json()
    upload(client, h, o["id"], d.tobytes())
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    hv = auth(client, "va@example.com")
    r = client.post(
        f"/api/v1/admin/offers/{o['id']}/review",
        headers=hv,
        json={
            "decision": "ACKNOWLEDGE_WARNINGS",
            "reason": "Reviewed: harmless watermark",
            "acknowledge": ["DOCUMENT_FORENSICS"],
        },
    )
    assert r.status_code == 200
    v = client.get(f"/api/v1/offers/{o['id']}/verification", headers=h).json()
    assert next(c for c in v["checks"] if c["check_type"] == "DOCUMENT_FORENSICS")["result"] == "INFO"


# ---------------- verified offers directory ----------------
def _issue(client, ha, org, email, title="Dev", ctc=None):
    make_user(email, Role.CANDIDATE, email.split("@")[0])
    body = {"organization_id": str(org), "candidate_email": email, "job_title": title, "location": "Pune"}
    if ctc:
        body["compensation"] = {"annual_ctc": ctc, "currency": "INR"}
    r = client.post("/api/v1/offers", headers=ha, json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_directory_groups_hides_small_groups_and_leaks_nothing(client):
    admin = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(admin)
    ha = auth(client, "admin@acme.example")
    for i in range(2):
        _issue(client, ha, org, f"c{i}@example.com", "Backend Developer", 100000 * (i + 1))
    _issue(client, ha, org, "solo@example.com", "Chief Mystery Officer", 999999)
    viewer = auth(client, "c0@example.com")
    r = client.get("/api/v1/directory/verified-offers", headers=viewer)
    assert r.status_code == 200
    body = r.json()
    assert (
        body["total"] == 1
        and body["items"][0]["role"] == "Backend Developer"
        and body["items"][0]["verified_offers"] == 2
    )
    assert body["items"][0]["compensation"] is None  # fewer than 5 samples
    raw = r.text
    for leak in ("c0@example.com", "c1@example.com", "solo@example.com", "Chief Mystery", "999999", "candidate_id"):
        assert leak not in raw, leak
    assert client.get("/api/v1/directory/verified-offers", params={"q": "backend"}, headers=viewer).json()["total"] == 1
    assert client.get("/api/v1/directory/verified-offers", params={"q": "nomatch"}, headers=viewer).json()["total"] == 0
    assert client.get("/api/v1/directory/verified-offers").status_code == 401


def test_directory_shows_compensation_range_only_with_enough_samples(client):
    admin = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(admin)
    ha = auth(client, "admin@acme.example")
    for i in range(5):
        _issue(client, ha, org, f"s{i}@example.com", "Data Engineer", 100000 * (i + 1))
    e = client.get("/api/v1/directory/verified-offers", headers=auth(client, "s0@example.com")).json()["items"][0]
    assert e["compensation"]["sample_size"] == 5 and e["compensation"]["median"] == 300000.0
    assert "min" not in e["compensation"] and "max" not in e["compensation"]  # no extremes that identify one person


def test_directory_excludes_withdrawn_and_unverified(client):
    admin = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(admin)
    ha = auth(client, "admin@acme.example")
    offers = [_issue(client, ha, org, f"w{i}@example.com", "QA Engineer") for i in range(2)]
    hv = auth(client, "w0@example.com")
    assert client.get("/api/v1/directory/verified-offers", headers=hv).json()["total"] == 1
    client.post(f"/api/v1/offers/{offers[0]['id']}/withdraw", headers=ha, json={})
    assert client.get("/api/v1/directory/verified-offers", headers=hv).json()["total"] == 0  # group drops below k
    other = make_user("o@unverified.example", Role.COMPANY_ADMIN)
    org2 = make_org(other, legal="Shell Co", domain="shell.example", status="UNVERIFIED")
    hs = auth(client, "o@unverified.example")
    for i in range(2):
        _issue(client, hs, org2, f"u{i}@example.com", "Analyst")
    assert client.get("/api/v1/directory/verified-offers", headers=hv).json()["total"] == 0
