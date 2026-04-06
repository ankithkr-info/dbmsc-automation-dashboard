/**
 * DBMSC Automation Logs Dashboard - Core Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Elements selection
    const appContainer = document.getElementById('app');
    const openFiltersBtn = document.getElementById('open-filters');
    const closeFiltersBtn = document.getElementById('close-filters');
    const filterPanel = document.getElementById('filter-panel');
    const overlay = document.getElementById('overlay');
    const navItems = document.querySelectorAll('.nav-item[data-page]');
    const pageTitle = document.getElementById('page-title');
    const contentArea = document.getElementById('content-area');
    const refreshBtn = document.getElementById('refresh-data');
    const dynamicFiltersContainer = document.getElementById('dynamic-filters');
    const dateRangeSelect = document.getElementById('f-date-range');
    const customDateFields = document.getElementById('custom-date-fields');
    const applyFiltersBtn = document.getElementById('apply-filters');
    const resetFiltersBtn = document.getElementById('reset-filters');

    // State
    let currentPage = 'overview';
    let filters = {};

    // 1.5 Refresh Logic
    if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
            const icon = refreshBtn.querySelector('i');
            if (icon) icon.classList.add('spinning');
            try {
                await fetch('/api/clear-cache', { method: 'POST' });
            } catch(e) { console.error('Cache clear failed', e); }
            renderPage(currentPage).finally(() => {
                setTimeout(() => {
                    if (icon) icon.classList.remove('spinning');
                }, 500);
            });
        });
    }
    
    // Global Store for filter options
    let filterOptions = {
        transaction_types: [],
        statuses: [],
        senders: [],
        bid_sale_options: []
    };

    // 3. Filter Panel & Controls
    const toggleFilters = (open) => {
        if (open) {
            filterPanel.classList.remove('closed');
            overlay.classList.remove('hidden');
        } else {
            filterPanel.classList.add('closed');
            overlay.classList.add('hidden');
        }
    };

    openFiltersBtn.addEventListener('click', () => toggleFilters(true));
    closeFiltersBtn.addEventListener('click', () => toggleFilters(false));
    overlay.addEventListener('click', () => toggleFilters(false));

    // Toggle Date Range Visibility
    dateRangeSelect.addEventListener('change', (e) => {
        if (e.target.value === 'custom') {
            customDateFields.classList.remove('hidden');
        } else {
            customDateFields.classList.add('hidden');
        }
    });

    // Toggle Group Logic
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('toggle-btn') && e.target.closest('.toggle-group')) {
            const group = e.target.closest('.toggle-group');
            group.querySelectorAll('.toggle-btn').forEach(btn => btn.classList.remove('active'));
            e.target.classList.add('active');
        }
    });

    // Update Filter UI based on Page
    function updateFilterUI(page) {
        dynamicFiltersContainer.innerHTML = ''; // Clear previous

        if (page === 'overview') {
            // Transaction Type filter for Overview
            const section = document.createElement('div');
            section.className = 'filter-section';
            section.innerHTML = `
                <label>Transaction Type</label>
                <div class="toggle-group" id="f-transaction-type">
                    <button class="toggle-btn active" data-val="">All</button>
                    ${filterOptions.transaction_types.map(t => `<button class="toggle-btn" data-val="${t}">${t}</button>`).join('')}
                </div>
            `;
            dynamicFiltersContainer.appendChild(section);
        } else if (page === 'quotations' || page === 'sales') {
            // Bid vs Sale and Material Search for Deep Dives
            const bidSection = document.createElement('div');
            bidSection.className = 'filter-section';
            bidSection.innerHTML = `
                <label>Bid vs. Sale</label>
                <div class="toggle-group" id="f-bid-sale">
                    <button class="toggle-btn active" data-val="">All</button>
                    ${filterOptions.bid_sale_options.map(o => `<button class="toggle-btn" data-val="${o}">${o}</button>`).join('')}
                </div>
            `;
            dynamicFiltersContainer.appendChild(bidSection);

            const materialSection = document.createElement('div');
            materialSection.className = 'filter-section';
            materialSection.innerHTML = `
                <label>Material Search (JSON Filter)</label>
                <input type="text" id="f-material-code" placeholder="e.g. MAT-123">
            `;
            dynamicFiltersContainer.appendChild(materialSection);
        }
    }

    // 4. Navigation Handler
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const page = item.getAttribute('data-page');
            if (page === currentPage) return;

            navItems.forEach(ni => ni.classList.remove('active'));
            item.classList.add('active');

            const labels = {
                'overview': 'Overview & Performance',
                'quotations': 'Quotations Deep Dive',
                'sales': 'Sales Orders Deep Dive'
            };
            pageTitle.textContent = labels[page];
            
            currentPage = page;
            updateFilterUI(page);
            renderPage(page);
        });
    });

    // 5. Filter Application Logic
    function getFilters() {
        const dateRange = dateRangeSelect.value;
        const sender = document.getElementById('f-sender').value;
        const status = document.getElementById('f-status').querySelector('.active').getAttribute('data-val');
        const docNumber = document.getElementById('f-doc-number').value;
        
        const params = new URLSearchParams({
            date_range: dateRange !== 'all' ? dateRange : '',
            sender,
            status,
            doc_number: docNumber
        });

        if (dateRange === 'custom') {
            params.append('start_date', document.getElementById('f-start-date').value);
            params.append('end_date', document.getElementById('f-end-date').value);
        }

        // Dynamic extra filters
        const transTypeBtn = document.getElementById('f-transaction-type')?.querySelector('.active');
        if (transTypeBtn) params.append('transaction_type', transTypeBtn.getAttribute('data-val'));

        const bidSaleBtn = document.getElementById('f-bid-sale')?.querySelector('.active');
        if (bidSaleBtn) params.append('bid_sale', bidSaleBtn.getAttribute('data-val'));

        const materialCode = document.getElementById('f-material-code')?.value;
        if (materialCode) params.append('material_code', materialCode);

        return params.toString();
    }

    applyFiltersBtn.addEventListener('click', () => {
        toggleFilters(false);
        renderPage(currentPage);
    });

    resetFiltersBtn.addEventListener('click', () => {
        dateRangeSelect.value = 'all';
        customDateFields.classList.add('hidden');
        document.getElementById('f-sender').value = '';
        document.getElementById('f-status').querySelector('[data-val=""]').click();
        document.getElementById('f-doc-number').value = '';
        
        // Re-run for dynamic
        updateFilterUI(currentPage);
        
        applyFiltersBtn.click();
    });

    // 7. Data Fetching & Rendering
    async function renderPage(page) {

        contentArea.innerHTML = `
            <div class="welcome-card">
                <h2 style="margin-bottom: 20px;">Fetching ${page.charAt(0).toUpperCase() + page.slice(1)} Dashboard...</h2>
                <div class="skeleton-glow"></div>
            </div>
        `;

        const queryStr = getFilters();

        try {
            // Fetch KPIs first
            const kpiUrl = page === 'overview' ? '/api/overview/kpis' : (page === 'quotations' ? '/api/Quotation/kpis' : '/api/Sales order/kpis');
            const kpiRes = await fetch(`${kpiUrl}?${queryStr}`);
            const kpiData = await kpiRes.json();
            
            contentArea.innerHTML = `
                <div class="kpi-grid" id="kpi-row"></div>
                <div class="chart-grid" id="chart-container"></div>
                <div id="table-container-area"></div>
            `;
            
            renderKPIs(page, kpiData);

            // Fetch and render visuals & tables
            if (page === 'overview') {
                await renderOverviewVisuals(queryStr, kpiData);
                await renderOverviewTables(queryStr);
            } else if (page === 'quotations') {
                await renderQuotationVisuals(queryStr);
                await renderQuotationTables(queryStr);
            } else if (page === 'sales') {
                await renderSalesVisuals(queryStr);
                await renderSalesTables(queryStr);
            }

        } catch (err) {
            console.error('Fetch error:', err);
            contentArea.innerHTML = `<div class="welcome-card error-text"><h3>Error loading dashboard</h3><p>${err.message}</p></div>`;
        }
    }    function formatDisplayDate(dateStr) {
        if (!dateStr || dateStr === '-' || dateStr === 'NaT') return '-';
        
        let date;
        // Check for DD/MM/YYYY format
        const ddMmYyyy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/;
        const match = String(dateStr).match(ddMmYyyy);
        
        if (match) {
            const day = parseInt(match[1]);
            const month = parseInt(match[2]) - 1;
            const year = parseInt(match[3]);
            date = new Date(year, month, day);
        } else {
            date = new Date(dateStr);
        }

        if (isNaN(date.getTime())) return dateStr;

        const day = date.getDate();
        const monthNames = ["January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"];
        const month = monthNames[date.getMonth()];
        const year = date.getFullYear();

        const getSuffix = (n) => {
            if (n > 3 && n < 21) return 'th';
            switch (n % 10) {
                case 1:  return "st";
                case 2:  return "nd";
                case 3:  return "rd";
                default: return "th";
            }
        };

        return `${day}${getSuffix(day)} ${month} ${year}`;
    }

    async function renderOverviewTables(queryStr) {

        const area = document.getElementById('table-container-area');
        try {
            const res = await fetch(`/api/overview/recent-executions?${queryStr}`);
            const data = await res.json();
            
            window.recentExecutionsData = data;
            area.innerHTML = renderTable('Recent Bot Executions', [
                'Document #', 'Type', 'Date Received', 'Sender', 'Status', 'Action'
            ], data.map(r => [
                r['Document number'] || r['Sales Order No.'] || '-',
                r['Type'],
                formatDisplayDate(r['Date Received']),
                r['Email from'],
                `<span class="badge ${r['Status']?.startsWith('PASS') ? 'badge-success' : (r['Status']?.startsWith('FAIL') ? 'badge-fail' : 'badge-warning')} status-truncated" onclick="this.classList.toggle('expanded')" title="Click to expand/collapse">${r['Status'] || 'Unknown'}</span>`,
                `<button class="action-btn" onclick="window.viewAction('${r['Execution id']}')">View</button>`
            ]));
        } catch(e) { console.error('Overview table error:', e); }
    }

    async function renderQuotationTables(queryStr) {

        const area = document.getElementById('table-container-area');
        try {
            const res = await fetch(`/api/Quotation/detailed-logs?${queryStr}`);
            const data = await res.json();
            
            // Ensure data has Type to work with viewAction
            data.forEach(r => { if(!r['Type']) r['Type'] = 'Quotation'; });
            window.recentExecutionsData = data;
            
            const mainTable = renderTable('Detailed Quotations Log', [
                'Execution ID', 'Date', 'Sender', 'Doc #', 'Bid/Sale', 'Items', 'Status', 'Action'
            ], data.map(r => {
                let numItems = 0;
                if (r['Line Items']) {
                    try {
                        const items = typeof r['Line Items'] === 'string' ? JSON.parse(r['Line Items'].replace(/: NaN/g, ': null').replace(/: nan/g, ': null')) : r['Line Items'];
                        numItems = Array.isArray(items) ? items.length : 0;
                    } catch(e) {}
                }
                return [
                    r['Execution id'],
                    formatDisplayDate(r['Date Received']),
                    r['Email from'],
                    r['Document number'] || '-',
                    r['Bid/Sale'],
                    numItems,
                    `<span class="badge ${r['Status']?.startsWith('PASS') ? 'badge-success' : (r['Status']?.startsWith('FAIL') ? 'badge-fail' : 'badge-warning')} status-truncated" onclick="this.classList.toggle('expanded')" title="Click to expand/collapse">${r['Status']}</span>`,
                    `<button class="action-btn" onclick="window.viewAction('${r['Execution id']}')">View</button>`
                ];
            }));

            area.innerHTML = mainTable;
        } catch(e) { console.error('Quotation table error:', e); }
    }

    async function renderSalesTables(queryStr) {

        const area = document.getElementById('table-container-area');
        try {
            const res = await fetch(`/api/Sales order/detailed-logs?${queryStr}`);
            const data = await res.json();
            
            data.forEach(r => { if(!r['Type']) r['Type'] = 'Sales'; });
            window.recentExecutionsData = data;
            
            const mainTable = renderTable('Detailed Sales Order Log', [
                'Execution ID', 'Date Submitted', 'Sender', 'Doc #', 'Status', 'Action'
            ], data.map(r => [
                r['Execution id'],
                formatDisplayDate(r['Date Submitted']),
                r['Email from'],
                r['Sales Order No.'] || r['Document number'] || '-',
                `<span class="badge ${r['Status']?.startsWith('PASS') ? 'badge-success' : (r['Status']?.startsWith('FAIL') ? 'badge-fail' : 'badge-warning')} status-truncated" onclick="this.classList.toggle('expanded')" title="Click to expand/collapse">${r['Status']}</span>`,
                `<button class="action-btn" onclick="window.viewAction('${r['Execution id']}')">View</button>`
            ]));

            area.innerHTML = mainTable;
        } catch(e) { console.error('Sales table error:', e); }
    }

    function renderTable(title, headers, rows) {
        return `
            <div class="table-container">
                <div class="table-header"><h3>${title}</h3></div>
                <div class="data-table-wrapper">
                    <table>
                        <thead>
                            <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
                        </thead>
                        <tbody>
                            ${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}
                            ${rows.length === 0 ? '<tr><td colspan="100%" style="text-align:center; padding: 40px;">No data available for current filters</td></tr>' : ''}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    async function renderSalesVisuals(queryStr) {
        window.salesRenderId = (window.salesRenderId || 0) + 1;
        const myRenderId = window.salesRenderId;

        const container = document.getElementById('chart-container');
        container.innerHTML = `
            <div class="chart-card column-span-2" id="chart-sales-volume"><h3>Sales Order Processing Volume (Received vs Submitted)</h3></div>
            <div class="chart-card column-span-2" id="chart-scatter"><h3>Time taken vs. Success/Failure</h3></div>
        `;

        try {
            const [trendRes, errorRes, scatterRes] = await Promise.all([
                fetch(`/api/Sales order/trends?${queryStr}`),
                fetch(`/api/Sales order/failure-root-causes?${queryStr}`),
                fetch(`/api/Sales order/scatter-data?${queryStr}`)
            ]);

            if (myRenderId !== window.salesRenderId) return;

            const trends = await trendRes.json();
            const errors = await errorRes.json();
            const scatter = await scatterRes.json();

            document.getElementById('chart-sales-volume').innerHTML = '<h3>Sales Order Processing Volume (Received vs Submitted)</h3>';
            
            new ApexCharts(document.getElementById('chart-sales-volume'), {
                chart: { type: 'area', height: 350, toolbar: { show: false } },
                series: [
                    { name: 'PARTIAL (Received)', data: trends.received },
                    { name: 'PASS (SAP)', data: trends.submitted },
                    { name: 'FAIL (Errors)', data: trends.failed }
                ],
                xaxis: { categories: trends.dates, type: 'datetime' },
                colors: ['#F59E0B', '#10B981', '#EF4444'],
                stroke: { curve: 'monotoneCubic', width: 2 },
                fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.1 } },
                dataLabels: { enabled: false }
            }).render();

            // Render scatter chart based on mode
            const isTimeline = scatter.chart_mode === 'timeline' || (scatter.success && scatter.success.length > 0 && typeof scatter.success[0].x === 'string' && scatter.success[0].x.includes('-'));
            const scatterTitle = isTimeline 
                ? 'Order Outcomes Timeline' 
                : `Time taken vs. Success/Failure (${scatter.unit_label || 'Seconds'})`;
            document.getElementById('chart-scatter').innerHTML = `<h3>${scatterTitle}</h3>`;

            const scatterOpts = {
                chart: { type: 'scatter', height: 350, zoom: { enabled: true, type: 'xy' } },
                series: [
                    { name: 'PASS', data: scatter.success },
                    { name: 'FAIL', data: scatter.failure }
                ],
                colors: ['#10B981', '#EF4444'],
                markers: { size: 6, opacity: 0.7, strokeWidth: 2 },
                yaxis: { 
                    title: { text: isTimeline ? '' : 'Execution Spread' }, 
                    labels: { show: false } 
                }
            };

            if (isTimeline) {
                scatterOpts.xaxis = {
                    type: 'datetime',
                    title: { text: 'Date Received' },
                    labels: { 
                        datetimeUTC: false,
                        format: 'dd MMM yyyy'
                    }
                };
            } else {
                const unitSuffix = scatter.unit === 'ms' ? 'ms' : (scatter.unit === 'min' ? 'min' : 's');
                scatterOpts.xaxis = {
                    title: { text: `Processing Time (${scatter.unit_label || 'Seconds'})` },
                    type: 'numeric',
                    tickAmount: 10,
                    labels: { formatter: (val) => parseFloat(val).toFixed(scatter.unit === 'ms' ? 0 : 1) + unitSuffix }
                };
            }

            scatterOpts.tooltip = {
                custom: function({series, seriesIndex, dataPointIndex, w}) {
                    const point = w.config.series[seriesIndex].data[dataPointIndex];
                    const docNum = point.doc_num || '-';
                    const execId = point.exec_id || '-';
                    const xLabel = isTimeline ? 'Date' : 'Time';
                    const xVal = isTimeline ? point.x : `${point.x} ${scatter.unit}`;
                    return `
                        <div style="padding: 10px; background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); font-size: 12px; line-height: 1.5;">
                            <div style="margin-bottom: 4px; font-weight: 600; color: ${w.config.colors[seriesIndex]}">${w.config.series[seriesIndex].name}</div>
                            <div><b>Doc #:</b> ${docNum}</div>
                            <div><b>Exec ID:</b> ${execId}</div>
                            <div><b>${xLabel}:</b> ${xVal}</div>
                        </div>
                    `;
                }
            };


            new ApexCharts(document.getElementById('chart-scatter'), scatterOpts).render();

        } catch (err) { console.error('Sales visuals error:', err); }
    }

    async function renderQuotationVisuals(queryStr) {
        window.quotationRenderId = (window.quotationRenderId || 0) + 1;
        const myRenderId = window.quotationRenderId;

        const container = document.getElementById('chart-container');
        container.innerHTML = `
            <div class="chart-card" id="chart-bid-sale"><h3>Bid vs. Sale Distribution</h3></div>
            <div class="chart-card" id="chart-materials"><h3>Top Quoted Materials (Line Items)</h3></div>
            <div class="chart-card column-span-2" id="chart-heatmap"><h3>Processing Efficiency (Internal Heatmap)</h3></div>
        `;

        try {
            const [bidRes, matRes, heatRes] = await Promise.all([
                fetch(`/api/Quotation/bid-sale-distribution?${queryStr}`),
                fetch(`/api/Quotation/top-materials?${queryStr}`),
                fetch(`/api/overview/heatmap-data?${queryStr}`)
            ]);

            if (myRenderId !== window.quotationRenderId) return;

            const bidData = await bidRes.json();
            const matData = await matRes.json();
            const heatData = await heatRes.json();

            document.getElementById('chart-bid-sale').innerHTML = '<h3>Bid vs. Sale Distribution</h3>';
            document.getElementById('chart-materials').innerHTML = '<h3>Top Quoted Materials (Line Items)</h3>';
            document.getElementById('chart-heatmap').innerHTML = '<h3>Processing Efficiency (Internal Heatmap)</h3>';

            new ApexCharts(document.getElementById('chart-bid-sale'), {
                chart: { type: 'pie', height: 350 },
                series: Object.values(bidData),
                labels: Object.keys(bidData),
                colors: ['#4F46E5', '#9333EA', '#10B981'],
                legend: { position: 'bottom' }
            }).render();

            new ApexCharts(document.getElementById('chart-materials'), {
                chart: { type: 'bar', height: 350, toolbar: { show: false } },
                series: [{ name: 'Requests', data: Object.values(matData) }],
                xaxis: { categories: Object.keys(matData) },
                colors: ['#10B981'],
                dataLabels: {
                    enabled: true,
                    offsetX: 25,
                    style: { fontSize: '12px', colors: ['#334155'] }
                },
                plotOptions: { 
                    bar: { 
                        horizontal: true, 
                        borderRadius: 4,
                        dataLabels: { position: 'top' } 
                    } 
                }
            }).render();

            new ApexCharts(document.getElementById('chart-heatmap'), {
                chart: { type: 'heatmap', height: 400, toolbar: { show: false } },
                series: heatData,
                dataLabels: { enabled: false },
                colors: ["#6366F1"],
                title: { text: 'Avg. Minutes by Hour', align: 'center', style: { color: '#64748B' } },
                plotOptions: {
                    heatmap: {
                        shadeIntensity: 0.5,
                        radius: 0,
                        useFillColorAsStroke: true,
                        colorScale: {
                            ranges: [
                                { from: 0, to: 3, name: 'Normal (0-3m)', color: '#10B981' },
                                { from: 3.01, to: 7, name: 'Warning (3-7m)', color: '#F59E0B' },
                                { from: 7.01, to: 100000, name: 'Critical (>7min)', color: '#EF4444' }
                            ]
                        }
                    }
                }
            }).render();

        } catch (err) { console.error('Quotation visuals error:', err); }
    }

    async function renderOverviewVisuals(queryStr, kpiData) {
        window.overviewRenderId = (window.overviewRenderId || 0) + 1;
        const myRenderId = window.overviewRenderId;

        const container = document.getElementById('chart-container');
        container.innerHTML = `
            <div class="chart-card column-span-2"><div class="skeleton-glow"></div></div>
            <div class="chart-card"><div class="skeleton-glow"></div></div>
            <div class="chart-card"><div class="skeleton-glow"></div></div>
            <div class="chart-card column-span-2"><div class="skeleton-glow"></div></div>
        `;

        try {
            const [trendRes, errorRes, requestersRes] = await Promise.all([
                fetch(`/api/overview/trends?${queryStr}`),
                fetch(`/api/overview/errors?${queryStr}`),
                fetch(`/api/overview/top-requesters?${queryStr}`)
            ]);

            if (myRenderId !== window.overviewRenderId) return;

            const trends = await trendRes.json();
            const errors = await errorRes.json();
            const requesters = await requestersRes.json();

            container.innerHTML = `
                <div class="chart-card column-span-2">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px;">
                        <h3 style="margin-bottom:0;">Volume Trends (Quotations vs Sales)</h3>
                        <div class="toggle-group" id="trend-timeframe-toggle">
                            <button class="toggle-btn" data-val="hourly" onclick="window.updateTrends('hourly')">Hourly</button>
                            <button class="toggle-btn active" data-val="daily" onclick="window.updateTrends('daily')">Daily</button>
                            <button class="toggle-btn" data-val="weekly" onclick="window.updateTrends('weekly')">Weekly</button>
                            <button class="toggle-btn" data-val="monthly" onclick="window.updateTrends('monthly')">Monthly</button>
                        </div>
                    </div>
                    <div id="chart-trends"></div>
                </div>
                <div class="chart-card" id="chart-status"><h3>Overall Status Distribution</h3></div>
                <div class="chart-card" id="chart-requesters"><h3>Top Users (Global)</h3></div>
            `;

            if (window.trendsChart) { window.trendsChart.destroy(); }
            window.trendsChart = new ApexCharts(document.getElementById('chart-trends'), {
                chart: { type: 'area', height: 350, toolbar: { show: false }, zoom: { enabled: false } },
                series: [
                    { name: 'Total Transactions', data: trends.total },
                    { name: 'Quotations', data: trends.quotes },
                    { name: 'Sales Orders', data: trends.sales }
                ],
                xaxis: { 
                    categories: trends.dates, 
                    type: 'datetime',
                    labels: { datetimeUTC: false, format: 'dd MMM yyyy' }
                },
                colors: ['#94A3B8', '#4F46E5', '#10B981'],
                stroke: { curve: 'smooth', width: [4, 2, 2] },
                fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: [0.1, 0.4, 0.4], opacityTo: 0.1 } },
                dataLabels: { enabled: false },
                legend: { position: 'top', horizontalAlign: 'right' },
                tooltip: { x: { format: 'dd MMM yyyy' } }
            });
            window.trendsChart.render();

            const remaining = Math.max(0, kpiData.total_requested - kpiData.success_count - kpiData.fail_count);
            new ApexCharts(document.getElementById('chart-status'), {
                chart: { type: 'donut', height: 350 },
                series: [kpiData.success_count, kpiData.fail_count, remaining],
                labels: ['PASS', 'FAIL', 'PARTIAL'],
                colors: ['#10B981', '#EF4444', '#F59E0B'],
                plotOptions: { pie: { donut: { size: '70%', labels: { show: true, total: { show: true, label: 'TOTAL' } } } } },
                legend: { position: 'bottom' }
            }).render();

            new ApexCharts(document.getElementById('chart-requesters'), {
                chart: { type: 'bar', height: 350, toolbar: { show: false } },
                series: [{ name: 'Requests', data: Object.values(requesters) }],
                xaxis: { categories: Object.keys(requesters) },
                colors: ['#4F46E5'],
                dataLabels: {
                    enabled: true,
                    offsetX: 25,
                    style: { fontSize: '12px', colors: ['#334155'] }
                },
                plotOptions: { 
                    bar: { 
                        horizontal: true, 
                        borderRadius: 4,
                        dataLabels: { position: 'top' } 
                    } 
                }
            }).render();


        } catch (err) { console.error('Overview visuals error:', err); }
    }

    function renderKPIs(page, data) {
        const kpiRow = document.getElementById('kpi-row');
        let cards = [];

        if (page === 'overview') {
            cards = [
                { title: 'Total Transactions', value: data.total_requested, icon: 'mail' },
                { title: 'PASS Transactions', value: data.success_count, icon: 'check-circle', color: 'success-text' },
                { title: 'PARTIAL Transactions', value: data.partial_count, icon: 'alert-circle', color: 'warning-text' },
                { title: 'FAIL Transactions', value: data.fail_count, icon: 'alert-triangle', color: 'error-text' },
                { title: 'Total Users', value: data.unique_users, icon: 'users' },
                { title: 'Overall Success-rate', value: `${data.success_rate}%`, icon: 'trending-up', color: (data.success_rate > 90 ? 'success-text' : '') },
                { title: 'Avg. Processing Time', value: `${data.avg_processing_time}min`, icon: 'clock' },
                { title: 'Processed (Q / S)', value: `${data.quote_count} / ${data.sales_count}`, icon: 'git-branch' }
            ];
        } else if (page === 'quotations') {
            cards = [
                { title: 'Total Requested', value: data.total_requested, icon: 'file-text' },
                { title: 'PASS in SAP', value: data.success_count, icon: 'check-circle', color: 'success-text' },
                { title: 'PARTIAL Match', value: data.partial_count, icon: 'alert-circle', color: 'warning-text' },
                { title: 'FAIL Transactions', value: data.fail_count, icon: 'alert-triangle', color: 'error-text' },
                { title: 'Total Users', value: data.unique_users, icon: 'users' },
                { title: 'Success-rate', value: `${data.success_rate}%`, icon: 'pie-chart' },
                { title: 'Avg. Time', value: `${data.avg_processing_time}min`, icon: 'timer' }
            ];
        } else if (page === 'sales') {
            cards = [
                { title: 'Total Requested', value: data.total_requested, icon: 'shopping-cart' },
                { title: 'PASS in SAP', value: data.success_count, icon: 'clipboard-check', color: 'success-text' },
                { title: 'PARTIAL Match', value: data.partial_count, icon: 'alert-circle', color: 'warning-text' },
                { title: 'FAIL Transactions', value: data.fail_count, icon: 'alert-triangle', color: 'error-text' },
                { title: 'Total Users', value: data.unique_users, icon: 'users' },
                { title: 'Success-rate', value: `${data.success_rate}%`, icon: 'activity' },
                { title: 'Avg. Time', value: `${data.avg_processing_time}min`, icon: 'timer' }
            ];
        }

        kpiRow.innerHTML = cards.map(c => `
            <div class="kpi-card">
                <div class="kpi-icon"><i data-lucide="${c.icon}"></i></div>
                <div class="kpi-title">${c.title}</div>
                <div class="kpi-value ${c.color || ''}">${c.value}</div>
            </div>
        `).join('');

        lucide.createIcons();
    }

    // 6. Fetch Global Filter Options
    async function initFilterOptions() {
        try {
            await fetch('/api/clear-cache', { method: 'POST' }).catch(e => console.error('Cache clear failed', e));
            const response = await fetch('/api/filters/options');
            filterOptions = await response.json();
            
            const senderSelect = document.getElementById('f-sender');
            if (senderSelect) {
                senderSelect.innerHTML = '<option value="">All Senders</option>';
                filterOptions.senders.forEach(sender => {
                    const opt = document.createElement('option');
                    opt.value = sender;
                    opt.textContent = sender;
                    senderSelect.appendChild(opt);
                });
            }
            
            updateFilterUI(currentPage);
            // TRIGGER INITIAL LOAD
            renderPage(currentPage);

        } catch (err) {
            console.error('Failed to load filter options:', err);
        }
    }

    // Initialize
    initFilterOptions();

    // Setup global action handler
    window.viewAction = (execId) => {
        if (!window.recentExecutionsData) return;
        const row = window.recentExecutionsData.find(r => String(r['Execution id']) === String(execId));
        if (!row) return;

        if (row['Type'] === 'Quote' || row['Type'] === 'Quotation') {
            const modal = document.getElementById('action-modal');
            const title = document.getElementById('action-modal-title');
            const body = document.getElementById('action-modal-body');
            const footer = document.getElementById('action-modal-footer');

            const docNum = row['Document number'] || row['Sales Order No.'] || '-';
            title.textContent = `Line Items for Quote: ${docNum}`;
            if (footer) footer.innerHTML = `<span>Execution ID: ${execId}</span>`;

            let items = [];
            try {
                const raw = row['Line Items'];
                if (raw) {
                    items = typeof raw === 'string' ? JSON.parse(raw.replace(/'/g, '"')) : raw;
                    if (typeof items === 'string') {
                        items = JSON.parse(items);
                    }
                }
            } catch (e) {
                console.error("Error parsing Line Items", e);
            }

            if (items && Array.isArray(items) && items.length > 0) {
                const headers = ['Material', 'Quantity', 'Unit', 'Partner Number', 'Unit Price'];
                const rows = items.map(item => [
                    item.material || '-',
                    item.quantity || '-',
                    item.unit || '-',
                    item.partner_number || '-',
                    item.unit_price || '-'
                ]);
                body.innerHTML = renderTable('Quotation Line Items', headers, rows);
            } else {
                body.innerHTML = '<div style="padding: 24px; text-align: center; color: var(--text-muted);">No line items found or invalid data.</div>';
            }

            modal.classList.remove('hidden');
        } else if (row['Type'] === 'Sales') {
            const modal = document.getElementById('action-modal');
            const title = document.getElementById('action-modal-title');
            const body = document.getElementById('action-modal-body');
            
            // Get the order number
            const docNumber = row['Document number'] || row['Sales Order No.'] || row['Doc Number'];
            
            if (!docNumber || docNumber === '-' || docNumber === 'NaN') {
                alert('No valid document number available for this Sales Order.');
                return;
            }
            const footer = document.getElementById('action-modal-footer');
            title.textContent = `Fetching Sales Order: ${docNumber}...`;
            body.innerHTML = '<div class="skeleton-glow" style="height: 100px; border-radius: 8px;"></div>';
            modal.classList.remove('hidden');

            fetch(`/api/Sales order/odata/${docNumber}`)
                .then(res => res.json())
                .then(data => {
                    title.textContent = `Sales Order: ${docNumber}`;
                    if (footer) footer.innerHTML = `<span>Execution ID: ${execId}</span>`;
                    
                    let headerHtml = '';
                    if (data.header && data.header.d && data.header.d.results && data.header.d.results.length > 0) {
                        const h = data.header.d.results[0];
                        headerHtml = `
                            <div style="margin-bottom: 20px; padding: 15px; background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-color);">
                                <h4 style="margin-bottom: 15px; color: var(--text-color); border-bottom: 1px solid var(--border-color); padding-bottom: 5px;">Header Information</h4>
                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-size: 0.9em;">
                                    <div><strong>Sold-To Party:</strong> <span style="float:right;">${h.Soldtoparty || '-'}</span></div>
                                    <div><strong>Ship-To Party:</strong> <span style="float:right;">${h.Shiptoparty || '-'}</span></div>
                                    <div><strong>Customer Ref:</strong> <span style="float:right;">${h.Custrefno || '-'}</span></div>
                                    <div><strong>PO Value:</strong> <span style="float:right;">${parseFloat(h.Povalue || 0).toFixed(2)} ${h.Currency || ''}</span></div>
                                </div>
                            </div>
                        `;
                    } else {
                        headerHtml = '<div style="margin-bottom: 20px; padding: 15px; background: var(--bg-card); border-radius: 8px; color: var(--text-muted); border: 1px solid var(--border-color);">No Header Data Found</div>';
                    }

                    let itemHtml = '';
                    if (data.items && data.items.d && data.items.d.results && data.items.d.results.length > 0) {
                        const headers = ['Item', 'Material', 'Quantity', 'Unit Price', 'Item Value', 'Tax', 'Plant'];
                        const rows = data.items.d.results.map(i => [
                            i.Item || '-',
                            i.Material || '-',
                            parseFloat(i.Quantity || 0).toFixed(2),
                            parseFloat(i.Unitprice || 0).toFixed(2),
                            parseFloat(i.Itemvalue || 0).toFixed(2),
                            parseFloat(i.Taxvalue || 0).toFixed(2),
                            i.Plant || '-'
                        ]);
                        itemHtml = renderTable('Sales Order Items', headers, rows);
                    } else {
                        itemHtml = '<div style="padding: 15px; background: var(--bg-card); border-radius: 8px; color: var(--text-muted); text-align: center; border: 1px solid var(--border-color);">No Item Data Found</div>';
                    }

                    body.innerHTML = headerHtml + itemHtml;
                })
                .catch(err => {
                    title.textContent = `Error fetching Sales Order`;
                    body.innerHTML = `<div style="padding: 20px; color: var(--error-text);">Failed to fetch OData service: ${err.message}</div>`;
                });
        }
    };

    window.updateTrends = async (timeframe) => {
        const toggleGroup = document.getElementById('trend-timeframe-toggle');
        if (toggleGroup) {
            toggleGroup.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
            const activeBtn = toggleGroup.querySelector(`[data-val="${timeframe}"]`);
            if (activeBtn) activeBtn.classList.add('active');
        }

        try {
            const queryStr = getFilters();
            const res = await fetch(`/api/overview/trends?${queryStr}&timeframe=${timeframe}`);
            const trends = await res.json();

            if (window.trendsChart) {
                window.trendsChart.destroy();
                window.trendsChart = new ApexCharts(document.getElementById('chart-trends'), {
                    chart: { type: 'area', height: 350, toolbar: { show: false }, zoom: { enabled: false } },
                    series: [
                        { name: 'Total Transactions', data: trends.total },
                        { name: 'Quotations', data: trends.quotes },
                        { name: 'Sales Orders', data: trends.sales }
                    ],
                    xaxis: { 
                        categories: trends.dates, 
                        type: 'datetime',
                        labels: { 
                            datetimeUTC: false, 
                            format: timeframe === 'hourly' ? 'dd MMM HH:mm' : 'dd MMM yyyy' 
                        }
                    },
                    colors: ['#94A3B8', '#4F46E5', '#10B981'],
                    stroke: { curve: 'smooth', width: [4, 2, 2] },
                    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: [0.1, 0.4, 0.4], opacityTo: 0.1 } },
                    dataLabels: { enabled: false },
                    legend: { position: 'top', horizontalAlign: 'right' },
                    tooltip: {
                        x: {
                            format: timeframe === 'hourly' ? 'dd MMM yyyy HH:mm' : 'dd MMM yyyy'
                        }
                    }
                });
                window.trendsChart.render();
            }
        } catch (e) {
            console.error('Error fetching trends', e);
        }
    };
});
