"""Fraud reporting, investigation, decision and appeal endpoints."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import current_admin, get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ERROR_RESPONSES, Page, PageParams, page_of
from app.schemas.fraud import (
    AppealDecision,
    AppealIn,
    AppealOut,
    CaseDetail,
    CaseOpen,
    CaseOut,
    DecisionIn,
    DecisionOut,
    EvidenceIn,
    EvidenceOut,
    NoteIn,
    ReportCreate,
    ReportDetail,
    ReportOut,
    Triage,
)
from app.services import fraud_decisions as dec
from app.services import fraud_service as svc

reports = APIRouter(prefix="/fraud-reports", tags=["Fraud reports"], responses=ERROR_RESPONSES)
cases = APIRouter(prefix="/investigations", tags=["Investigations"], responses=ERROR_RESPONSES)
appeals = APIRouter(prefix="/appeals", tags=["Appeals"], responses=ERROR_RESPONSES)


@reports.post(
    "",
    response_model=ReportOut,
    status_code=201,
    summary="Submit a fraud report. Reports never blacklist anyone automatically.",
)
def submit(body: ReportCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Submit a fraud report. Reports never blacklist anyone automatically."""
    return svc.submit_report(db, user, body.model_dump())


@reports.get("", response_model=Page[ReportOut], summary="Your reports (admins: all)")
def list_reports(
    status: str | None = None,
    category: str | None = None,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Your reports (admins: all)."""
    items, total = svc.list_reports(db, user, status, category, p.limit, p.offset)
    return page_of(items, total, p, ReportOut)


@reports.get("/{report_id}", response_model=ReportDetail)
def get_report(report_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """One fraud report with its evidence."""
    rep, ev = svc.get_report(db, user, report_id)
    return ReportDetail(report=ReportOut.model_validate(rep), evidence=[EvidenceOut.model_validate(e) for e in ev])


@reports.post(
    "/{report_id}/evidence", response_model=EvidenceOut, status_code=201, summary="Attach evidence to your report"
)
def add_evidence(
    report_id: uuid.UUID, body: EvidenceIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Attach evidence to your report."""
    return svc.add_report_evidence(db, user, report_id, body.kind, body.description, body.content)


@reports.post(
    "/{report_id}/triage", response_model=ReportOut, summary="Admin triage (TRIAGED / NEEDS_EVIDENCE / DISMISSED)"
)
def triage(report_id: uuid.UUID, body: Triage, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Admin triage (TRIAGED / NEEDS_EVIDENCE / DISMISSED)."""
    return svc.triage(db, admin, report_id, body.status, body.note)


@cases.post("", response_model=CaseOut, status_code=201, summary="Admin opens an investigation case for a report")
def open_case(body: CaseOpen, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Admin opens an investigation case for a report."""
    return svc.open_case(db, admin, body.report_id, body.assignee_id)


@cases.get("", response_model=Page[CaseOut])
def list_cases(
    status: str | None = None,
    assigned_to: uuid.UUID | None = None,
    p: PageParams = Depends(),
    admin: User = Depends(current_admin),
    db: Session = Depends(get_db),
):
    """Investigation cases."""
    items, total = svc.list_cases(db, status, assigned_to, p.limit, p.offset)
    return page_of(items, total, p, CaseOut)


@cases.get("/{case_id}", response_model=CaseDetail, summary="Full case file (admins only)")
def case_detail(case_id: uuid.UUID, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Full case file (admins only)."""
    return svc.case_detail(db, admin, case_id)


@cases.post("/{case_id}/evidence", response_model=EvidenceOut, status_code=201)
def case_evidence(
    case_id: uuid.UUID, body: EvidenceIn, admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Add evidence to a case."""
    return svc.add_case_evidence(db, admin, case_id, body.kind, body.description, body.content)


@cases.post("/{case_id}/notes", status_code=201)
def case_note(case_id: uuid.UUID, body: NoteIn, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Add a note to a case."""
    svc.add_note(db, admin, case_id, body.note)
    return {"status": "recorded"}


@cases.post(
    "/{case_id}/decision",
    response_model=DecisionOut,
    status_code=201,
    summary="Human decision. VERIFIED_ISSUE requires cited evidence; AI can never make this call.",
)
def decision(case_id: uuid.UUID, body: DecisionIn, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Human decision. VERIFIED_ISSUE requires cited evidence; AI can never make this call."""
    return dec.decide(
        db, admin, case_id, body.decision, body.reason, body.evidence_ids, [t.model_dump() for t in body.flag_targets]
    )


@cases.get("/{case_id}/summary", summary="Advisory AI/rule-based evidence summary (never a decision)")
def summary(case_id: uuid.UUID, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Advisory AI/rule-based evidence summary (never a decision)."""
    return dec.summarize_case(db, admin, case_id)


@cases.post(
    "/{case_id}/appeals",
    response_model=AppealOut,
    status_code=201,
    summary="Affected candidate / organization admin appeals a VERIFIED_ISSUE decision",
)
def appeal(case_id: uuid.UUID, body: AppealIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Affected candidate / organization admin appeals a VERIFIED_ISSUE decision."""
    return dec.submit_appeal(db, user, case_id, body.grounds)


@appeals.get("", response_model=Page[AppealOut])
def list_appeals(
    status: str | None = None,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Appeals visible to the user."""
    items, total = dec.list_appeals(db, user, status, p.limit, p.offset)
    return page_of(items, total, p, AppealOut)


@appeals.post(
    "/{appeal_id}/decision",
    response_model=AppealOut,
    summary="Admin decision on an appeal (cannot be the original decision-maker)",
)
def appeal_decision(
    appeal_id: uuid.UUID, body: AppealDecision, admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Admin decision on an appeal (cannot be the original decision-maker)."""
    return dec.decide_appeal(db, admin, appeal_id, body.outcome, body.reason)
