"""Public employer Trust Profile and embeddable badge (read-only, rate-limited, no login)."""

from fastapi import APIRouter, Depends, Path
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.ratelimit import rate_limit
from app.schemas.common import ERROR_RESPONSES
from app.schemas.organization import EmployerProfileOut
from app.services import employer_profile_service

router = APIRouter(
    prefix="/public/employers",
    tags=["Public verification"],
    responses={404: ERROR_RESPONSES[404], 429: ERROR_RESPONSES[429]},
)

DomainParam = Path(min_length=1, max_length=employer_profile_service.MAX_DOMAIN_LENGTH)
BADGE_HEADERS = {
    "Cache-Control": "public, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    # the badge is meant to be embedded on employers' own sites, so it may be loaded cross-origin
    "Cross-Origin-Resource-Policy": "cross-origin",
}


@router.get(
    "/{domain}",
    response_model=EmployerProfileOut,
    dependencies=[rate_limit("public", "rl_public")],
    summary="Trust Profile of a currently verified employer (bucketed counts; no people, pay or flags)",
)
def employer_profile(domain: str = DomainParam, db: Session = Depends(get_db)):
    """Trust Profile of a currently verified employer; anything else is a uniform 404."""
    return employer_profile_service.public_profile(db, domain)


@router.get(
    "/{domain}/badge.svg",
    dependencies=[rate_limit("public", "rl_public")],
    responses={200: {"content": {"image/svg+xml": {}}}},
    summary="Embeddable SVG badge for a currently verified employer",
)
def employer_badge(domain: str = DomainParam, db: Session = Depends(get_db)) -> Response:
    """Embeddable SVG badge for a currently verified employer; 404 otherwise."""
    svg = employer_profile_service.badge_svg(db, domain)
    return Response(content=svg, media_type="image/svg+xml", headers=BADGE_HEADERS)
