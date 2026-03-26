from fastapi import APIRouter, HTTPException, Depends
from ..core.data_service import data_provider
from ..models.filters import FilterParams

router = APIRouter(prefix="/Quotation", tags=["Quotations"])

@router.get("/kpis")
async def get_quotation_kpis(filters: FilterParams = Depends()):
    try:
        return data_provider.get_quotation_kpis(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/top-materials")
async def get_quotation_materials(filters: FilterParams = Depends()):
    try:
        return data_provider.get_quotation_top_materials(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/bid-sale-distribution")
async def get_quotation_bid_distribution(filters: FilterParams = Depends()):
    try:
        return data_provider.get_quotation_bid_sale_distribution(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/hourly-trends")
async def get_quotation_hourly(filters: FilterParams = Depends()):
    try:
        return data_provider.get_quotation_hourly_trends(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/detailed-logs")
async def get_quotation_logs(filters: FilterParams = Depends()):
    try:
        return data_provider.get_quotation_detailed_logs(filters)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
