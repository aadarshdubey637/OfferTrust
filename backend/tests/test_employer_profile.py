"""Public employer Trust Profile and SVG badge: visibility, k-anonymity, escaping and headers."""

import uuid
from datetime import timedelta

import pytest

from app.api.v1.endpoints import employers
from app.core.config import reset_settings_cache
from app.core.database import get_session_factory
from app.models import Offer, Organization
from app.models.enums import OfferSource, Role, VerificationStatus
from app.services.employer_profile_service import bucket, normalize_domain
from app.utils.time import utcnow
from tests.helpers import make_org, make_user

URL = "/api/v1/public/employers"
SENSITIVE = {"flags", "fraud", "blacklist", "members", "candidates", "compensation", "ctc", "email", "id"}


def _org(domain="acme.example", status="VERIFIED", legal="Acme Technologies Pvt Ltd") -> uuid.UUID:
    owner = make_user(f"owner-{uuid.uuid4().hex[:6]}@{domain}", Role.HR)
    return make_org(owner, legal=legal, domain=domain, status=status)


def _offers(org_id: uuid.UUID, n: int, verified: int = 0) -> None:
    cand = make_user(f"cand-{uuid.uuid4().hex[:6]}@mail.example")
    s = get_session_factory()()
    try:
        for i in range(n):
            s.add(
                Offer(
                    offertrust_id=f"OT-{uuid.uuid4().hex[:12]}",
                    candidate_id=cand["id"],
                    organization_id=org_id,
                    source=OfferSource.ISSUER_ISSUED,
                    job_title="Engineer",
                    created_by=cand["id"],
                    verification_status=VerificationStatus.VERIFIED if i < verified else VerificationStatus.PENDING,
                )
            )
        s.commit()
    finally:
        s.close()


def _set(org_id: uuid.UUID, **fields) -> None:
    s = get_session_factory()()
    try:
        org = s.get(Organization, org_id)
        for k, v in fields.items():
            setattr(org, k, v)
        s.commit()
    finally:
        s.close()


def _strip_rid(body: dict) -> dict:
    return {k: v for k, v in body["error"].items() if k != "request_id"}


def test_verified_profile_has_buckets_and_no_sensitive_keys(client):
    org_id = _org()
    _offers(org_id, 3, verified=3)
    r = client.get(f"{URL}/ACME.example")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["display_name"] == "Acme" and body["legal_name"] == "Acme Technologies Pvt Ltd"
    assert body["domain"] == "acme.example"
    assert body["offers_issued_bucket"] == "fewer than 5"
    assert body["verified_offers_bucket"] == "fewer than 5"
    assert body["valid_until"] and body["verified_since"]
    assert body["profile_url"].endswith("/employers/acme.example")
    assert body["badge_url"].endswith("/api/v1/public/employers/acme.example/badge.svg")
    assert not SENSITIVE & set(body)


def test_counts_are_bucketed_with_aggregates(client):
    org_id = _org()
    _offers(org_id, 21, verified=6)
    body = client.get(f"{URL}/acme.example").json()
    assert body["offers_issued_bucket"] == "20-99"
    assert body["verified_offers_bucket"] == "5-19"


@pytest.mark.parametrize(
    ("count", "label"),
    [(0, "0"), (1, "fewer than 5"), (4, "fewer than 5"), (5, "5-19"), (19, "5-19"), (20, "20-99"), (100, "100+")],
)
def test_bucket_labels(count, label):
    assert bucket(count) == label


def test_hidden_orgs_return_identical_404(client):
    _org("pending.example", status="PENDING")
    _org("suspended.example", status="SUSPENDED")
    lapsed = _org("lapsed.example")
    _set(lapsed, verification_expires_at=utcnow() - timedelta(days=1))
    bodies = []
    for d in ("pending.example", "suspended.example", "lapsed.example", "nobody.example"):
        for path in (f"{URL}/{d}", f"{URL}/{d}/badge.svg"):
            r = client.get(path)
            assert r.status_code == 404, (path, r.text)
            bodies.append(_strip_rid(r.json()))
    assert all(b == bodies[0] for b in bodies)
    assert bodies[0]["code"] == "NOT_FOUND"


def test_suspended_organization_is_hidden_even_if_verified(client):
    from app.models.enums import OrganizationStatus

    org_id = _org()
    _set(org_id, organization_status=OrganizationStatus.SUSPENDED)
    assert client.get(f"{URL}/acme.example").status_code == 404


@pytest.mark.parametrize("bad", ["not a domain", "<script>", "a" * 254 + ".com", "localhost", "-bad.example", "x..y"])
def test_invalid_domains_rejected(client, bad):
    assert client.get(f"{URL}/{bad}").status_code in (404, 422)


def test_normalize_domain():
    assert normalize_domain(" Acme.Example. ") == "acme.example"
    assert normalize_domain("acme_example.com") is None
    assert normalize_domain("a" * 250 + ".com") is None


def test_badge_escapes_name_and_sets_security_headers(client):
    org_id = _org("evil.example")
    _set(org_id, display_name="<script>alert(\"x\")</script> & 'Co'")
    r = client.get(f"{URL}/evil.example/badge.svg")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("image/svg+xml")
    assert r.headers["cache-control"] == "public, max-age=3600"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["content-security-policy"] == "default-src 'none'; style-src 'unsafe-inline'"
    svg = r.text
    assert "<script" not in svg and "&lt;script&gt;" in svg
    assert '"x"' not in svg and "&quot;x&quot;" in svg and "&amp;" in svg and "&apos;Co" in svg
    assert "Verified employer" in svg and "OfferTrust" in svg


def test_badge_caps_long_names(client):
    org_id = _org("long.example")
    _set(org_id, display_name="X" * 200)
    svg = client.get(f"{URL}/long.example/badge.svg").text
    assert "X" * 41 not in svg


def test_endpoints_are_rate_limited(client, monkeypatch):
    for route in employers.router.routes:
        calls = [d.call.__qualname__ for d in route.dependant.dependencies]  # type: ignore[attr-defined]
        assert any(q.startswith("rate_limit") for q in calls), route.path
    monkeypatch.setenv("RL_PUBLIC", "2/60")
    reset_settings_cache()
    codes = [client.get(f"{URL}/nobody.example").status_code for _ in range(3)]
    assert codes == [404, 404, 429]
