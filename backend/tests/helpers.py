"""Shared test helpers: actors, PDFs, and canned workflows."""

from __future__ import annotations

import uuid

import pymupdf

from app.core.database import get_session_factory
from app.core.security import hash_password
from app.models import Organization, OrganizationMember, Profile, User
from app.models.enums import Role

PASSWORD = "CorrectHorse!42"


def offer_pdf(
    candidate="Priya Sharma",
    company="Acme Technologies Pvt Ltd",
    ref="ACME/HR/2026/0042",
    title="Senior Software Engineer",
    issue="15 March 2026",
    joining="01 May 2026",
    expiry="30 March 2099",
    ctc="1,800,000",
    fixed="1,500,000",
    variable="300,000",
    extra="",
    hr_email="rahul@acme.example",
) -> bytes:
    text = f"""{company}
OFFER OF EMPLOYMENT
Ref No: {ref}
Date: {issue}

Dear {candidate},

We are pleased to offer you the position of {title} at {company}.
Location: Bengaluru, India
Date of Joining: {joining}
Offer valid until: {expiry}

Compensation
Annual CTC: INR {ctc}
Fixed Pay: INR {fixed}
Variable Pay: INR {variable}
Joining Bonus: INR 100,000
Benefits: Health insurance, Provident fund
Probation Period: 6 months

HR Contact: Rahul Mehta, {hr_email}
Authorized Signatory: Anita Rao
{extra}
"""
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((50, 60), text, fontsize=10)
    out = doc.tobytes()
    doc.close()
    return out


def make_user(email: str, role: Role = Role.CANDIDATE, name: str | None = None) -> dict:
    """Create a user directly in the DB (works for every role) and return identifiers."""
    s = get_session_factory()()
    try:
        u = User(id=uuid.uuid4(), email=email, role=role, password_hash=hash_password(PASSWORD))
        u.auth_subject = str(u.id)
        s.add(u)
        s.flush()
        s.add(Profile(user_id=u.id, full_name=name or email.split("@")[0].title()))
        s.commit()
        return {"id": u.id, "email": email}
    finally:
        s.close()


def auth(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def make_org(
    owner: dict, legal="Acme Technologies Pvt Ltd", domain="acme.example", status="VERIFIED", extra_members=()
) -> uuid.UUID:
    """Create an org directly in the DB, with `owner` as ADMIN and optional extra HR members."""
    from datetime import timedelta

    from app.core.permissions import DEFAULT_PERMISSIONS
    from app.models.enums import OrgMemberRole, OrgVerificationStatus
    from app.utils.text import normalize_text
    from app.utils.time import utcnow

    s = get_session_factory()()
    try:
        org = Organization(
            legal_name=legal,
            display_name=legal.split()[0],
            official_domain=domain,
            created_by=owner["id"],
            normalized_name=normalize_text(legal),
            verification_status=OrgVerificationStatus(status),
            verification_expires_at=utcnow() + timedelta(days=365) if status == "VERIFIED" else None,
        )
        s.add(org)
        s.flush()
        s.add(
            OrganizationMember(
                organization_id=org.id,
                user_id=owner["id"],
                role=OrgMemberRole.ADMIN,
                permissions=DEFAULT_PERMISSIONS[OrgMemberRole.ADMIN],
            )
        )
        for m in extra_members:
            s.add(
                OrganizationMember(
                    organization_id=org.id,
                    user_id=m["id"],
                    role=OrgMemberRole.HR,
                    permissions=DEFAULT_PERMISSIONS[OrgMemberRole.HR],
                )
            )
        s.commit()
        return org.id
    finally:
        s.close()


def upload(client, headers, offer_id, data: bytes, name="offer.pdf", ctype="application/pdf"):
    return client.post(f"/api/v1/offers/{offer_id}/documents", headers=headers, files={"file": (name, data, ctype)})
