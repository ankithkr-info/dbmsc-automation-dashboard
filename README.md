# DBMSC | Automation Logs Dashboard

A premium, interactive dashboard built to monitor and analyze automation logs for DBMSC's Quotation and Sales Order workflows. This tool provides real-time insights into processing efficiency, success rates, and volume trends.

## 🚀 Features
- **Multi-Dashboard Interface**: High-level Overview, Quotations Deep Dive, and Sales Orders Deep Dive.
- **Dynamic Filtering**: Filter by date range (24h, 7d, custom), sender, status (PASS/FAIL/PARTIAL), and document number.
- **Interactive Visualizations**:
  - **Volume Trends**: Daily, Weekly, Monthly, and Hourly aggregations.
  - **Status Distribution**: Breakdown of successful vs. failed transactions.
  - **Scatter Plots**: Processing Time vs. Spread.
  - **Heatmaps**: Time-of-day processing distribution.
- **Live Data Ingestion**: Direct integration with SharePoint for the latest automation logs, with local Excel fallback.

## 🛠️ Technology Stack
- **Backend**: FastAPI (Python)
- **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6+)
- **Charting**: ApexCharts.js
- **Icons**: Lucide Icons
- **Data Processing**: Pandas, OpenPyXL

## 📁 Project Structure
- `app/`: Python backend services, API routers, and data processing logic.
  - `api/`: Endpoint definitions.
  - `core/`: Data provider and SharePoint integration.
  - `models/`: Pydantic models for request/response.
  - `utils/`: KPI calculation and data formatting helpers.
- `frontend/`: Single Page Application (SPA) resources.
  - `index.html`: Main interface structure.
  - `style.css`: Modern, responsive styling.
  - `app.js`: Frontend application logic and API communication.
- `data/`: Local fallback storage for Excel trackers.
- `requirements.txt`: Python package dependencies.

## ⚙️ Setup & Installation
1. Ensure Python 3.8+ is installed.
2. Clone the repository and navigate into the project directory.
3. Install the required packages:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the application:
   ```bash
   python -m uvicorn app.main:app --host 127.0.0.1 --port 5000
   ```
5. Open your browser and navigate to:
   `http://127.0.0.1:5000`

## 📊 API Documentation
The backend exposes several API endpoints under `/api/` for KPI retrieval, trend analysis, and filtered log lists. These are used dynamically by the frontend to update dashboard components without page reloads.
