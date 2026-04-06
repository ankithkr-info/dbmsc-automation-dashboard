import pandas as pd
import json
import datetime
import re

def map_status(val):
    """Map the raw status to the requested labels: PASS-PARTIAL-FAIL"""
    s = str(val).strip()
    if not s: return 'PARTIAL'
    if s.lower() == 'received': return 'PARTIAL'
    if s.lower().startswith('submitted') or s.lower() == 'pass':
        return s.replace('Submitted', 'PASS').replace('submitted', 'PASS') if ':' in s else 'PASS'
    if s.lower().startswith('fail'):
        return s.replace('Fail', 'FAIL').replace('fail', 'FAIL') if ':' in s else 'FAIL'
    return s

def combine_date_time(df, date_col, time_col):
    """Combine date and time columns into a single datetime series."""
    if date_col not in df.columns:
        return pd.Series([pd.NaT] * len(df))
    
    # Ensure they are datetime/timedelta or strings that can be converted
    dates = pd.to_datetime(df[date_col], errors='coerce')
    
    if time_col in df.columns:
        def format_time_str(x):
            if pd.isna(x) or str(x).strip() in ('nan', 'NaT', ''): return '00:00:00'
            s = str(x).strip()
            # Handle excel time objects
            if hasattr(x, 'strftime') and not isinstance(x, str):
                return x.strftime('%H:%M:%S')
            # Handle strings "HH:MM" or "HH:MM:SS"
            if ':' in s:
                if s.count(':') == 1: return s + ':00'
                return s
            return s + ':00:00'
            
        times = pd.to_timedelta(df[time_col].apply(format_time_str), errors='coerce')
        return dates + times.fillna(pd.Timedelta(seconds=0))
    
    return dates

def parse_time_taken(val):
    """Parse a Time taken value into seconds. Returns None if unparseable."""
    if pd.isna(val) or str(val).strip() in ('', 'NaT', 'nan', 'None'):
        return None
    # Excel sometimes reads time durations as Timestamps anchored at 1899-12-30
    if isinstance(val, (pd.Timestamp, datetime.datetime)):
        # Only trust the time portion if the date is the Excel epoch anchor
        dt = val if isinstance(val, datetime.datetime) else val.to_pydatetime()
        if dt.year == 1899 and dt.month == 12 and dt.day in (29, 30, 31):
            # This is an Excel time duration - extract time portion
            t = dt.time()
            total = t.hour * 3600 + t.minute * 60 + t.second + t.microsecond / 1e6
            return total if total > 0 else None
        # For actual datetimes it's not a duration
        return None
    # Timedelta objects
    if isinstance(val, (pd.Timedelta, datetime.timedelta)):
        return val.total_seconds()
    tt = str(val).strip()
    if not tt:
        return None
    try:
        if ':' in tt:
            # Try parsing "HH:MM:SS" or "HH:MM:SS.ffffff"
            parts = tt.split(':')
            if len(parts) == 3:
                sec_part = float(parts[2])
                return int(parts[0]) * 3600 + int(parts[1]) * 60 + sec_part
            elif len(parts) == 2:
                return int(parts[0]) * 60 + float(parts[1])
        return float(tt)
    except:
        return None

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
    
    # Map status strings to new dashboard standard: PASS-PARTIAL-FAIL
    if 'Status' in temp_df.columns:
        temp_df['Status'] = temp_df['Status'].apply(map_status)
    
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
            "avg_processing_time": 0
        }
    
    total = len(df)
    # Match both old and new status labels for robustness
    is_success = df['Status'].astype(str).str.contains('Submitted|PASS', case=False, na=False)
    success = len(df[is_success])
    partial_match = df['Status'].astype(str).str.contains('Material lookup incomplete', case=False, na=False)
    partial = len(df[partial_match])
    fail = len(df[df['Status'].astype(str).str.contains('Fail|FAIL', case=False, na=False)])
    unique_users = df['Email from'].nunique() if 'Email from' in df.columns else 0
    
    # Recalculate Success Rate as (Total - Fail) / Total per user request
    # This means all transactions that haven't failed are counted as success/passed
    success_rate = ((total - fail) / total * 100) if total > 0 else 0
    
    # Calculate average time taken ONLY for successful transactions
    avg_time_mins = 0
    success_df = df[is_success]
    
    if not success_df.empty:
        # Check for required columns
        d_rec, t_rec = 'Date Received', 'Time Received'
        d_sub, t_sub = 'Date Submitted', 'Time Submitted'
        
        if d_rec in success_df.columns and d_sub in success_df.columns:
            start_ts = combine_date_time(success_df, d_rec, t_rec)
            end_ts = combine_date_time(success_df, d_sub, t_sub)
            
            # Calculate difference
            diffs = (end_ts - start_ts).dt.total_seconds().dropna()
            # Only count positive durations (submitted after received)
            valid_diffs = diffs[diffs > 0]
            
            if not valid_diffs.empty:
                avg_time_mins = (valid_diffs.mean() / 60)
            
    return {
        "total_requested": total,
        "success_count": total - fail,
        "fail_count": fail - partial, # Show only hard failures
        "partial_count": partial,     # Show partial match issues separately
        "unique_users": unique_users,
        "success_rate": round(success_rate, 1),
        "avg_processing_time": round(avg_time_mins, 1)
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

def get_timeframe_trends(df, timeframe='daily', date_col='Date Received', time_col='Time Received'):
    if df.empty or date_col not in df.columns: return {}
    
    try:
        base_dates = pd.to_datetime(df[date_col], errors='coerce')
        if time_col in df.columns:
            def format_time(x):
                if pd.isna(x) or str(x) in ('nan', 'NaT', ''): return '00:00:00'
                s = str(x).strip()
                return s if s.count(':') >= 2 else (s + ':00' if s.count(':') == 1 else s + ':00:00')
            times = pd.to_timedelta(df[time_col].apply(format_time), errors='coerce')
            combined = base_dates + times.fillna(pd.Timedelta(seconds=0))
        else:
            combined = base_dates

        valid_dates = combined.dropna()
        if valid_dates.empty: return {}

        if timeframe == 'hourly':
            series = valid_dates.dt.floor('H')
        elif timeframe == 'weekly':
            # Start of the week (Monday)
            series = valid_dates - pd.to_timedelta(valid_dates.dt.dayofweek, unit='D')
            series = series.dt.floor('D')
        elif timeframe == 'monthly':
            # Start of the month
            series = valid_dates + pd.offsets.MonthBegin(-1)
            series = series.dt.floor('D')
        else: # daily
            series = valid_dates.dt.floor('D')
            
        trend = series.value_counts().sort_index().to_dict()
        return {str(k): int(v) for k, v in trend.items()}
    except Exception as e:
        print("Error grouping trends:", e)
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
    
    # Update to FAIL mapping if status was already changed
    if match_fails == 0:
         match_fails = len(df[df['Status'].astype(str).str.contains('FAIL: material_match_failed', case=False, na=False)])
         
    return round((match_fails / total * 100), 1) if total > 0 else 0

def get_processing_heatmap(df):
    """
    Returns data for a heatmap: Day of Week (Y) vs Hour of Day (X) 
    with average processing time as the value.
    """
    if df.empty:
        return []
    
    # Filter for success only as requested for processing calculations
    success_mask = df['Status'].astype(str).str.contains('Submitted|PASS', case=False, na=False)
    temp_df = df[success_mask].copy()
    
    if temp_df.empty:
        return []

    # Calculate difference using combined timestamps
    d_rec, t_rec = 'Date Received', 'Time Received'
    d_sub, t_sub = 'Date Submitted', 'Time Submitted'
    
    if d_rec in temp_df.columns and d_sub in temp_df.columns:
        start_ts = combine_date_time(temp_df, d_rec, t_rec)
        end_ts = combine_date_time(temp_df, d_sub, t_sub)
        
        # Result in minutes
        temp_df['processing_mins'] = (end_ts - start_ts).dt.total_seconds() / 60
        # Filter out invalid or zero times
        temp_df = temp_df[temp_df['processing_mins'] > 0]
    else:
        return []

    # Get Hour and Day
    temp_df['Day'] = start_ts.dt.day_name()
    temp_df['Hour'] = start_ts.dt.hour

    # Drop invalid rows
    temp_df = temp_df.dropna(subset=['Day', 'Hour', 'processing_mins'])
    
    if temp_df.empty:
        return []

    # Group and average
    grouped = temp_df.groupby(['Day', 'Hour'])['processing_mins'].mean().reset_index()
    
    days_order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    hours_labels = [f"{str(h).zfill(2)}:00" for h in range(24)]
    
    result = []
    for day in days_order:
        day_data = []
        for h in range(24):
            # Check if this hour has data for this day
            val_df = grouped[(grouped['Day'] == day) & (grouped['Hour'] == h)]
            day_data.append({
                "x": hours_labels[h],
                "y": round(val_df['processing_mins'].iloc[0], 2) if not val_df.empty else 0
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
    
    # We use 'Date Received' for total Received count
    received_daily = pd.to_datetime(df['Date Received'], errors='coerce').dt.date.value_counts().sort_index()
    
    # We use 'Date Submitted' for Submitted/PASS count
    sub_mask = df['Status'].astype(str).str.contains('Submitted|PASS', case=False, na=False)
    submitted_daily = pd.to_datetime(df.loc[sub_mask, 'Date Submitted'], errors='coerce').dt.date.value_counts().sort_index()

    # Filter for Failed statuses
    fail_mask = df['Status'].astype(str).str.contains('Fail|FAIL', case=False, na=False)
    fail_daily = pd.to_datetime(df.loc[fail_mask, 'Date Received'], errors='coerce').dt.date.value_counts().sort_index()
    
    # Merge on dates
    all_dates = sorted(list(set(received_daily.index) | set(submitted_daily.index) | set(fail_daily.index)))
    received_vals = [int(received_daily.get(d, 0)) for d in all_dates]
    submitted_vals = [int(submitted_daily.get(d, 0)) for d in all_dates]
    failed_vals = [int(fail_daily.get(d, 0)) for d in all_dates]
    
    return {
        "dates": [str(d) for d in all_dates],
        "received": received_vals,
        "submitted": submitted_vals,
        "failed": failed_vals
    }
