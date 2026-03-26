from fastapi import APIRouter, HTTPException, Depends
from ..core.data_service import data_provider
from ..models.filters import FilterParams

router = APIRouter(prefix="/Sales order", tags=["Sales Order"])

@router.get("/kpis")
async def get_sales_order_kpis(filters: FilterParams = Depends()):
    try:
        return data_provider.get_sales_kpis(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/failure-root-causes")
async def get_sales_errors(filters: FilterParams = Depends()):
    try:
        return data_provider.get_sales_failure_root_causes(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/scatter-data")
async def get_sales_scatter(filters: FilterParams = Depends()):
    try:
        return data_provider.get_sales_scatter_data(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/trends")
async def get_sales_trends(filters: FilterParams = Depends()):
    try:
        return data_provider.get_sales_trends(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/detailed-logs")
async def get_sales_logs(filters: FilterParams = Depends()):
    try:
        return data_provider.get_sales_detailed_logs(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
