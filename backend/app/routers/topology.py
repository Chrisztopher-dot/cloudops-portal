from fastapi import APIRouter

from app.services.topology_service import get_network_topology, get_terraform_drift

router = APIRouter(prefix="/api/topology", tags=["Network Topology & Terraform Drift"])


@router.get("/network")
async def network_topology():
    return get_network_topology()


@router.get("/drift")
async def terraform_drift():
    return get_terraform_drift()
