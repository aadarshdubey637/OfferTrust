"""Deterministic demo data. DEVELOPMENT ONLY (refuses to run in staging/production).

    python scripts/seed_demo.py            # idempotent: exits if demo data already exists

Demo password for every account: DemoPass!2026
"""

from __future__ import annotations

import sys
import uuid
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pymupdf  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.database import get_engine, get_session_factory  # noqa: E402
from app.core.permissions import DEFAULT_PERMISSIONS  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models import Base, Offer, Organization, OrganizationMember, Profile, User  # noqa: E402
from app.models.enums import (  # noqa: E402
    ConsentPermission,
    DecisionType,
    FraudCategory,
    OrgMemberRole,
    OrgVerificationStatus,
    Role,
)
from app.services import (  # noqa: E402
    consent_service,
    credential_service,
    document_service,
    extraction_service,
    fraud_decisions,
    fraud_service,
    offer_service,
    verification_service,
)
from app.utils.text import normalize_text  # noqa: E402
from app.utils.time import utcnow  # noqa: E402

PASSWORD = "DemoPass!2026"


def uid(name: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_DNS, f"offertrust-demo-{name}")


def letter(candidate, company, ref, title, ctc="1,800,000", issue="15 March 2026", domain="acme.demo") -> bytes:
    text = (
        f"{company}\nOFFER OF EMPLOYMENT\nRef No: {ref}\nDate: {issue}\n\nDear {candidate},\n\n"
        f"We are pleased to offer you the position of {title} at {company}.\nLocation: Bengaluru, India\n"
        f"Date of Joining: 01 May 2026\nOffer valid until: 30 March 2099\n\nAnnual CTC: INR {ctc}\n"
        f"Fixed Pay: INR 1,500,000\nVariable Pay: INR 300,000\nHR Contact: Rahul Mehta, rahul@{domain}\n"
        f"Authorized Signatory: Anita Rao\n"
    )
    d = pymupdf.open()
    d.new_page().insert_text((50, 60), text, fontsize=10)
    out = d.tobytes()
    d.close()
    return out


def main() -> None:
    s = get_settings()
    if s.environment in ("production", "staging"):
        sys.exit("Refusing to seed demo data outside development.")
    Base.metadata.create_all(get_engine())
    db = get_session_factory()()
    if db.get(User, uid("candidate")):
        print("Demo data already present.")
        return

    def user(name, email, role, full_name):
        u = User(
            id=uid(name), auth_subject=str(uid(name)), email=email, role=role, password_hash=hash_password(PASSWORD)
        )
        db.add(u)
        db.flush()
        db.add(Profile(user_id=u.id, full_name=full_name))
        return u

    cand = user("candidate", "priya@demo.offertrust.dev", Role.CANDIDATE, "Priya Sharma")
    cand2 = user("candidate2", "arjun@demo.offertrust.dev", Role.CANDIDATE, "Arjun Verma")
    hr = user("hr", "rahul@acme.demo", Role.HR, "Rahul Mehta")
    cadmin = user("companyadmin", "admin@acme.demo", Role.COMPANY_ADMIN, "Anita Rao")
    vhr = user("verifier", "vera@globex.demo", Role.HR, "Vera Lund")
    gadmin = user("globexadmin", "boss@globex.demo", Role.COMPANY_ADMIN, "Greg Boss")
    padmin = user("pendingadmin", "admin@initech.demo", Role.COMPANY_ADMIN, "Peter Gibbons")
    va1 = user("va1", "reviewer1@offertrust.demo", Role.VERIFICATION_ADMIN, "Reviewer One")
    va2 = user("va2", "reviewer2@offertrust.demo", Role.VERIFICATION_ADMIN, "Reviewer Two")
    user("super", "super@offertrust.demo", Role.SUPER_ADMIN, "Super Admin")

    def org(name, legal, domain, owner, members, status):
        o = Organization(
            id=uid(name),
            legal_name=legal,
            display_name=legal.split()[0],
            official_domain=domain,
            created_by=owner.id,
            normalized_name=normalize_text(legal),
            verification_status=status,
            verification_expires_at=utcnow() + timedelta(days=365)
            if status == OrgVerificationStatus.VERIFIED
            else None,
        )
        db.add(o)
        db.flush()
        db.add(
            OrganizationMember(
                organization_id=o.id,
                user_id=owner.id,
                role=OrgMemberRole.ADMIN,
                permissions=DEFAULT_PERMISSIONS[OrgMemberRole.ADMIN],
            )
        )
        for m in members:
            db.add(
                OrganizationMember(
                    organization_id=o.id,
                    user_id=m.id,
                    role=OrgMemberRole.HR,
                    permissions=DEFAULT_PERMISSIONS[OrgMemberRole.HR],
                )
            )
        return o

    acme = org("acme", "Acme Technologies Pvt Ltd", "acme.demo", cadmin, [hr], OrgVerificationStatus.VERIFIED)
    globex = org("globex", "Globex Corporation", "globex.demo", gadmin, [vhr], OrgVerificationStatus.VERIFIED)
    initech = org("initech", "Initech Solutions Ltd", "initech.demo", padmin, [], OrgVerificationStatus.PENDING)
    db.commit()

    # 1. VERIFIED: issued by Acme, credential issued
    verified = offer_service.create_offer(
        db,
        hr,
        {
            "organization_id": acme.id,
            "candidate_email": cand.email,
            "job_title": "Senior Software Engineer",
            "offer_reference": "ACME/HR/2026/0042",
            "issue_date": date(2026, 3, 15),
            "joining_date": date(2026, 5, 1),
            "currency": "INR",
            "compensation": {"annual_ctc": 1800000, "fixed_compensation": 1500000, "variable_compensation": 300000},
        },
    )
    credential = credential_service.issue_credential(db, hr, verified.id)
    for n in (1, 2):  # more verified offers so the public directory has a visible group (k >= 2)
        extra = user(f"extra{n}", f"extra{n}@demo.offertrust.dev", Role.CANDIDATE, f"Demo Candidate {n}")
        offer_service.create_offer(
            db,
            hr,
            {
                "organization_id": acme.id,
                "candidate_email": extra.email,
                "job_title": "Senior Software Engineer",
                "issue_date": date(2026, 3, 20),
                "location": "Bengaluru",
                "currency": "INR",
                "compensation": {"annual_ctc": 1700000 + n * 100000},
            },
        )

    # 2. PENDING issuer confirmation: candidate-submitted offer naming verified Acme
    pending = offer_service.create_offer(db, cand2, {"organization_id": acme.id, "job_title": "Product Designer"})
    doc = document_service.upload_document(
        db,
        cand2,
        pending.id,
        "offer.pdf",
        "application/pdf",
        letter("Arjun Verma", "Acme Technologies Pvt Ltd", "ACME/HR/2026/0077", "Product Designer", "1,200,000"),
    )
    extraction_service.process_document(db, doc.id)

    # 3. NEEDS_REVIEW + possible duplicate: Priya re-uses a letter that Arjun also uploaded elsewhere
    dup_pdf = letter(
        "Priya Sharma", "Initech Solutions Ltd", "INI/2026/9", "QA Engineer", "900,000", domain="initech.demo"
    )
    o_a = offer_service.create_offer(db, cand, {"organization_id": initech.id, "job_title": "QA Engineer"})
    d_a = document_service.upload_document(db, cand, o_a.id, "letter.pdf", "application/pdf", dup_pdf)
    extraction_service.process_document(db, d_a.id)
    o_b = offer_service.create_offer(db, cand2, {"organization_id": initech.id, "job_title": "QA Engineer"})
    d_b = document_service.upload_document(db, cand2, o_b.id, "letter.pdf", "application/pdf", dup_pdf)
    extraction_service.process_document(db, d_b.id)

    # 4. Consents: one active, one revoked
    g1 = consent_service.hr_request(
        db,
        vhr,
        credential.credential_id,
        [ConsentPermission.VIEW_ROLE, ConsentPermission.VIEW_COMPENSATION],
        "Pre-employment verification",
        30,
        None,
    )
    consent_service.respond(db, cand, g1.id, True, None, None)
    consent_service.authorize(db, vhr, verified, {ConsentPermission.VIEW_ROLE})
    consent_service.hr_request(
        db, hr, o_a.offertrust_id, [ConsentPermission.VIEW_OFFER_STATUS], "Reference check", 30, None
    ) if False else None
    g_rev = consent_service.candidate_grant(
        db,
        cand,
        verified.id,
        globex.id,
        vhr.email,
        [ConsentPermission.VIEW_DATES],
        "Start-date coordination with new employer",
        30,
    )
    consent_service.revoke(db, cand, g_rev.id, "No longer needed")

    # 5. Investigation + decision + appeal
    rep = fraud_service.submit_report(
        db,
        cand2,
        {
            "category": FraudCategory.FAKE_OFFER.value,
            "offer_reference": o_b.offertrust_id,
            "description": "The letter I received is identical to one another candidate has; recruiter asked for a fee.",
        },
    )
    ev = fraud_service.add_report_evidence(
        db, cand2, rep.id, "MESSAGE_TEXT", "Recruiter message", "Please transfer a processing fee"
    )
    case = fraud_service.open_case(db, va1, rep.id, va1.id)
    fraud_decisions.decide(
        db, va1, case.id, DecisionType.VERIFIED_ISSUE, "Fee demand confirmed by submitted message evidence.", [ev.id]
    )
    fraud_decisions.submit_appeal(
        db, cand2, case.id, "I am the recipient of the letter, not its author; please re-review."
    )
    db.commit()
    verification_service.run_verification(db, db.get(Offer, o_a.id), None, "seed")
    db.commit()
    print("Demo data created. Password for all accounts:", PASSWORD)
    print(f"  Candidate: {cand.email} | HR: {hr.email} | Company admin: {cadmin.email}")
    print(f"  Verifier HR: {vhr.email} | Reviewers: {va1.email}, {va2.email} | Super admin: super@offertrust.demo")
    print(f"  Verified credential: {credential.credential_id}")


if __name__ == "__main__":
    main()
