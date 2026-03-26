from pydantic import BaseModel
from typing import Optional

class FilterParams(BaseModel):
    date_range: Optional[str] = None # '24h', '7d', 'custom'
    start_date: Optional[str] = None # 'YYYY-MM-DD'
    end_date: Optional[str] = None   # 'YYYY-MM-DD'
    transaction_type: Optional[str] = None # 'Quote', 'Sales'
    status: Optional[str] = None # 'Submitted', 'Fail'
    sender: Optional[str] = None
    doc_number: Optional[str] = None
    bid_sale: Optional[str] = None # 'Bid', 'Sale'
    material_code: Optional[str] = None
