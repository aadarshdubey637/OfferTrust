"""Assembles all v1 routers under one APIRouter."""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    admin,
    assistant,
    auth,
    consent,
    credentials,
    documents,
    employers,
    fraud,
    ledger,
    misc,
    offers,
    organizations,
    scam_check,
    users,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(organizations.router)
api_router.include_router(offers.router)
api_router.include_router(documents.router)
api_router.include_router(credentials.public)
api_router.include_router(employers.router)
api_router.include_router(ledger.router)
api_router.include_router(scam_check.router)
api_router.include_router(credentials.router)
api_router.include_router(consent.router)
api_router.include_router(consent.hr)
api_router.include_router(consent.vr)
api_router.include_router(fraud.reports)
api_router.include_router(fraud.cases)
api_router.include_router(fraud.appeals)
api_router.include_router(misc.notifications)
api_router.include_router(misc.audit)
api_router.include_router(misc.compensation)
api_router.include_router(misc.transparency)
api_router.include_router(misc.coordinator)
api_router.include_router(misc.directory)
api_router.include_router(admin.router)
api_router.include_router(assistant.router)
