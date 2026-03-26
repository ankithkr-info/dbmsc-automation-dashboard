import pandas as pd
import json
import datetime
import re

def format_df_for_json(df):
    """Auxiliary to make dates/times JSON serializable as strings"""
    temp_df = df.copy()
    for col in temp_df.columns:
        # Handle full datetime objects
        if pd.api.types.is_datetime64_any_dtype(temp_df[col]):
            temp_df[col] = temp_df[col].dt.strftime('%d/%m/%Y %H:%M:%S').fillna('')
        # Handle time objects (common in Excel)
        elif temp_df[col].apply(lambda x: isinstance(x, datetime.time)).any():
            temp_df[col] = temp_df[col].apply(lambda x: x.strftime('%H:%M:%S') if isinstance(x, datetime.time) else str(x)).fillna('')
        # Ensure any remaining timestamps are strings
        elif temp_df[col].apply(lambda x: isinstance(x, (pd.Timestamp, datetime.date))).any():
            temp_df[col] = temp_df[col].apply(lambda x: str(x) if not pd.isna(x) else '').fillna('')
    
    # Add Total Quantities specifically for Quotations if Line Items exist
    if 'Line Items' in temp_df.columns:
        def calc_total_qty(val):
            items = val if isinstance(val, list) else parse_json_column(val)
            return sum(float(item.get('quantity', 0)) for item in items if str(item.get('quantity', '0')).replace('.','',1).isdigit())
        temp_df['Total Quantities'] = temp_df['Line Items'].apply(calc_total_qty)
            
    return temp_df


def parse_json_column(val):
    if pd.isna(val) or val == "":
        return []
    if isinstance(val, (list, dict)):
        return val
    try:
        # Some values might have 'NaN' inside the JSON which is invalid, cleaning it if necessary
        return json.loads(val.replace(': NaN', ': null').replace(': nan', ': null'))
    except (json.JSONDecodeError, TypeError):
        return []

def calculate_kpis(df):
    if df.empty:
        return {
            "total_requested": 0,
            "success_count": 0,
            "fail_count": 0,
            "success_rate": 0,
            "avg_processing_time_sec": 0
        }
    
    total = len(df)
    success = len(df[df['Status'].astype(str).str.contains('Submitted', case=False, na=False)])
    fail = len(df[df['Status'].astype(str).str.contains('Fail', case=False, na=False)])
    
    # Simple success rate calculation
    success_rate = (success / total * 100) if total > 0 else 0
    
    # Calculate average time taken
    avg_time = 0
    if 'Time taken' in df.columns:
        times = pd.to_timedelta(df['Time taken'].astype(str), errors='coerce').dropna()
        if not times.empty:
            avg_time = times.mean().total_seconds()
            
    return {
        "total_requested": total,
        "success_count": success,
        "fail_count": fail,
        "success_rate": round(success_rate, 1),
        "avg_processing_time_sec": round(avg_time, 1)
    }

def get_error_distribution(df):
    if df.empty or 'Status' not in df.columns:
        return {}
    
    # Filter for Fail statuses and extract the error message from "Fail: <error>"
    fails = df[df['Status'].astype(str).str.startswith('Fail:', na=False)]['Status'].astype(str)
    
    errors = {}
    for status in fails:
        error_msg = status.replace('Fail:', '').strip()
        # Clean up common error messages
        if "not_all_materials_found" in error_msg:
            error_msg = "Material Not Found"
        elif "no_materials_matched" in error_msg:
            error_msg = "Material Lookup Failed"
        elif "Targetqty invalid" in error_msg:
            error_msg = "Invalid Quantity"
        elif not error_msg:
            error_msg = "Unknown Error"
            
        errors[error_msg] = errors.get(error_msg, 0) + 1
        
    return errors

def get_material_frequencies(df):
    if df.empty or 'Line Items' not in df.columns:
        return {}
    
    material_counts = {}
    for it in df['Line Items']:
        items = it if isinstance(it, list) else parse_json_column(it)
        for item in items:
            mat = item.get('material', 'Unknown')
            material_counts[mat] = material_counts.get(mat, 0) + 1
            
    # Sort and take top 10
    sorted_materials = dict(sorted(material_counts.items(), key=lambda item: item[1], reverse=True)[:10])
    return sorted_materials

def get_top_requesters(df):
    if df.empty or 'Email from' not in df.columns:
        return {}
    
    # Filter for non-empty/non-NA emails
    emails = df[df['Email from'] != '']['Email from'].value_counts().head(10).to_dict()
    return emails

def get_hourly_trends(df, time_col='Time Received'):
    if df.empty or time_col not in df.columns: return {}
    
    try:
        # Some are just time objects, some are strings
        times = pd.to_datetime(df[time_col].astype(str), errors='coerce')
        hourly = times.dt.hour.value_counts().sort_index().to_dict()
        return {str(int(k)).zfill(2) + ":00": int(v) for k, v in hourly.items()}
    except Exception:
        return {}

def get_daily_trends(df, date_col='Date Received'):
    if df.empty or date_col not in df.columns: return {}
    
    try:
        # Ensure date type
        dates = pd.to_datetime(df[date_col], errors='coerce').dt.date
        daily = dates.value_counts().sort_index().to_dict()
        # Convert date objects to strings for JSON
        return {str(k): int(v) for k, v in daily.items()}
    except Exception:
        return {}

def get_total_line_items_count(df):
    if df.empty or 'Line Items' not in df.columns:
        return 0
    
    total_items = 0
    for it in df['Line Items']:
        items = it if isinstance(it, list) else parse_json_column(it)
        total_items += len(items)
    return total_items

def get_material_match_failure_rate(df):
    if df.empty: return 0
    
    total = len(df)
    # Match failure tags: not_all_materials_found, no_materials_matched
    match_fails = len(df[df['Status'].astype(str).str.contains('not_all_materials_found|no_materials_matched', case=False, na=False)])
    
    return round((match_fails / total * 100), 1) if total > 0 else 0

def get_processing_heatmap(df):
    """
    Returns data for a heatmap: Day of Week (Y) vs Hour of Day (X) 
    with average processing time as the value.
    """
    if df.empty:
        return []
    
    temp_df = df.copy()
    
    # Ensure processing time is in seconds
    def to_seconds(val):
        if pd.isna(val) or val == "": return 0
        try:
            # Handle possible datetime.time objects or strings
            td = pd.to_timedelta(str(val), errors='coerce')
            return td.total_seconds() if not pd.isna(td) else 0
        except:
            return 0

    if 'Time taken' in temp_df.columns:
        temp_df['processing_seconds'] = temp_df['Time taken'].apply(to_seconds)
    else:
        return []

    # Get Hour and Day
    # Try using 'Date Received' first as it usually contains both if parsed correctly
    # Otherwise fallback to 'Time Received' for hour
    
    if 'Date Received' in temp_df.columns:
        # Ensure it's datetime
        temp_df['dt'] = pd.to_datetime(temp_df['Date Received'], errors='coerce')
        temp_df['Day'] = temp_df['dt'].dt.day_name()
        
        # Check if we have hour information in 'dt'. If all hours are 0, it's likely just a date.
        # Use 'Time Received' if available and 'dt' lacks hour info.
        has_time_in_dt = (temp_df['dt'].dt.hour != 0).any() or (temp_df['dt'].dt.minute != 0).any()
        
        if not has_time_in_dt and 'Time Received' in temp_df.columns:
            temp_df['Hour'] = pd.to_datetime(temp_df['Time Received'].astype(str), errors='coerce').dt.hour
        else:
            temp_df['Hour'] = temp_df['dt'].dt.hour
    else:
        return []

    # Drop invalid rows
    temp_df = temp_df.dropna(subset=['Day', 'Hour', 'processing_seconds'])
    
    if temp_df.empty:
        return []

    # Group and average
    grouped = temp_df.groupby(['Day', 'Hour'])['processing_seconds'].mean().reset_index()
    
    days_order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    hours = [f"{str(h).zfill(2)}:00" for h in range(24)]
    
    result = []
    for day in days_order:
        day_data = []
        for h in range(24):
            val = grouped[(grouped['Day'] == day) & (grouped['Hour'] == h)]['processing_seconds']
            day_data.append({
                "x": hours[h],
                "y": round(val.iloc[0], 2) if not val.empty else 0
            })
        result.append({
            "name": day,
            "data": day_data
        })
    
    return result

def get_sales_volume_trends(df):
    """
    Returns daily volume for Received vs Submitted status.
    """
    if df.empty:
        return {"dates": [], "received": [], "submitted": []}
    
    # We use 'Date Received' for Received count
    received_daily = pd.to_datetime(df['Date Received'], errors='coerce').dt.date.value_counts().sort_index()
    
    # We use 'Date Submitted' for Submitted count (only for those who have it)
    submitted_mask = df['Status'].astype(str).str.contains('Submitted', case=False, na=False)
    submitted_daily = pd.to_datetime(df.loc[submitted_mask, 'Date Submitted'], errors='coerce').dt.date.value_counts().sort_index()
    
    # Merge on dates
    all_dates = sorted(list(set(received_daily.index) | set(submitted_daily.index)))
    received_vals = [int(received_daily.get(d, 0)) for d in all_dates]
    submitted_vals = [int(submitted_daily.get(d, 0)) for d in all_dates]
    
    return {
        "dates": [str(d) for d in all_dates],
        "received": received_vals,
        "submitted": submitted_vals
    }
