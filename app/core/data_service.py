import pandas as pd
import requests
from io import BytesIO
import json
import time
import os
from ..utils.helpers import (
    calculate_kpis, get_error_distribution, get_material_frequencies, 
    parse_json_column, get_top_requesters, get_hourly_trends,
    get_timeframe_trends, get_total_line_items_count, get_material_match_failure_rate,
    format_df_for_json, get_processing_heatmap, get_sales_volume_trends,
    parse_time_taken, combine_date_time
)

SHAREPOINT_URL = (
    "https://dbmscsteel-my.sharepoint.com/"
    ":x:/g/personal/aiagent_dbmscsteel_ae/"
    "IQAc_n0SMulJTqTsIx7q1-XoAVkLPrFo1ge-iKtuevuskRw"
    "?download=1"
)

HEADERS = {"User-Agent": "Mozilla/5.0"}

class DataProvider:
    def __init__(self):
        self.cache = {
            "quotation_df": None,
            "sales_df": None,
            "merged_df": None,
            "last_fetch": 0,
            "ttl": 300 # 5 minutes cache
        }
        self.root_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

    def _should_refresh(self):
        return self.cache["merged_df"] is None or (time.time() - self.cache["last_fetch"] > self.cache["ttl"])

    def clear_cache(self):
        self.cache["last_fetch"] = 0
        self.cache["merged_df"] = None
        self.cache["quotation_df"] = None
        self.cache["sales_df"] = None

    def _fetch_raw_data(self):
        if not self._should_refresh():
            return

        try:
            try:
                response = requests.get(SHAREPOINT_URL, headers=HEADERS, allow_redirects=True, timeout=20)
                response.raise_for_status()
                content = response.content
            except Exception as e:
                print(f"SharePoint fetch failed, falling back to local file: {e}")
                local_path = os.path.join(self.root_dir, "data", "Automation_tracker.xlsx")
                if os.path.exists(local_path):
                    with open(local_path, "rb") as f:
                        content = f.read()
                else:
                    raise Exception(f"Failed to fetch SharePoint data and local fallback missing at {local_path}.")
            
            xl = pd.ExcelFile(BytesIO(content))
            
            quotation_df = pd.read_excel(xl, sheet_name="Quotation").fillna("")
            sales_df = pd.read_excel(xl, sheet_name="Sales").fillna("")
            
            # Tag data types
            quotation_df['Type'] = 'Quote'
            sales_df['Type'] = 'Sales'
            
            for df in [quotation_df, sales_df]:
                def safe_parse(col_name):
                    if col_name in df.columns:
                        def _fix_date(val):
                            import datetime
                            if pd.isna(val) or str(val) in ('NaT', 'nan', ''): return pd.NaT
                            if isinstance(val, (datetime.datetime, datetime.date)):
                                # Reverses Excel's US-locale silent mapping of DD/MM/YYYY to MM/DD/YYYY
                                return pd.to_datetime(val.strftime('%m/%d/%Y'), dayfirst=True, errors='coerce')
                            return pd.to_datetime(val, dayfirst=True, errors='coerce')
                        df[col_name] = df[col_name].apply(_fix_date)
                
                safe_parse('Date Received')
                safe_parse('Date Submitted')

            self.cache["quotation_df"] = quotation_df
            self.cache["sales_df"] = sales_df
            self.cache["merged_df"] = pd.concat([quotation_df, sales_df], ignore_index=True)
            self.cache["last_fetch"] = time.time()
            
        except Exception as e:
            print(f"Error fetching data: {str(e)}")
            raise e

    def _filter_df(self, df: pd.DataFrame, filters=None):
        if df.empty or filters is None:
            return df
        
        filtered_df = df.copy()

        # Date Range Filter
        if filters.date_range:
            now = pd.Timestamp.now()
            if filters.date_range == '24h':
                filtered_df = filtered_df[filtered_df['Date Received'] >= (now - pd.Timedelta(days=1))]
            elif filters.date_range == '7d':
                filtered_df = filtered_df[filtered_df['Date Received'] >= (now - pd.Timedelta(days=7))]
            elif filters.date_range == 'custom' and filters.start_date and filters.end_date:
                start = pd.to_datetime(filters.start_date)
                end = pd.to_datetime(filters.end_date) + pd.Timedelta(days=1) - pd.Timedelta(seconds=1)
                filtered_df = filtered_df[(filtered_df['Date Received'] >= start) & (filtered_df['Date Received'] <= end)]

        # Transaction Type Filter
        if filters.transaction_type:
            filtered_df = filtered_df[filtered_df['Type'].astype(str).str.contains(filters.transaction_type, case=False, na=False)]

        # Status Filter (Submitted/Success vs Fail/Error)
        if filters.status:
            if filters.status.lower() == 'submitted':
                filtered_df = filtered_df[filtered_df['Status'].astype(str).str.contains('Submitted', case=False, na=False)]
            elif filters.status.lower() == 'fail':
                filtered_df = filtered_df[filtered_df['Status'].astype(str).str.contains('Fail', case=False, na=False)]

        # Sender Filter
        if filters.sender:
            filtered_df = filtered_df[filtered_df['Email from'].astype(str).str.contains(filters.sender, case=False, na=False)]

        # Document Number Filter
        if filters.doc_number:
            col = 'Document number' if 'Document number' in filtered_df.columns else ('Doc Number' if 'Doc Number' in filtered_df.columns else ('Sales Order No.' if 'Sales Order No.' in filtered_df.columns else ''))
            if col:
                filtered_df = filtered_df[filtered_df[col].astype(str).str.contains(filters.doc_number, case=False, na=False)]

        # Bid/Sale Toggle (Dashboard 2 & 3)
        if filters.bid_sale and 'Bid/Sale' in filtered_df.columns:
            filtered_df = filtered_df[filtered_df['Bid/Sale'].astype(str).str.contains(filters.bid_sale, case=False, na=False)]

        # Material Search (JSON Filter)
        if filters.material_code and 'Line Items' in filtered_df.columns:
            def search_json(val):
                items = val if isinstance(val, list) else parse_json_column(val)
                return any(str(item.get('material', '')).lower() == str(filters.material_code).lower() for item in items)
            filtered_df = filtered_df[filtered_df['Line Items'].apply(search_json)]

        return filtered_df

    def get_overview_kpis(self, filters=None):
        self._fetch_raw_data()
        merged_df = self._filter_df(self.cache["merged_df"], filters)
        quotation_df = self._filter_df(self.cache["quotation_df"], filters)
        sales_df = self._filter_df(self.cache["sales_df"], filters)
        
        kpis = calculate_kpis(merged_df)
        kpis['quote_count'] = len(quotation_df)
        kpis['sales_count'] = len(sales_df)
        return json.loads(json.dumps(kpis, default=str))

    def get_quotation_kpis(self, filters=None):
        self._fetch_raw_data()
        quotation_df = self._filter_df(self.cache["quotation_df"], filters)
        kpis = calculate_kpis(quotation_df)
        kpis['total_line_items'] = get_total_line_items_count(quotation_df)
        return json.loads(json.dumps(kpis, default=str))

    def get_sales_kpis(self, filters=None):
        self._fetch_raw_data()
        sales_df = self._filter_df(self.cache["sales_df"], filters)
        kpis = calculate_kpis(sales_df)
        kpis['material_match_fail_rate'] = float(get_material_match_failure_rate(sales_df))
        return json.loads(json.dumps(kpis, default=str))

    # --- Overview Visuals ---
    def get_overview_errors(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["merged_df"], filters)
        return get_error_distribution(df)

    def get_overview_top_requesters(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["merged_df"], filters)
        return get_top_requesters(df)

    def get_overview_trends(self, filters=None, timeframe="daily"):
        self._fetch_raw_data()
        merged_df = self._filter_df(self.cache["merged_df"], filters)
        quotation_df = self._filter_df(self.cache["quotation_df"], filters)
        sales_df = self._filter_df(self.cache["sales_df"], filters)
        
        # Group by timeframe and count
        merged_agg = get_timeframe_trends(merged_df, timeframe)
        quote_agg = get_timeframe_trends(quotation_df, timeframe)
        sales_agg = get_timeframe_trends(sales_df, timeframe)
        
        # Align all series by the dates present in the merged set
        dates = sorted(merged_agg.keys())
        
        return {
            "dates": dates,
            "total": [merged_agg.get(d, 0) for d in dates],
            "quotes": [quote_agg.get(d, 0) for d in dates],
            "sales": [sales_agg.get(d, 0) for d in dates]
        }

    def get_overview_recent_executions(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["merged_df"], filters)
        
        # Coalesce dates for a reliable sort across both types
        df_sorted = df.copy()
        date_col = 'Date Received' if 'Date Received' in df_sorted.columns else None
        alt_date_col = 'Date Submitted' if 'Date Submitted' in df_sorted.columns else None
        
        if date_col and alt_date_col:
            df_sorted['Sort_Date'] = df_sorted[date_col].fillna(df_sorted[alt_date_col])
        elif date_col:
            df_sorted['Sort_Date'] = df_sorted[date_col]
        else:
            df_sorted['Sort_Date'] = df_sorted.index
            
        recent = df_sorted.sort_values("Sort_Date", ascending=False).head(30)
        
        # Drop the temporary sort column before returning
        if 'Sort_Date' in recent.columns:
            recent = recent.drop(columns=['Sort_Date'])
            
        return format_df_for_json(recent).to_dict(orient="records")

    def get_processing_heatmap_data(self, filters=None):
        self._fetch_raw_data()
        # Per user request, heatmap should only represent the Quotation sheet
        df = self._filter_df(self.cache["quotation_df"], filters)
        return get_processing_heatmap(df)

    # --- Quotation Visuals ---
    def get_quotation_top_materials(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["quotation_df"], filters)
        return get_material_frequencies(df)

    def get_quotation_bid_sale_distribution(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["quotation_df"], filters)
        if df.empty: return {}
        return df['Bid/Sale'].value_counts().to_dict()

    def get_quotation_hourly_trends(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["quotation_df"], filters)
        return get_hourly_trends(df)

    def get_quotation_detailed_logs(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["quotation_df"], filters)
        return format_df_for_json(df).to_dict(orient="records")

    # --- Sales Visuals ---
    def get_sales_failure_root_causes(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["sales_df"], filters)
        return get_error_distribution(df)

    def _parse_time_taken(self, val):
        """Parse a Time taken value into seconds using common helper."""
        return parse_time_taken(val)

    def get_sales_scatter_data(self, filters=None):
        self._fetch_raw_data()
        sales_df = self._filter_df(self.cache["sales_df"], filters)
        if sales_df.empty:
            return {"success": [], "failure": [], "chart_mode": "timeline", "unit": "s"}

        success_list = []
        failure_list = []
        processing_times = []  # collect all valid times to determine scale

        # Compute processing times from Date Received/Submitted as primary source
        d_rec, t_rec = 'Date Received', 'Time Received'
        d_sub, t_sub = 'Date Submitted', 'Time Submitted'
        
        if d_rec in sales_df.columns and d_sub in sales_df.columns:
            start_ts = combine_date_time(sales_df, d_rec, t_rec)
            end_ts = combine_date_time(sales_df, d_sub, t_sub)
            
            deltas = (end_ts - start_ts).dt.total_seconds()
            
            for i, (idx, row) in enumerate(sales_df.iterrows()):
                seconds = deltas.loc[idx]
                if pd.notna(seconds) and seconds > 0:
                    has_time_data = True
                processing_times.append((idx, row, seconds if pd.notna(seconds) and seconds > 0 else None))
        else:
            # Fallback to current parse method if columns missing (unlikely but safe)
            for i, row in sales_df.iterrows():
                seconds = self._parse_time_taken(row.get('Time taken'))
                if seconds is not None and seconds > 0:
                    has_time_data = True
                processing_times.append((i, row, seconds))

        # Determine the best unit and chart mode
        valid_secs = [t for (_, _, t) in processing_times if t is not None and t > 0]
        total_rows = len(processing_times)
        # Need at least 10% of rows with valid time data for a meaningful scatter
        min_data_threshold = max(2, int(total_rows * 0.1))

        if has_time_data and len(valid_secs) >= min_data_threshold:
            max_t = max(valid_secs)
            min_t = min(valid_secs)
            # Auto-detect unit: ms if all values < 1s, minutes if max > 300s
            if max_t < 1:
                unit = "ms"
                unit_label = "Milliseconds"
                scale = 1000
            elif max_t > 300:
                unit = "min"
                unit_label = "Minutes"
                scale = 1 / 60
            else:
                unit = "s"
                unit_label = "Seconds"
                scale = 1

            for i, row, seconds in processing_times:
                status = str(row.get('Status', '')).lower()
                val = (seconds * scale) if seconds is not None and seconds > 0 else 0
                doc_num = row.get('Document number') or row.get('Sales Order No.') or 'N/A'
                point = {
                    "x": round(val, 2), 
                    "y": i, 
                    "exec_id": str(row.get('Execution id', 'N/A')),
                    "doc_num": str(doc_num)
                }
                if 'submitted' in status:
                    success_list.append(point)
                elif 'fail' in status:
                    failure_list.append(point)

            return {
                "success": success_list,
                "failure": failure_list,
                "chart_mode": "processing_time",
                "unit": unit,
                "unit_label": unit_label
            }
        else:
            # Fallback: timeline mode - use Date Received as x-axis
            import random
            random.seed(42)  # reproducible jitter
            for i, row, _ in processing_times:
                status = str(row.get('Status', '')).lower()
                try:
                    dr = pd.to_datetime(row.get('Date Received'), dayfirst=True, errors='coerce')
                    date_str = dr.strftime('%Y-%m-%d %H:%M:%S') if pd.notna(dr) else None
                except:
                    date_str = None

                if date_str is None:
                    continue

                # Use jittered y for visual spread
                jitter = round(random.uniform(0, 100), 1)
                doc_num = row.get('Document number') or row.get('Sales Order No.') or 'N/A'
                point = {
                    "x": date_str, 
                    "y": jitter,
                    "exec_id": str(row.get('Execution id', 'N/A')),
                    "doc_num": str(doc_num)
                }

                if 'submitted' in status:
                    success_list.append(point)
                elif 'fail' in status:
                    failure_list.append(point)

            return {
                "success": success_list,
                "failure": failure_list,
                "chart_mode": "timeline",
                "unit": "date"
            }

    def get_sales_trends(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["sales_df"], filters)
        return get_sales_volume_trends(df)

    def get_sales_detailed_logs(self, filters=None):
        self._fetch_raw_data()
        df = self._filter_df(self.cache["sales_df"], filters)
        return format_df_for_json(df).to_dict(orient="records")

    def get_filter_options(self):
        """
        Returns unique values for filter dropdowns to be used in the UI.
        """
        self._fetch_raw_data()
        merged_df = self.cache["merged_df"]
        
        # Get unique senders (Email from)
        senders = sorted([str(s) for s in merged_df['Email from'].unique() if s and not pd.isna(s)])
        
        # Get unique Bid/Sale options
        bid_sale_options = sorted([str(b) for b in merged_df['Bid/Sale'].unique() if b and not pd.isna(b)])
        
        return {
            "transaction_types": ["Quote", "Sales"],
            "statuses": ["Submitted", "Fail"],
            "senders": senders,
            "bid_sale_options": bid_sale_options
        }

# Singleton instance for the service
data_provider = DataProvider()



