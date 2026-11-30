"""Authentication dependencies. Identity comes from a *verified* JWT; roles come only from the DB."""

from __future__ import annotations

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import Forbidden, Unauthorized
from app.core.security import verify_access_token
from app.models import Profile, User
from app.models.enums import Role, UserStatus

bearer_scheme = HTTPBearer(auto_error=False, description="JWT access token")


def _resolve_user(db: Session, claims: dict) -> User:
    from app.core.config import get_settings

    sub = str(claims["sub"])
    user = db.execute(select(User).where(User.auth_subject == sub)).scalar_one_or_none()
    if user is None and get_settings().auth_provider == "supabase":
        email = str(claims.get("email") or "").lower().strip()
        if not email:
            raise Unauthorized("Token carries no email", code="INVALID_TOKEN")
        # JIT-provision as the LEAST privileged role. Never read role from token metadata.
        user = User(auth_subject=sub, email=email, role=Role.CANDIDATE, status=UserStatus.ACTIVE)
        db.add(user)
        db.flush()
        db.add(Profile(user_id=user.id))
        db.commit()
    if user is None:
        raise Unauthorized("Unknown user", code="INVALID_TOKEN")
    return user


def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency: the authenticated, active user for this request (roles come from the database, never the token)."""
    if creds is None or creds.scheme.lower() != "bearer":
        raise Unauthorized("Missing bearer token", code="MISSING_TOKEN")
    claims = verify_access_token(creds.credentials)
    user = _resolve_user(db, claims)
    if user.status != UserStatus.ACTIVE:
        raise Forbidden("Account disabled", code="ACCOUNT_DISABLED")
    request.state.user_id = str(user.id)
    return user


def require_roles(*roles: Role):
    """Dependency factory that allows only users holding one of the given roles."""
    allowed = set(roles)

    def dep(user: User = Depends(get_current_user)) -> User:
        """Allow the request only when the signed-in user has one of the required roles."""
        if user.role not in allowed:
            raise Forbidden("Your role is not permitted to perform this action", code="ROLE_FORBIDDEN")
        return user

    return dep


ADMIN_ROLES = (Role.VERIFICATION_ADMIN, Role.SUPER_ADMIN)
ORG_ROLES = (Role.HR, Role.COMPANY_ADMIN)

current_candidate = require_roles(Role.CANDIDATE)
current_org_user = require_roles(*ORG_ROLES)
current_admin = require_roles(*ADMIN_ROLES)
current_super_admin = require_roles(Role.SUPER_ADMIN)
