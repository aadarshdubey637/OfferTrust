"""Registration, login, profiles and admin role/status changes."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.config import get_settings
from app.core.exceptions import Conflict, Forbidden, NotFound, Unauthorized
from app.core.security import create_access_token, hash_password, verify_password
from app.models import Profile, User
from app.models.enums import Role, UserStatus
from app.services import audit_service
from app.utils.time import utcnow

SELF_REGISTERABLE = {Role.CANDIDATE, Role.HR}  # privileged roles are never self-assignable


def register(db: Session, email: str, password: str, full_name: str | None, role: Role) -> User:
    """Create a user and profile; self-registration is limited to the candidate, HR and company-admin roles."""
    s = get_settings()
    if s.auth_provider != "local":
        raise Forbidden("Registration is handled by the external identity provider", code="REGISTRATION_DISABLED")
    if not s.allow_open_registration:
        raise Forbidden("Registration is closed", code="REGISTRATION_DISABLED")
    if role not in SELF_REGISTERABLE:
        raise Forbidden("This role cannot be self-assigned", code="ROLE_NOT_SELF_ASSIGNABLE")
    email = email.lower().strip()
    if db.scalar(select(func.count()).select_from(User).where(User.email == email)):
        raise Conflict("Email already registered", code="EMAIL_EXISTS")
    user = User(
        id=uuid.uuid4(), email=email, role=role, status=UserStatus.ACTIVE, password_hash=hash_password(password)
    )
    user.auth_subject = str(user.id)
    db.add(user)
    db.flush()
    db.add(Profile(user_id=user.id, full_name=full_name))
    audit_service.record(db, "AUTH_REGISTER", actor=user, resource_type="user", resource_id=user.id)
    db.commit()
    return user


def login(db: Session, email: str, password: str) -> tuple[str, int, User]:
    """Check credentials (rate-limited, generic failure message) and return a token."""
    email = email.lower().strip()
    ratelimit.hit_named("login-email", email, "rl_login")
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    ok = verify_password(password, user.password_hash if user else None)
    if not ok or user is None:
        audit_service.record_isolated(
            "AUTH_LOGIN", resource_type="user", outcome="FAILURE", metadata={"reason": "bad_credentials"}
        )
        raise Unauthorized("Invalid email or password", code="INVALID_CREDENTIALS")
    if user.status != UserStatus.ACTIVE:
        audit_service.record_isolated(
            "AUTH_LOGIN", actor_id=user.id, resource_type="user", outcome="DENIED", metadata={"reason": "disabled"}
        )
        raise Forbidden("Account disabled", code="ACCOUNT_DISABLED")
    user.last_login_at = utcnow()
    audit_service.record(db, "AUTH_LOGIN", actor=user, resource_type="user", resource_id=user.id)
    db.commit()
    token, ttl = create_access_token(user.id)
    return token, ttl, user


def get_profile(db: Session, user: User) -> Profile:
    """The user's profile."""
    p = db.get(Profile, user.id)
    if p is None:
        p = Profile(user_id=user.id)
        db.add(p)
        db.commit()
    return p


def update_profile(db: Session, user: User, data: dict) -> Profile:
    """Update the user's own profile fields."""
    p = get_profile(db, user)
    for k, v in data.items():
        setattr(p, k, v)
    audit_service.record(
        db,
        "PROFILE_UPDATE",
        actor=user,
        resource_type="profile",
        resource_id=user.id,
        metadata={"fields": sorted(data)},
    )
    db.commit()
    return p


# ---------- admin ----------
def set_role(db: Session, admin: User, target_id: uuid.UUID, role: Role, reason: str) -> User:
    """Super admin changes a user's role (audited)."""
    target = db.get(User, target_id)
    if target is None:
        raise NotFound("User not found")
    if target.id == admin.id:
        raise Forbidden("You cannot change your own role", code="SELF_PROMOTION")
    prev = target.role
    target.role = role
    audit_service.record(
        db,
        "ADMIN_ROLE_CHANGE",
        actor=admin,
        resource_type="user",
        resource_id=target.id,
        metadata={"from": prev.value, "to": role.value, "reason": reason},
    )
    db.commit()
    return target


def set_status(db: Session, admin: User, target_id: uuid.UUID, status: UserStatus, reason: str) -> User:
    """Super admin activates or suspends a user (audited)."""
    target = db.get(User, target_id)
    if target is None:
        raise NotFound("User not found")
    if target.id == admin.id:
        raise Forbidden("You cannot change your own status", code="SELF_MODIFICATION")
    target.status = status
    audit_service.record(
        db,
        "ADMIN_USER_STATUS",
        actor=admin,
        resource_type="user",
        resource_id=target.id,
        metadata={"status": status.value, "reason": reason},
    )
    db.commit()
    return target
