"""Current-user and profile endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.auth import ProfileOut, ProfileUpdate, UserOut
from app.schemas.common import ERROR_RESPONSES
from app.services import user_service

router = APIRouter(prefix="/me", tags=["Profile"], responses=ERROR_RESPONSES)


@router.get("", response_model=UserOut, summary="Current user (role comes from the database, never from the token)")
def me(user: User = Depends(get_current_user)):
    """Current user (role comes from the database, never from the token)."""
    return user


@router.get("/profile", response_model=ProfileOut)
def get_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The current user's profile."""
    return user_service.get_profile(db, user)


@router.patch("/profile", response_model=ProfileOut)
def patch_profile(body: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Update the current user's profile."""
    return user_service.update_profile(db, user, body.model_dump(exclude_unset=True))
