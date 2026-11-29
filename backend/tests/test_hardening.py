from datetime import timedelta

import pytest

from app.core.config import reset_settings_cache
from app.models import AuditLog, ConsentGrant, OfferLifecycleEvent
from app.models.enums import Role
from app.services import audit_service
from app.utils.time import utcnow
from tests.helpers import auth, make_org, make_user


def _world(client):
    adm = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(adm)
    make_user("c@example.com", Role.CANDIDATE, "Cand")
    ha, hc = auth(client, "admin@acme.example"), auth(client, "c@example.com")
    offers = []
    for t in ("Dev", "Ops"):
        o = client.post(
            "/api/v1/offers",
            headers=ha,
            json={
                "organization_id": str(org),
                "candidate_email": "c@example.com",
                "job_title": t,
                "compensation": {"annual_ctc": 111, "currency": "INR"},
            },
        ).json()
        cid = client.post(f"/api/v1/offers/{o['id']}/credentials", headers=ha).json()["credential_id"]
        offers.append((o, cid))
    g_admin = make_user("boss@globex.example", Role.COMPANY_ADMIN)
    v1, v2 = make_user("v1@globex.example", Role.HR), make_user("v2@globex.example", Role.HR)
    make_org(g_admin, legal="Globex Corporation", domain="globex.example", extra_members=[v1, v2])
    return hc, offers, auth(client, "v1@globex.example"), auth(client, "v2@globex.example")


def _request(client, hv, ref, perms=("VIEW_COMPENSATION",)):
    return client.post(
        "/api/v1/hr/consent-requests",
        headers=hv,
        json={"offer_reference": ref, "permissions": list(perms), "purpose": "Pre-employment verification"},
    )


def _verify(client, hv, cid, claims):
    return client.post(
        "/api/v1/credentials/verify",
        headers=hv,
        json={"credential_id": cid, "requested_claims": claims, "verification_context": "recruitment"},
    )


def test_consent_reject_wrong_hr_wrong_offer_and_widening(client):
    hc, offers, v1, v2 = _world(client)
    (o1, c1), (o2, c2) = offers
    g = _request(client, v1, c1).json()
    assert client.post(f"/api/v1/consents/{g['id']}/reject", headers=hc).json()["status"] == "REJECTED"
    assert _verify(client, v1, c1, ["COMPENSATION"]).json()["denied_claims"] == {"COMPENSATION": "CONSENT_REQUIRED"}
    assert client.post(f"/api/v1/consents/{g['id']}/approve", headers=hc, json={}).status_code == 409  # already decided
    # approve for offer 1 only, to v1 only
    g2 = _request(client, v1, c1, ("VIEW_COMPENSATION", "VIEW_ROLE")).json()
    # cannot widen
    assert (
        client.post(
            f"/api/v1/consents/{g2['id']}/approve",
            headers=hc,
            json={"permissions": ["VIEW_COMPENSATION", "VIEW_DATES"]},
        ).status_code
        == 422
    )
    ok = client.post(
        f"/api/v1/consents/{g2['id']}/approve", headers=hc, json={"permissions": ["VIEW_COMPENSATION"]}
    ).json()
    assert ok["permissions"] == ["VIEW_COMPENSATION"]
    assert "COMPENSATION" in _verify(client, v1, c1, ["COMPENSATION"]).json()["claims"]
    assert _verify(client, v1, c1, ["ROLE"]).json()["denied_claims"] == {"ROLE": "CONSENT_REQUIRED"}  # narrowed away
    assert _verify(client, v2, c1, ["COMPENSATION"]).json()["denied_claims"] == {
        "COMPENSATION": "CONSENT_REQUIRED"
    }  # wrong HR (same org)
    assert _verify(client, v1, c2, ["COMPENSATION"]).json()["denied_claims"] == {
        "COMPENSATION": "CONSENT_REQUIRED"
    }  # wrong offer
    # other people cannot touch the consent
    assert client.post(f"/api/v1/consents/{g2['id']}/revoke", headers=v1, json={}).status_code == 403
    assert client.get(f"/api/v1/consents/{g2['id']}", headers=v2).status_code == 404
    assert client.get(f"/api/v1/consents/{g2['id']}/access-history", headers=v1).status_code == 403
    # unsupported permission is refused rather than silently ignored
    assert _request(client, v2, c1, ("VIEW_DOCUMENT",)).status_code == 422
    # HR cannot approve their own request
    g3 = _request(client, v2, c2).json()
    assert client.post(f"/api/v1/consents/{g3['id']}/approve", headers=v2, json={}).status_code == 403


def test_consent_expiry_blocks_access(client, db):
    hc, offers, v1, v2 = _world(client)
    (o1, c1), _ = offers
    g = _request(client, v1, c1).json()
    client.post(f"/api/v1/consents/{g['id']}/approve", headers=hc, json={})
    assert "COMPENSATION" in _verify(client, v1, c1, ["COMPENSATION"]).json()["claims"]
    row = db.get(ConsentGrant, __import__("uuid").UUID(g["id"]))
    row.expires_at = utcnow() - timedelta(minutes=1)
    db.commit()
    assert _verify(client, v1, c1, ["COMPENSATION"]).json()["claims"] == {}
    assert client.get(f"/api/v1/consents/{g['id']}", headers=hc).json()["status"] == "EXPIRED"
    assert client.get("/api/v1/hr/authorized-claims", headers=v1).json() == []


def test_consent_request_spam_and_duplicates_limited(client, monkeypatch):
    hc, offers, v1, v2 = _world(client)
    (o1, c1), (o2, c2) = offers
    assert _request(client, v1, c1).status_code == 201
    assert _request(client, v1, c1).status_code == 409
    monkeypatch.setenv("RL_CONSENT_REQUEST", "2/86400")
    reset_settings_cache()
    codes = [_request(client, v1, c2).status_code]
    assert 429 in codes + [_request(client, v1, c2).status_code]


def test_verify_api_validation_and_rate_limit(client, monkeypatch):
    hc, offers, v1, v2 = _world(client)
    (o1, c1), _ = offers
    assert _verify(client, v1, c1, ["SALARY"]).status_code == 422
    r = client.post(
        "/api/v1/credentials/verify",
        headers=v1,
        json={"credential_id": c1, "requested_claims": ["ISSUER"], "verification_context": "gossip"},
    )
    assert r.status_code == 422
    assert _verify(client, v1, "OTC-2026-NOPENOPENOPE", ["ISSUER"]).status_code == 404
    assert client.post("/api/v1/credentials/verify", json={}).status_code == 401
    monkeypatch.setenv("RL_VERIFY", "2/60")
    reset_settings_cache()
    from app.core import ratelimit

    ratelimit.reset()
    codes = [_verify(client, v1, c1, ["ISSUER"]).status_code for _ in range(4)]
    assert codes[-1] == 429
    # every request, including failures, is recorded
    assert client.get("/api/v1/verification-requests", headers=hc).json()["total"] >= 2


# ---------------- audit ----------------
def test_audit_chain_valid_and_detects_tampering(client, db):
    _world(client)
    make_user("sa@example.com", Role.SUPER_ADMIN)
    hs = auth(client, "sa@example.com")
    r = client.get("/api/v1/admin/audit-logs", headers=hs, params={"verify": True, "limit": 5}).json()
    assert r["chain"]["valid"] is True and r["chain"]["checked"] > 10
    actions = {
        a["action"] for a in client.get("/api/v1/admin/audit-logs", headers=hs, params={"limit": 100}).json()["items"]
    }
    assert {"AUTH_LOGIN", "OFFER_CREATE", "CREDENTIAL_ISSUE"} <= actions
    blob = str(client.get("/api/v1/admin/audit-logs", headers=hs, params={"limit": 100}).json())
    assert "annual_ctc" not in blob and "password" not in blob.lower() and "eyJ" not in blob
    # forge a row using raw SQL (bypasses the ORM guard) -> chain breaks
    from sqlalchemy import text

    db.execute(text("UPDATE audit_logs SET outcome='SUCCESS-FORGED' WHERE id=3"))
    db.commit()
    assert audit_service.verify_chain(db)["valid"] is False


def test_append_only_tables_reject_orm_updates_and_deletes(client, db):
    _world(client)
    row = db.query(AuditLog).first()
    row.outcome = "X"
    with pytest.raises(RuntimeError):
        db.commit()
    db.rollback()
    ev = db.query(OfferLifecycleEvent).first()
    db.delete(ev)
    with pytest.raises(RuntimeError):
        db.commit()
    db.rollback()


# ---------------- fraud ----------------
def test_report_spam_protection_and_privacy(client):
    make_user("r@example.com", Role.CANDIDATE)
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    h, hv = auth(client, "r@example.com"), auth(client, "va@example.com")
    body = {
        "category": "RECRUITER_IMPERSONATION",
        "description": "Someone claiming to be a recruiter asked for money.",
        "reported_contact": "+91 98765-43210",
    }
    assert client.post("/api/v1/fraud-reports", headers=h, json=body).status_code == 201
    assert client.post("/api/v1/fraud-reports", headers=h, json=body).status_code == 409  # duplicate
    assert (
        client.post("/api/v1/fraud-reports", headers=h, json={"category": "OTHER", "description": "x" * 30}).status_code
        == 422
    )  # no entity
    assert (
        client.post("/api/v1/fraud-reports", headers=hv, json=body).status_code == 403
    )  # admins investigate, not report
    out = client.get("/api/v1/fraud-reports", headers=hv).json()
    assert "98765" not in str(out)  # contact is only stored as a keyed hash
    assert client.get("/api/v1/admin/dashboard", headers=hv).json()["active_flags"] == 0


def test_repeated_independent_reports_raise_signal_not_flag(client):
    adm = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    org = make_org(adm)
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    hv = auth(client, "va@example.com")
    for i in range(2):
        make_user(f"r{i}@example.com", Role.CANDIDATE)
        h = auth(client, f"r{i}@example.com")
        assert (
            client.post(
                "/api/v1/fraud-reports",
                headers=h,
                json={
                    "category": "COMPANY_IMPERSONATION",
                    "reported_organization_id": str(org),
                    "description": "Scammers are using this company name to recruit.",
                },
            ).status_code
            == 201
        )
    sig = client.get("/api/v1/admin/fraud-signals", headers=hv).json()["items"]
    assert sig and sig[0]["signal_type"] == "REPEATED_ORG_REPORTS" and sig[0]["confidence"] == "MEDIUM"
    assert client.get("/api/v1/admin/dashboard", headers=hv).json()["active_flags"] == 0
    assert (
        client.get(f"/api/v1/organizations/{org}", headers=hv).json()["verification_status"] == "VERIFIED"
    )  # untouched


def test_unauthorized_access_to_cases_and_appeals(client):
    make_user("r@example.com", Role.CANDIDATE)
    make_user("o@example.com", Role.CANDIDATE)
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    h, ho, hv = auth(client, "r@example.com"), auth(client, "o@example.com"), auth(client, "va@example.com")
    rep = client.post(
        "/api/v1/fraud-reports",
        headers=h,
        json={
            "category": "OTHER",
            "reported_entity_label": "Shady Corp",
            "description": "Offer demanded a security deposit.",
        },
    ).json()
    case = client.post("/api/v1/investigations", headers=hv, json={"report_id": rep["id"]}).json()
    assert client.get(f"/api/v1/fraud-reports/{rep['id']}", headers=ho).status_code == 404
    assert (
        client.post(
            f"/api/v1/fraud-reports/{rep['id']}/evidence",
            headers=ho,
            json={"kind": "NOTE", "description": "adding junk"},
        ).status_code
        == 404
    )
    for url in (f"/api/v1/investigations/{case['id']}",):
        assert client.get(url, headers=h).status_code == 403
    assert (
        client.post(
            f"/api/v1/investigations/{case['id']}/decision",
            headers=h,
            json={"decision": "NO_ISSUE", "reason": "r" * 25},
        ).status_code
        == 403
    )
    assert (
        client.post(f"/api/v1/investigations/{case['id']}/appeals", headers=ho, json={"grounds": "g" * 25}).status_code
        == 404
    )
    # appeal needs an adverse decision
    client.post(
        f"/api/v1/investigations/{case['id']}/decision",
        headers=hv,
        json={"decision": "NO_ISSUE", "reason": "No supporting evidence found."},
    )
    assert (
        client.post(f"/api/v1/investigations/{case['id']}/appeals", headers=h, json={"grounds": "g" * 25}).status_code
        == 404
    )


# ---------------- compensation ----------------
def test_compensation_comparison_and_k_anonymous_benchmark(client):
    make_user("c@example.com", Role.CANDIDATE)
    h = auth(client, "c@example.com")
    for t, ctc in (("Dev A", 100), ("Dev B", 300)):
        client.post(
            "/api/v1/offers",
            headers=h,
            json={
                "job_title": t,
                "currency": "INR",
                "compensation": {"annual_ctc": ctc, "currency": "INR", "variable_compensation": 30},
            },
        )
    cmp = client.get("/api/v1/compensation/comparison", headers=h).json()
    ranked = {o["job_title"]: o for o in cmp["offers"]}
    assert ranked["Dev B"]["rank_in_currency"] == 1 and ranked["Dev A"]["delta_vs_highest"] == -200.0
    b = client.get("/api/v1/compensation/benchmarks", headers=h, params={"job_title": "Dev", "currency": "INR"}).json()
    assert b["suppressed"] is True and b["sample_size"] is None  # unverified offers + below k
    make_user("hr@example.com", Role.HR)
    assert client.get("/api/v1/compensation/comparison", headers=auth(client, "hr@example.com")).status_code == 403


def test_notifications_and_pagination(client):
    hc, offers, v1, v2 = _world(client)
    n = client.get("/api/v1/notifications", headers=hc, params={"limit": 1}).json()
    assert n["total"] >= 2 and len(n["items"]) == 1 and n["limit"] == 1
    nid = n["items"][0]["id"]
    assert client.post(f"/api/v1/notifications/{nid}/read", headers=hc).json()["is_read"] is True
    assert client.post(f"/api/v1/notifications/{nid}/read", headers=v1).status_code == 404
    assert client.get("/api/v1/offers", headers=hc, params={"limit": 1, "sort": "-created_at"}).json()["total"] == 2
    assert client.get("/api/v1/offers", headers=hc, params={"limit": 500}).status_code == 422
    r = client.get("/api/v1/offers/not-a-uuid", headers=hc)
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION_FAILED"


def test_transparency_and_coordinator_dashboards_expose_aggregates_only(client):
    hc, offers, v1, v2 = _world(client)
    make_user("pc@example.com", Role.PLACEMENT_COORDINATOR)
    hp = auth(client, "pc@example.com")
    d = client.get("/api/v1/coordinator/dashboard", headers=hp)
    assert d.status_code == 200 and d.json()["offers_by_verification_status"]["VERIFIED"] == 2
    assert "111" not in d.text and "c@example.com" not in d.text and "annual_ctc" not in d.text
    assert client.get("/api/v1/coordinator/dashboard", headers=hc).status_code == 403
    assert client.get("/api/v1/transparency/verified-offers", headers=hc).status_code == 200


def test_hr_checks_whether_candidate_holds_other_offers_with_candidate_wide_consent(client):
    hc, offers, v1, v2 = _world(client)
    body = {
        "candidate_email": "c@example.com",
        "permissions": ["VIEW_OFFER_EXISTENCE", "VIEW_COMPANY", "VIEW_COMPENSATION"],
        "purpose": "Check for competing offers before extending ours",
    }
    # no consent yet: nothing visible; unknown candidates look identical (no enumeration)
    r1 = client.post("/api/v1/hr/candidate-consent-requests", headers=v1, json=body)
    r2 = client.post(
        "/api/v1/hr/candidate-consent-requests", headers=v1, json={**body, "candidate_email": "ghost@example.com"}
    )
    assert r1.status_code == r2.status_code == 202 and r1.json() == r2.json()
    assert client.get("/api/v1/hr/authorized-claims", headers=v1).json() == []
    pending = client.get("/api/v1/consents", headers=hc).json()["items"]
    assert len(pending) == 1 and pending[0]["scope"] == "ALL_OFFERS" and pending[0]["offer_id"] is None
    client.post(
        f"/api/v1/consents/{pending[0]['id']}/approve",
        headers=hc,
        json={"permissions": ["VIEW_OFFER_EXISTENCE", "VIEW_COMPANY"]},
    )
    out = client.get("/api/v1/hr/authorized-claims", headers=v1).json()
    assert len(out) == 2 and all(o["claims"]["company"] == "Acme" for o in out)
    assert "compensation" not in str(out)  # narrowed away by the candidate
    assert client.get("/api/v1/hr/authorized-claims", headers=v2).json() == []  # other HR sees nothing
    # the same grant authorizes credential claims on any of the candidate's offers; revocation kills it everywhere
    (o1, c1), (o2, c2) = offers
    assert "ROLE" in _verify(client, v1, c2, ["ROLE"]).json()["denied_claims"]
    client.post(f"/api/v1/consents/{pending[0]['id']}/revoke", headers=hc, json={})
    assert client.get("/api/v1/hr/authorized-claims", headers=v1).json() == []


def test_user_and_org_flags_need_explicit_human_decision_and_support_appeal(client):
    hc, offers, v1, v2 = _world(client)
    (o1, c1), _ = offers
    make_user("va1@example.com", Role.VERIFICATION_ADMIN)
    make_user("va2@example.com", Role.VERIFICATION_ADMIN)
    a1, a2 = auth(client, "va1@example.com"), auth(client, "va2@example.com")
    make_user("rep@example.com", Role.CANDIDATE)
    hr_ = auth(client, "rep@example.com")
    rep = client.post(
        "/api/v1/fraud-reports",
        headers=hr_,
        json={
            "category": "MISLEADING_COMPENSATION",
            "offer_reference": c1,
            "description": "The advertised pay was far above what was actually offered to me.",
        },
    ).json()
    ev = client.post(
        f"/api/v1/fraud-reports/{rep['id']}/evidence",
        headers=hr_,
        json={"kind": "NOTE", "description": "Comparison of ad vs offer"},
    ).json()
    case = client.post("/api/v1/investigations", headers=a1, json={"report_id": rep["id"]}).json()
    cand_id = client.get("/api/v1/me", headers=hc).json()["id"]
    org_id = o1["organization_id"]
    stranger = make_user("s@example.com", Role.CANDIDATE)
    base = {
        "decision": "VERIFIED_ISSUE",
        "reason": "Evidence shows the advertised compensation was misleading.",
        "evidence_ids": [ev["id"]],
    }
    # flags must be tied to the case
    bad = client.post(
        f"/api/v1/investigations/{case['id']}/decision",
        headers=a1,
        json={**base, "flag_targets": [{"entity_type": "USER", "entity_id": str(stranger["id"])}]},
    )
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "INVALID_FLAG_TARGET"
    # nothing is flagged by the report alone; a decision without targets flags the offer only
    ok = client.post(
        f"/api/v1/investigations/{case['id']}/decision",
        headers=a1,
        json={
            **base,
            "flag_targets": [
                {"entity_type": "ORGANIZATION", "entity_id": org_id},
                {"entity_type": "USER", "entity_id": cand_id},
            ],
        },
    )
    assert ok.status_code == 201, ok.text
    flags = client.get("/api/v1/admin/flags", headers=a1, params={"active": True}).json()
    kinds = sorted(f["entity_type"] for f in flags["items"])
    assert kinds == ["OFFER", "ORGANIZATION", "USER"]
    assert client.get("/api/v1/admin/flags", headers=hc).status_code == 403
    # a flagged party's other offers go to review, and the flagged candidate is allowed to appeal
    v = client.get(f"/api/v1/offers/{offers[1][0]['id']}/verification", headers=hc).json()
    assert v["verification_status"] == "NEEDS_REVIEW"
    assert next(c for c in v["checks"] if c["check_type"] == "ENTITY_FLAG")["result"] == "WARN"
    ap = client.post(
        f"/api/v1/investigations/{case['id']}/appeals",
        headers=hc,
        json={"grounds": "The pay I was offered matches my signed contract."},
    )
    assert ap.status_code == 201, ap.text
    done = client.post(
        f"/api/v1/appeals/{ap.json()['id']}/decision",
        headers=a2,
        json={"outcome": "OVERTURNED", "reason": "Independent review found the claim unsupported."},
    )
    assert done.status_code == 200
    assert client.get("/api/v1/admin/flags", headers=a1, params={"active": True}).json()["total"] == 0
    assert client.get("/api/v1/admin/flags", headers=a1).json()["total"] == 3  # history preserved
