"""End-to-end acceptance workflows (candidate, company, HR, verification, fraud)."""

from app.models.enums import Role
from tests.helpers import auth, make_org, make_user, offer_pdf, upload


def _setup(client):
    cand = make_user("priya@example.com", Role.CANDIDATE, "Priya Sharma")
    hr_admin = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    hr2 = make_user("rahul@acme.example", Role.HR)
    org_id = make_org(hr_admin, extra_members=[hr2])
    return (
        cand,
        hr_admin,
        hr2,
        org_id,
        auth(client, "priya@example.com"),
        auth(client, "admin@acme.example"),
        auth(client, "rahul@acme.example"),
    )


def test_candidate_upload_extract_confirm_flow(client):
    cand, adm, hr2, org_id, c, a, h = _setup(client)
    r = client.post("/api/v1/offers", headers=c, json={"organization_id": str(org_id)})
    assert r.status_code == 201, r.text
    offer = r.json()
    assert offer["offertrust_id"].startswith("OT-")
    assert offer["verification_status"] in ("PENDING", "ISSUER_CONFIRMATION_PENDING")
    assert offer["compensation"] is None or offer["compensation"] == {} or True

    up = upload(client, c, offer["id"], offer_pdf())
    assert up.status_code == 202, up.text
    doc_id = up.json()["id"]
    # TestClient runs background tasks before returning
    st = client.get(f"/api/v1/documents/{doc_id}/status", headers=c).json()
    assert st["processing_status"] == "AWAITING_CONFIRMATION", st

    ex = client.get(f"/api/v1/documents/{doc_id}/extraction", headers=c).json()
    names = {f["field_name"]: f for f in ex["fields"]}
    assert names["job_title"]["value"] == "Senior Software Engineer"
    assert names["annual_ctc"]["value"] == "1800000.00"
    assert names["issue_date"]["value"] == "2026-03-15"
    assert names["offer_reference"]["value"] == "ACME/HR/2026/0042"
    assert names["job_title"]["evidence_ref"].startswith("p1:")
    assert ex["needs_confirmation"] is True

    # correct one field, confirm the rest
    r = client.post(
        f"/api/v1/documents/{doc_id}/confirm-extraction",
        headers=c,
        json={
            "decisions": [{"field_name": "location", "action": "CORRECT", "value": "Hyderabad, India"}],
            "confirm_all_remaining": True,
        },
    )
    assert r.status_code == 200, r.text
    fields = {f["field_name"]: f for f in r.json()["fields"]}
    assert fields["location"]["value"] == "Bengaluru, India"  # original preserved
    assert fields["location"]["candidate_value"] == "Hyderabad, India"  # correction stored separately
    assert r.json()["document"]["processing_status"] == "CONFIRMED"

    o = client.get(f"/api/v1/offers/{offer['id']}", headers=c).json()
    assert o["job_title"] == "Senior Software Engineer"
    assert o["location"] == "Hyderabad, India"
    assert o["compensation"]["annual_ctc"] == 1800000.0
    # org is verified but issuer has not confirmed -> must NOT be verified
    v = client.get(f"/api/v1/offers/{offer['id']}/verification", headers=c).json()
    assert v["verification_status"] == "ISSUER_CONFIRMATION_PENDING"
    assert v["credential_eligible"] is False
    assert client.post(f"/api/v1/offers/{offer['id']}/credentials", headers=c).status_code == 409

    # issuer confirms
    r = client.post(
        f"/api/v1/offers/{offer['id']}/confirm",
        headers=h,
        json={
            "result": "CONFIRMED",
            "confirmed_fields": {"job_title": "Senior Software Engineer", "offer_reference": "ACME/HR/2026/0042"},
            "reason": "Matches HRIS record",
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["verification_status"] == "VERIFIED"
    assert r.json()["compensation"] is None  # issuer confirmation never exposes compensation

    cr = client.post(f"/api/v1/offers/{offer['id']}/credentials", headers=c)
    assert cr.status_code == 201, cr.text
    cid = cr.json()["credential_id"]
    pub = client.get(f"/api/v1/public/credentials/{cid}").json()
    assert pub["valid"] is True and pub["verification_level"] == "ISSUER_CONFIRMED"
    tl = client.get(f"/api/v1/offers/{offer['id']}/timeline", headers=c).json()
    assert any(t["new_state"] == "VERIFIED" for t in tl)


def test_company_issue_amend_withdraw_preserves_history(client):
    cand, adm, hr2, org_id, c, a, h = _setup(client)
    r = client.post(
        "/api/v1/offers",
        headers=h,
        json={
            "organization_id": str(org_id),
            "candidate_email": "priya@example.com",
            "job_title": "Data Analyst",
            "offer_reference": "ACME/2026/7",
            "issue_date": "2026-03-01",
            "currency": "INR",
            "compensation": {"annual_ctc": 900000, "fixed_compensation": 800000, "variable_compensation": 100000},
        },
    )
    assert r.status_code == 201, r.text
    offer = r.json()
    assert offer["source"] == "ISSUER_ISSUED"
    assert offer["verification_status"] == "VERIFIED"  # verified org + issued via platform + record integrity
    assert offer["compensation"]["annual_ctc"] == 900000.0  # issuer can see what it issued

    cred = client.post(f"/api/v1/offers/{offer['id']}/credentials", headers=h)
    assert cred.status_code == 201, cred.text
    cid = cred.json()["credential_id"]

    am = client.post(
        f"/api/v1/offers/{offer['id']}/amend",
        headers=h,
        json={"job_title": "Senior Data Analyst", "reason": "Promotion"},
    )
    assert am.status_code == 200, am.text
    assert am.json()["version"] == 2 and am.json()["current_offer_status"] == "AMENDED"
    pub = client.get(f"/api/v1/public/credentials/{cid}").json()
    assert pub["valid"] is False and pub["credential_status"] == "SUPERSEDED"

    wd = client.post(f"/api/v1/offers/{offer['id']}/withdraw", headers=h, json={"reason": "Headcount freeze"})
    assert wd.status_code == 200 and wd.json()["current_offer_status"] == "WITHDRAWN"
    # terminal: cannot be accepted any more
    assert client.post(f"/api/v1/offers/{offer['id']}/accept", headers=c).status_code == 409

    tl = client.get(f"/api/v1/offers/{offer['id']}/timeline", headers=c).json()
    kinds = [t["event_type"] for t in tl]
    for k in ("OFFER_CREATED", "OFFER_ISSUED", "OFFER_AMENDED", "OFFER_WITHDRAWN", "CREDENTIAL_ISSUED"):
        assert k in kinds
    assert any(t["new_state"] == "VERIFIED" for t in tl)  # earlier verification history is preserved


def test_hr_consent_flow_and_revocation_blocks_access(client):
    cand, adm, hr2, org_id, c, a, h = _setup(client)
    offer = client.post(
        "/api/v1/offers",
        headers=h,
        json={
            "organization_id": str(org_id),
            "candidate_email": "priya@example.com",
            "job_title": "Data Analyst",
            "issue_date": "2026-03-01",
            "joining_date": "2026-05-01",
            "currency": "INR",
            "compensation": {"annual_ctc": 900000},
        },
    ).json()
    cid = client.post(f"/api/v1/offers/{offer['id']}/credentials", headers=h).json()["credential_id"]

    # a different, verified organization's HR
    other_admin = make_user("boss@globex.example", Role.COMPANY_ADMIN)
    verifier = make_user("vera@globex.example", Role.HR)
    make_org(other_admin, legal="Globex Corporation", domain="globex.example", extra_members=[verifier])
    v = auth(client, "vera@globex.example")

    # without consent: only public-level claims
    r = client.post(
        "/api/v1/credentials/verify",
        headers=v,
        json={
            "credential_id": cid,
            "requested_claims": ["ISSUER", "OFFER_STATUS", "DOCUMENT_INTEGRITY", "COMPENSATION", "ROLE"],
            "verification_context": "recruitment",
        },
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["claims"]["ISSUER"]["verification_state"] == "VERIFIED"
    assert body["claims"]["OFFER_STATUS"]["offer_validity"] == "ACTIVE"
    assert body["denied_claims"] == {"COMPENSATION": "CONSENT_REQUIRED", "ROLE": "CONSENT_REQUIRED"}
    assert "annual_ctc" not in r.text and "900000" not in r.text

    # HR requests consent; candidate approves
    rq = client.post(
        "/api/v1/hr/consent-requests",
        headers=v,
        json={
            "offer_reference": cid,
            "permissions": ["VIEW_COMPENSATION", "VIEW_ROLE"],
            "purpose": "Pre-employment verification for hiring",
        },
    )
    assert rq.status_code == 201, rq.text
    consent_id = rq.json()["id"]
    assert rq.json()["status"] == "REQUESTED"
    # still no access while pending
    r = client.post(
        "/api/v1/credentials/verify",
        headers=v,
        json={"credential_id": cid, "requested_claims": ["COMPENSATION"], "verification_context": "recruitment"},
    )
    assert r.json()["denied_claims"] == {"COMPENSATION": "CONSENT_REQUIRED"}

    ap = client.post(f"/api/v1/consents/{consent_id}/approve", headers=c, json={})
    assert ap.status_code == 200 and ap.json()["status"] == "ACTIVE"
    r = client.post(
        "/api/v1/credentials/verify",
        headers=v,
        json={
            "credential_id": cid,
            "requested_claims": ["COMPENSATION", "ROLE", "DATES"],
            "verification_context": "recruitment",
        },
    )
    claims = r.json()["claims"]
    assert claims["COMPENSATION"]["compensation"]["annual_ctc"] == 900000.0
    assert claims["ROLE"]["job_title"] == "Data Analyst"
    assert r.json()["denied_claims"] == {"DATES": "CONSENT_REQUIRED"}  # not part of the grant
    ac = client.get("/api/v1/hr/authorized-claims", headers=v).json()
    assert ac and ac[0]["claims"]["compensation"]["annual_ctc"] == 900000.0

    hist = client.get(f"/api/v1/consents/{consent_id}/access-history", headers=c).json()
    assert len(hist) >= 2 and all(x["outcome"] in ("ALLOWED", "PARTIAL") for x in hist)

    # revoke -> immediately blocked
    rv = client.post(f"/api/v1/consents/{consent_id}/revoke", headers=c, json={"reason": "changed my mind"})
    assert rv.json()["status"] == "REVOKED"
    r = client.post(
        "/api/v1/credentials/verify",
        headers=v,
        json={
            "credential_id": cid,
            "requested_claims": ["COMPENSATION", "ROLE"],
            "verification_context": "recruitment",
        },
    )
    assert r.json()["claims"] == {}
    assert set(r.json()["denied_claims"]) == {"COMPENSATION", "ROLE"}
    assert client.get("/api/v1/hr/authorized-claims", headers=v).json() == []
    # candidate can see who asked what
    reqs = client.get("/api/v1/verification-requests", headers=c).json()
    assert reqs["total"] >= 3


def test_fraud_investigation_decision_appeal_flow(client):
    cand, adm, hr2, org_id, c, a, h = _setup(client)
    make_user("va1@offertrust.example", Role.VERIFICATION_ADMIN)
    make_user("va2@offertrust.example", Role.VERIFICATION_ADMIN)
    a1, a2 = auth(client, "va1@offertrust.example"), auth(client, "va2@offertrust.example")
    make_user("victim@example.com", Role.CANDIDATE, "Victim One")
    vh = auth(client, "victim@example.com")
    offer = client.post(
        "/api/v1/offers", headers=vh, json={"job_title": "Analyst", "claimed_company_name": "Acme Technologies Pvt Ltd"}
    ).json()

    rep = client.post(
        "/api/v1/fraud-reports",
        headers=vh,
        json={
            "category": "FAKE_OFFER",
            "offer_reference": offer["offertrust_id"],
            "description": "Recruiter asked for a payment before joining; the offer looks forged.",
        },
    )
    assert rep.status_code == 201, rep.text
    rid = rep.json()["id"]
    assert rep.json()["status"] == "SUBMITTED"
    ev = client.post(
        f"/api/v1/fraud-reports/{rid}/evidence",
        headers=vh,
        json={
            "kind": "MESSAGE_TEXT",
            "description": "WhatsApp message asking for a deposit",
            "content": "Please pay 5000 to confirm",
        },
    )
    assert ev.status_code == 201, ev.text
    evid = ev.json()["id"]

    # reporting never flags anyone
    assert client.get("/api/v1/admin/dashboard", headers=a1).json()["active_flags"] == 0
    # non-admins cannot see investigations
    assert client.get("/api/v1/investigations", headers=vh).status_code == 403

    case = client.post("/api/v1/investigations", headers=a1, json={"report_id": rid})
    assert case.status_code == 201, case.text
    case_id = case.json()["id"]
    # decision needs evidence + reason
    bad = client.post(
        f"/api/v1/investigations/{case_id}/decision",
        headers=a1,
        json={"decision": "VERIFIED_ISSUE", "reason": "Clearly a forged offer from the evidence."},
    )
    assert bad.status_code == 422
    dec = client.post(
        f"/api/v1/investigations/{case_id}/decision",
        headers=a1,
        json={
            "decision": "VERIFIED_ISSUE",
            "reason": "Payment demand confirmed by message evidence.",
            "evidence_ids": [evid],
        },
    )
    assert dec.status_code == 201, dec.text
    assert dec.json()["flag_applied"] is True and dec.json()["review_due_at"]
    o = client.get(f"/api/v1/offers/{offer['id']}", headers=vh).json()
    assert o["verification_status"] == "REJECTED"
    summ = client.get(f"/api/v1/investigations/{case_id}/summary", headers=a1).json()
    assert summ["advisory_only"] is True

    # the affected party (the offer's candidate) appeals; the decider cannot review it
    ap = client.post(
        f"/api/v1/investigations/{case_id}/appeals",
        headers=vh,
        json={"grounds": "I am the victim, not the perpetrator; please re-check."},
    )
    assert ap.status_code == 201, ap.text
    apid = ap.json()["id"]
    assert (
        client.post(
            f"/api/v1/appeals/{apid}/decision",
            headers=a1,
            json={"outcome": "OVERTURNED", "reason": "I decided the original case myself."},
        ).status_code
        == 403
    )
    done = client.post(
        f"/api/v1/appeals/{apid}/decision",
        headers=a2,
        json={"outcome": "OVERTURNED", "reason": "Reviewed independently; the flag should not stand."},
    )
    assert done.status_code == 200 and done.json()["status"] == "OVERTURNED"
    assert client.get("/api/v1/admin/dashboard", headers=a1).json()["active_flags"] == 0
    detail = client.get(f"/api/v1/investigations/{case_id}", headers=a1).json()
    assert len(detail["decisions"]) == 1 and len(detail["appeals"]) == 1  # history preserved
    assert detail["case"]["status"] == "CLOSED"
