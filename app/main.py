from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import os

# Import routers
from .api.overview import router as overview_router
from .api.quotations import router as quotations_router
from .api.sales_order import router as sales_router
from .api.filters import router as filters_router

# Root directory of the project
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

app = FastAPI(title="DBMSC | Automation Dashboard API", version="2.0.0")

# Allow CORS for development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(overview_router, prefix="/api")
app.include_router(quotations_router, prefix="/api")
app.include_router(sales_router, prefix="/api")
app.include_router(filters_router, prefix="/api")

@app.post("/api/clear-cache")
async def clear_backend_cache():
    from .core.data_service import data_provider
    data_provider.clear_cache()
    return {"message": "Cache cleared"}

# Mount Static Files (Frontend Directory)
frontend_path = os.path.join(BASE_DIR, "frontend")
if os.path.exists(frontend_path):
    app.mount("/static", StaticFiles(directory=frontend_path), name="static")

@app.get("/")
async def root():
    index_path = os.path.join(BASE_DIR, "frontend", "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"error": "Frontend index.html not found"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=5000, reload=False)


