from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user_optional
from app.database import get_db
from app.metrics import IAC_GENERATIONS_COUNTER
from app.models import User
from app.schemas import IaCBlueprintRequest, IaCBlueprintResponse
from app.services.audit_service import record_audit
from app.services.iac_service import build_terraform_zip, generate_terraform_blueprint

router = APIRouter(prefix="/api/iac", tags=["IaC Blueprint Generator"])


@router.post("/generate", response_model=IaCBlueprintResponse)
async def generate_iac(
    payload: IaCBlueprintRequest,
    db: AsyncSession = Depends(get_db),
    user: User | None = Depends(get_current_user_optional),
):
    blueprint = generate_terraform_blueprint(payload)
    IAC_GENERATIONS_COUNTER.labels(environment=payload.environment).inc()
    await record_audit(
        db,
        action="IAC_BLUEPRINT_GENERATED",
        module="IaC Generator",
        actor=user.email if user else "anonymous",
        target=f"{payload.project_name} ({payload.environment})",
        details=(
            f"Terraform blueprint generated: {payload.instance_type}, {payload.vpc_layout}, "
            f"backup={payload.backup_policy}, kms={payload.enable_kms_encryption}"
        ),
    )
    return blueprint


@router.post("/download-zip")
async def download_iac_zip(
    payload: IaCBlueprintRequest,
    db: AsyncSession = Depends(get_db),
    user: User | None = Depends(get_current_user_optional),
):
    zip_bytes = build_terraform_zip(payload)
    filename = f"{payload.project_name}-{payload.environment.lower()}-terraform.zip"
    await record_audit(
        db,
        action="IAC_ZIP_DOWNLOADED",
        module="IaC Generator",
        actor=user.email if user else "anonymous",
        target=filename,
        details=f"Downloaded Terraform ZIP bundle for {payload.project_name} ({payload.environment})",
    )
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
