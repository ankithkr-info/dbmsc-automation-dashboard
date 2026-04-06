from fastapi import APIRouter, HTTPException, Depends
from ..core.data_service import data_provider
from ..models.filters import FilterParams

router = APIRouter(prefix="/overview", tags=["Overview"])

@router.get("/kpis")
async def get_overview_kpis(filters: FilterParams = Depends()):
    try:
        return data_provider.get_overview_kpis(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/errors")
async def get_overview_errors(filters: FilterParams = Depends()):
    try:
        return data_provider.get_overview_errors(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/top-requesters")
async def get_overview_requesters(filters: FilterParams = Depends()):
    try:
        return data_provider.get_overview_top_requesters(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/trends")
async def get_overview_trends(timeframe: str = "daily", filters: FilterParams = Depends()):
    try:
        return data_provider.get_overview_trends(filters, timeframe)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/recent-executions")
async def get_overview_recent_executions(filters: FilterParams = Depends()):
    try:
        return data_provider.get_overview_recent_executions(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/heatmap-data")
async def get_overview_heatmap(filters: FilterParams = Depends()):
    try:
        return data_provider.get_processing_heatmap_data(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
