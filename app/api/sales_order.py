from fastapi import APIRouter, HTTPException, Depends
from ..core.data_service import data_provider
from ..models.filters import FilterParams
import requests
from requests.auth import HTTPBasicAuth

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

@router.get("/odata/{doc_number}")
async def get_sales_odata(doc_number: str):
    try:
        doc_num_padded = doc_number.zfill(10)
        
        header_url = f"http://10.20.10.231:8000/sap/opu/odata/sap/ZSALES_ORDER_GET_SRV/ZSALH_STR1Set?$filter=Saldocumnt eq '{doc_num_padded}'&$format=json&sap-client=400"
        item_url = f"http://10.20.10.231:8000/sap/opu/odata/sap/ZSALES_ORDER_GET_SRV/ZSALI_STR1Set?$filter=Saldocumnt eq '{doc_num_padded}'&$format=json&sap-client=400"
        
        auth = HTTPBasicAuth('AI_AGENT', 'Welcome@123')
        
        h_resp = requests.get(header_url, auth=auth, timeout=15)
        i_resp = requests.get(item_url, auth=auth, timeout=15)
        
        return {
            "header": h_resp.json() if h_resp.status_code == 200 else {"error": h_resp.text},
            "items": i_resp.json() if i_resp.status_code == 200 else {"error": i_resp.text},
            "status_code": h_resp.status_code
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
