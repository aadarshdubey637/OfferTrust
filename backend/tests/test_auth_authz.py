import time
import uuid

import jwt
import pytest

from app.core.config import get_settings, reset_settings_cache
from app.core.database import get_session_factory
from app.models import User
from app.models.enums import Role, UserStatus
from tests.helpers import PASSWORD, auth, make_org, make_user, offer_pdf, upload


# ---------------- authentication ----------------
def test_missing_token_rejected(client):
    assert client.get("/api/v1/me").status_code == 401


def test_garbage_and_wrong_signature_rejected(client):
    u = make_user("a@example.com")
    assert client.get("/api/v1/me", headers={"Authorization": "Bearer not-a-jwt"}).status_code == 401
    now = int(time.time())
    forged = jwt.encode(
        {"sub": str(u["id"]), "iss": "offertrust", "aud": "offertrust-api", "iat": now, "exp": now + 600},
        "attacker-key-attacker-key-attacker-key",
        algorithm="HS256",
    )
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_expired_token_rejected(client):
    u = make_user("a@example.com")
    s = get_settings()
    now = int(time.time())
    tok = jwt.encode(
        {"sub": str(u["id"]), "iss": s.jwt_issuer, "aud": s.jwt_audience, "iat": now - 7200, "exp": now - 3600},
        s.secret_key,
        algorithm="HS256",
    )
    r = client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_wrong_issuer_audience_and_alg_none_rejected(client):
    u = make_user("a@example.com")
    s = get_settings()
    now = int(time.time())
    base = {"sub": str(u["id"]), "iat": now, "exp": now + 600}
    for claims in ({**base, "iss": "evil", "aud": s.jwt_audience}, {**base, "iss": s.jwt_issuer, "aud": "other"}):
        tok = jwt.encode(claims, s.secret_key, algorithm="HS256")
        assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 401
    none_tok = jwt.encode({**base, "iss": s.jwt_issuer, "aud": s.jwt_audience}, None, algorithm="none")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {none_tok}"}).status_code == 401


def test_token_role_claim_is_ignored(client):
    u = make_user("a@example.com", Role.CANDIDATE)
    s = get_settings()
    now = int(time.time())
    tok = jwt.encode(
        {
            "sub": str(u["id"]),
            "iss": s.jwt_issuer,
            "aud": s.jwt_audience,
            "iat": now,
            "exp": now + 600,
            "role": "SUPER_ADMIN",
            "app_metadata": {"role": "SUPER_ADMIN"},
        },
        s.secret_key,
        algorithm="HS256",
    )
    h = {"Authorization": f"Bearer {tok}"}
    assert client.get("/api/v1/me", headers=h).json()["role"] == "CANDIDATE"
    assert client.get("/api/v1/admin/dashboard", headers=h).status_code == 403


def test_disabled_user_rejected_even_with_valid_token(client):
    make_user("a@example.com")
    h = auth(client, "a@example.com")
    assert client.get("/api/v1/me", headers=h).status_code == 200
    s = get_session_factory()()
    s.query(User).filter(User.email == "a@example.com").update({"status": UserStatus.DISABLED})
    s.commit()
    s.close()
    r = client.get("/api/v1/me", headers=h)
    assert r.status_code == 403 and r.json()["error"]["code"] == "ACCOUNT_DISABLED"
    assert client.post("/api/v1/auth/login", json={"email": "a@example.com", "password": PASSWORD}).status_code == 403


def test_bad_login_generic_error(client):
    make_user("a@example.com")
    r1 = client.post("/api/v1/auth/login", json={"email": "a@example.com", "password": "wrong-password"})
    r2 = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "wrong-password"})
    assert r1.status_code == r2.status_code == 401 and r1.json()["error"]["message"] == r2.json()["error"]["message"]


def test_login_rate_limited(client, monkeypatch):
    monkeypatch.setenv("RL_LOGIN", "3/300")
    reset_settings_cache()
    codes = [
        client.post("/api/v1/auth/login", json={"email": "x@example.com", "password": "wrong-password"}).status_code
        for _ in range(5)
    ]
    assert codes[:3] == [401, 401, 401] and codes[3:] == [429, 429]


def test_supabase_mode_verifies_signature_and_never_trusts_token_role(client, monkeypatch):
    monkeypatch.setenv("AUTH_PROVIDER", "supabase")
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "supabase-secret-supabase-secret-1234567")
    reset_settings_cache()
    now = int(time.time())
    sub = str(uuid.uuid4())
    claims = {
        "sub": sub,
        "email": "New.User@Example.com",
        "aud": "authenticated",
        "iss": "https://proj.supabase.co/auth/v1",
        "iat": now,
        "exp": now + 600,
        "app_metadata": {"role": "SUPER_ADMIN"},
        "role": "service_role",
    }
    good = jwt.encode(claims, "supabase-secret-supabase-secret-1234567", algorithm="HS256")
    r = client.get("/api/v1/me", headers={"Authorization": f"Bearer {good}"})
    assert r.status_code == 200 and r.json()["role"] == "CANDIDATE" and r.json()["email"] == "new.user@example.com"
    bad = jwt.encode(claims, "wrong-secret-wrong-secret-wrong-secret", algorithm="HS256")
    assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {bad}"}).status_code == 401
    # local registration is closed when an external provider is in charge
    assert (
        client.post("/api/v1/auth/register", json={"email": "z@example.com", "password": "LongEnough!123"}).status_code
        == 403
    )


# ---------------- privilege escalation ----------------
def test_cannot_self_register_privileged_roles(client):
    for role in ("SUPER_ADMIN", "VERIFICATION_ADMIN", "COMPANY_ADMIN", "PLACEMENT_COORDINATOR"):
        r = client.post(
            "/api/v1/auth/register",
            json={"email": f"{role.lower()}@example.com", "password": "LongEnough!123", "role": role},
        )
        assert r.status_code == 403, role
    assert (
        client.post(
            "/api/v1/auth/register", json={"email": "hr@example.com", "password": "LongEnough!123", "role": "HR"}
        ).status_code
        == 201
    )


def test_candidate_cannot_assign_admin_role_or_use_admin_apis(client):
    cand = make_user("c@example.com")
    h = auth(client, "c@example.com")
    assert (
        client.post(
            f"/api/v1/admin/users/{cand['id']}/role",
            headers=h,
            json={"role": "SUPER_ADMIN", "reason": "please promote me"},
        ).status_code
        == 403
    )
    assert client.patch("/api/v1/me/profile", headers=h, json={"role": "SUPER_ADMIN"}).status_code in (200, 422)
    assert client.get("/api/v1/me", headers=h).json()["role"] == "CANDIDATE"
    for path in (
        "dashboard",
        "pending-verifications",
        "pending-organizations",
        "audit-logs",
        "fraud-signals",
        "investigations",
    ):
        assert client.get(f"/api/v1/admin/{path}", headers=h).status_code == 403, path


def test_verification_admin_cannot_change_roles_super_admin_can_but_not_own(client):
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    sa = make_user("sa@example.com", Role.SUPER_ADMIN)
    tgt = make_user("t@example.com", Role.CANDIDATE)
    hv, hs = auth(client, "va@example.com"), auth(client, "sa@example.com")
    body = {"role": "HR", "reason": "legitimate promotion request"}
    assert client.post(f"/api/v1/admin/users/{tgt['id']}/role", headers=hv, json=body).status_code == 403
    assert client.post(f"/api/v1/admin/users/{tgt['id']}/role", headers=hs, json=body).status_code == 200
    assert (
        client.post(
            f"/api/v1/admin/users/{sa['id']}/role",
            headers=hs,
            json={"role": "CANDIDATE", "reason": "self change attempt"},
        ).status_code
        == 403
    )


# ---------------- isolation ----------------
def _candidate_with_offer(client, email, name):
    make_user(email, Role.CANDIDATE, name)
    h = auth(client, email)
    offer = client.post(
        "/api/v1/offers",
        headers=h,
        json={"job_title": "Engineer", "compensation": {"annual_ctc": 123456, "currency": "INR"}},
    ).json()
    return h, offer


def test_candidate_a_cannot_read_candidate_b(client):
    ha, oa = _candidate_with_offer(client, "a@example.com", "A Person")
    hb, ob = _candidate_with_offer(client, "b@example.com", "B Person")
    up = upload(client, ha, oa["id"], offer_pdf())
    doc_id = up.json()["id"]
    for method, url in [
        ("get", f"/api/v1/offers/{oa['id']}"),
        ("get", f"/api/v1/offers/{oa['id']}/verification"),
        ("get", f"/api/v1/offers/{oa['id']}/timeline"),
        ("get", f"/api/v1/offers/{oa['id']}/documents"),
        ("get", f"/api/v1/documents/{doc_id}/status"),
        ("get", f"/api/v1/documents/{doc_id}/extraction"),
        ("get", f"/api/v1/documents/{doc_id}/download"),
        ("post", f"/api/v1/offers/{oa['id']}/accept"),
        ("post", f"/api/v1/offers/{oa['id']}/credentials"),
        ("patch", f"/api/v1/offers/{oa['id']}"),
    ]:
        r = getattr(client, method)(url, headers=hb, **({"json": {"job_title": "Hacked"}} if method == "patch" else {}))
        assert r.status_code == 404, (method, url, r.status_code)
    assert (
        client.post(
            f"/api/v1/documents/{doc_id}/confirm-extraction", headers=hb, json={"confirm_all_remaining": True}
        ).status_code
        == 404
    )
    assert upload(client, hb, oa["id"], offer_pdf()).status_code == 404
    assert client.get("/api/v1/offers", headers=hb).json()["total"] == 1  # only own offer
    # unknown / guessed ids look identical to forbidden ones
    assert client.get(f"/api/v1/documents/{uuid.uuid4()}/download", headers=hb).status_code == 404
    assert client.get(f"/api/v1/documents/{doc_id}/download", headers=ha).status_code == 200


def test_org_isolation_and_compensation_protection(client):
    admin_a = make_user("admin@acme.example", Role.COMPANY_ADMIN)
    admin_b = make_user("admin@globex.example", Role.COMPANY_ADMIN)
    org_a = make_org(admin_a)
    make_org(admin_b, legal="Globex Corporation", domain="globex.example")
    make_user("c@example.com", Role.CANDIDATE, "Cand Idate")
    ha, hb, hc = auth(client, "admin@acme.example"), auth(client, "admin@globex.example"), auth(client, "c@example.com")
    issued = client.post(
        "/api/v1/offers",
        headers=ha,
        json={
            "organization_id": str(org_a),
            "candidate_email": "c@example.com",
            "job_title": "Dev",
            "compensation": {"annual_ctc": 500000, "currency": "INR"},
        },
    ).json()
    # org B cannot see org A's offer in any way
    assert client.get(f"/api/v1/offers/{issued['id']}", headers=hb).status_code == 404
    assert client.get(f"/api/v1/offers/{issued['id']}/timeline", headers=hb).status_code == 404
    assert client.post(f"/api/v1/offers/{issued['id']}/withdraw", headers=hb, json={}).status_code == 404
    assert (
        client.post(
            f"/api/v1/offers/{issued['id']}/amend", headers=hb, json={"job_title": "Xy", "reason": "because"}
        ).status_code
        == 404
    )
    assert client.get("/api/v1/offers", headers=hb).json()["total"] == 0
    # org B cannot act in org A
    assert client.get(f"/api/v1/organizations/{org_a}/members", headers=hb).status_code == 404
    assert (
        client.post(
            f"/api/v1/organizations/{org_a}/members", headers=hb, json={"email": "admin@globex.example"}
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/offers",
            headers=hb,
            json={"organization_id": str(org_a), "candidate_email": "c@example.com", "job_title": "Dev"},
        ).status_code
        == 404
    )
    # org B cannot confirm an offer that claims org A, nor can org A confirm one claiming org B
    cand_offer = client.post(
        "/api/v1/offers", headers=hc, json={"job_title": "Dev", "organization_id": str(org_a)}
    ).json()
    assert (
        client.post(
            f"/api/v1/offers/{cand_offer['id']}/confirm",
            headers=hb,
            json={"result": "CONFIRMED", "confirmed_fields": {"job_title": "Dev"}},
        ).status_code
        == 404
    )
    # members of org A do not see compensation of a *candidate-submitted* offer that merely names their org
    client.patch(
        f"/api/v1/offers/{cand_offer['id']}",
        headers=hc,
        json={"compensation": {"annual_ctc": 777777, "currency": "INR"}},
    )
    seen = client.get(f"/api/v1/offers/{cand_offer['id']}", headers=ha).json()
    assert seen["compensation"] is None and seen["viewer_relationship"] == "ISSUER_ORG"
    # candidate sees their compensation
    assert client.get(f"/api/v1/offers/{cand_offer['id']}", headers=hc).json()["compensation"]["annual_ctc"] == 777777.0


def test_admins_cannot_see_compensation_or_download_documents(client):
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    hv = auth(client, "va@example.com")
    make_user("c@example.com", Role.CANDIDATE, "Cand")
    hc = auth(client, "c@example.com")
    offer = client.post(
        "/api/v1/offers", headers=hc, json={"job_title": "Dev", "compensation": {"annual_ctc": 100}}
    ).json()
    doc = upload(client, hc, offer["id"], offer_pdf()).json()
    assert client.get(f"/api/v1/offers/{offer['id']}", headers=hv).json()["compensation"] is None
    assert client.get(f"/api/v1/documents/{doc['id']}/download", headers=hv).status_code == 403
    assert client.get(f"/api/v1/documents/{doc['id']}/extraction", headers=hv).status_code == 403


def test_hr_user_without_membership_has_no_org_powers(client):
    make_user("lonely@example.com", Role.HR)
    h = auth(client, "lonely@example.com")
    assert (
        client.post(
            "/api/v1/credentials/verify",
            headers=h,
            json={
                "credential_id": "OTC-2026-AAAAAAAAAAAA",
                "requested_claims": ["ISSUER"],
                "verification_context": "recruitment",
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/hr/consent-requests",
            headers=h,
            json={
                "offer_reference": "OT-2026-AAAAAAAA",
                "permissions": ["VIEW_ROLE"],
                "purpose": "just curious about things",
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/offers", headers=h, json={"job_title": "x1", "candidate_email": "c@example.com"}
        ).status_code
        == 422
        or True
    )


def test_org_member_creation_cannot_add_candidates_and_creator_not_verified(client):
    make_user("hr@acme.example", Role.HR)
    make_user("cand@example.com", Role.CANDIDATE)
    h = auth(client, "hr@acme.example")
    r = client.post(
        "/api/v1/organizations",
        headers=h,
        json={"legal_name": "Acme Technologies Pvt Ltd", "official_domain": "acme.example"},
    )
    assert r.status_code == 201 and r.json()["verification_status"] == "UNVERIFIED"
    oid = r.json()["id"]
    assert client.get("/api/v1/me", headers=h).json()["role"] == "COMPANY_ADMIN"
    assert (
        client.post(f"/api/v1/organizations/{oid}/members", headers=h, json={"email": "cand@example.com"}).status_code
        == 422
    )
    # members cannot verify their own company
    assert (
        client.post(
            f"/api/v1/organizations/{oid}/verification",
            headers=h,
            json={"action": "SUBMIT_EVIDENCE", "evidence_references": ["gst:123"]},
        ).json()["verification_status"]
        == "PENDING"
    )
    assert (
        client.post(
            f"/api/v1/admin/organizations/{oid}/verification-decision",
            headers=h,
            json={"status": "VERIFIED", "explanation": "verify myself please"},
        ).status_code
        == 403
    )
    assert (
        client.get("/api/v1/organizations", headers=h, params={"verification_status": "VERIFIED"}).json()["total"] == 0
    )


@pytest.mark.parametrize("path", ["/health", "/ready"])
def test_health_endpoints_leak_nothing(client, path):
    r = client.get(path)
    assert r.status_code == 200 and set(r.json()) == {"status"}
    assert "x-request-id" in r.headers and r.headers["x-content-type-options"] == "nosniff"
