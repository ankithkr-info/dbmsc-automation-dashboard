from fastapi import APIRouter, HTTPException
from ..core.data_service import data_provider

router = APIRouter(prefix="/filters", tags=["Filters"])

@router.get("/options")
async def get_filter_options():
    try:
        return data_provider.get_filter_options()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
