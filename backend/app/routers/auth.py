from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_access_token, get_current_user_optional, verify_password
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas import DemoSwitchRequest, LoginRequest, TokenResponse, UserOut
from app.services.audit_service import record_audit

router = APIRouter(prefix="/api/auth", tags=["Authentication & RBAC"])


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(User).where(User.email == payload.email.lower().strip()))
    user = res.scalar_one_or_none()
    if not user or not user.is_active or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Felaktig e-postadress eller lösenord",
        )
    token = create_access_token(user)
    client_ip = request.client.host if request.client else "127.0.0.1"
    await record_audit(
        db,
        action="USER_LOGIN",
        module="Auth & RBAC",
        actor=user.email,
        target=f"role={user.role}",
        details=f"{user.full_name} loggade in via JWT (HS256)",
        ip_address=client_ip,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/demo-switch", response_model=TokenResponse)
async def demo_switch_role(payload: DemoSwitchRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """Issues a real signed JWT for the chosen demo RBAC role (disabled in production)."""
    if settings.environment == "production" or not settings.allow_demo_switch:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo-rollväxling är inaktiverad i produktion. Logga in med e-post och lösenord.",
        )
    res = await db.execute(select(User).where(User.role == payload.role))
    user = res.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="Demo-roll hittades inte")
    token = create_access_token(user)
    client_ip = request.client.host if request.client else "127.0.0.1"
    await record_audit(
        db,
        action="RBAC_ROLE_SWITCHED",
        module="Auth & RBAC",
        actor=user.email,
        target=f"role={user.role}",
        details=f"Växlade aktiv RBAC-session till {user.full_name} ({user.role})",
        ip_address=client_ip,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut | None)
async def get_me(user: User | None = Depends(get_current_user_optional)):
    return UserOut.model_validate(user) if user else None
