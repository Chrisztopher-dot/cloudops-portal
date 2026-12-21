from fastapi import APIRouter

from app.redis_client import cache_client
from app.services.finops_service import get_finops_overview

router = APIRouter(prefix="/api/finops", tags=["FinOps & Cost Optimization"])


@router.get("/overview")
async def finops_overview():
    cached = await cache_client.get_json("finops:overview")
    if cached:
        return {**cached, "cached": True}
    data = get_finops_overview()
    await cache_client.set_json("finops:overview", data, ttl_seconds=20)
    return {**data, "cached": False}
