"""Registration and login endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.ratelimit import rate_limit
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.schemas.common import ERROR_RESPONSES
from app.services import user_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[rate_limit("register", "rl_register")],
    responses=ERROR_RESPONSES,
    summary="Register a CANDIDATE or HR account (local auth provider only)",
)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    """Only CANDIDATE and HR can be self-selected. Privileged roles are granted by a SUPER_ADMIN."""
    return user_service.register(db, body.email, body.password, body.full_name, body.role)


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[rate_limit("login", "rl_login")],
    responses=ERROR_RESPONSES,
    summary="Exchange credentials for a short-lived JWT",
)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    """Exchange credentials for a short-lived JWT."""
    token, ttl, _ = user_service.login(db, body.email, body.password)
    return TokenResponse(access_token=token, expires_in=ttl)
