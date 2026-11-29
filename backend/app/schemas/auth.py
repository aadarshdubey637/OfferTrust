from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from app.models.enums import Role, UserStatus
from app.schemas.common import ORM


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str | None = Field(default=None, max_length=200)
    role: Role = Role.CANDIDATE


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class UserOut(ORM):
    id: uuid.UUID
    email: str
    role: Role
    status: UserStatus
    created_at: datetime


class ProfileOut(ORM):
    user_id: uuid.UUID
    full_name: str | None
    phone: str | None
    headline: str | None
    location: str | None


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    headline: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=200)


class RoleChange(BaseModel):
    role: Role
    reason: str = Field(min_length=10, max_length=500)


class StatusChange(BaseModel):
    status: UserStatus
    reason: str = Field(min_length=10, max_length=500)
