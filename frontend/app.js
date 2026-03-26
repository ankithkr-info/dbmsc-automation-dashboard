/**
 * DBMSC Automation Logs Dashboard - Core Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Elements selection
    const appContainer = document.getElementById('app');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const toggleIcon = document.getElementById('toggle-icon');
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
    refreshBtn.addEventListener('click', () => {
        refreshBtn.classList.add('spinning');
        renderPage(currentPage).finally(() => {
            setTimeout(() => refreshBtn.classList.remove('spinning'), 500);
        });
    });
    
    // Global Store for filter options
    let filterOptions = {
        transaction_types: [],
        statuses: [],
        senders: [],
        bid_sale_options: []
    };

    // 2. Sidebar Toggle Handler
    sidebarToggle.addEventListener('click', () => {
        const isCollapsed = appContainer.classList.contains('sidebar-collapsed');
        
        if (isCollapsed) {
            appContainer.classList.remove('sidebar-collapsed');
            appContainer.classList.add('sidebar-expanded');
            toggleIcon.setAttribute('data-lucide', 'chevron-left');
        } else {
            appContainer.classList.add('sidebar-collapsed');
            appContainer.classList.remove('sidebar-expanded');
            toggleIcon.setAttribute('data-lucide', 'chevron-right');
        }
        lucide.createIcons();
    });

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
        console.log(`Rendering page: ${page}`);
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
    }

    async function renderOverviewTables(queryStr) {
        console.log('Fetching overview tables...');
        const area = document.getElementById('table-container-area');
        try {
            const res = await fetch(`/api/overview/recent-executions?${queryStr}`);
            const data = await res.json();
            
            area.innerHTML = renderTable('Recent Bot Executions', [
                'Execution ID', 'Type', 'Date Received', 'Sender', 'Status', 'Time'
            ], data.map(r => [
                r['Execution id'],
                r['Transaction Type'],
                r['Date Received'],
                r['Email from'],
                `<span class="badge ${r['Status']?.toLowerCase().includes('submitted') ? 'badge-success' : 'badge-fail'}">${r['Status'] || 'Unknown'}</span>`,
                r['Time taken']
            ]));
        } catch(e) { console.error('Overview table error:', e); }
    }

    async function renderQuotationTables(queryStr) {
        console.log('Fetching quotation tables...');
        const area = document.getElementById('table-container-area');
        try {
            const res = await fetch(`/api/Quotation/detailed-logs?${queryStr}`);
            const data = await res.json();
            
            const mainTable = renderTable('Detailed Quotations Log', [
                'Execution ID', 'Date', 'Sender', 'Doc #', 'Bid/Sale', 'Items', 'Status'
            ], data.map(r => [
                r['Execution id'],
                r['Date Received'],
                r['Email from'],
                r['Document number'] || '-',
                r['Bid/Sale'],
                r['Total Quantity'] || '0',
                `<span class="badge ${r['Status']?.toLowerCase().includes('submitted') ? 'badge-success' : 'badge-fail'}">${r['Status']}</span>`
            ]));

            const fails = data.filter(r => r['Status']?.toLowerCase().includes('fail'));
            const failTable = renderTable('Failed Quotations Action List', [
                'Execution ID', 'Critical SAP Error Message'
            ], fails.map(r => [
                r['Execution id'],
                `<div class="error-msg" title="${r['Status']}">${r['Status']}</div>`
            ]));

            area.innerHTML = mainTable + failTable;
        } catch(e) { console.error('Quotation table error:', e); }
    }

    async function renderSalesTables(queryStr) {
        console.log('Fetching sales tables...');
        const area = document.getElementById('table-container-area');
        try {
            const res = await fetch(`/api/Sales order/detailed-logs?${queryStr}`);
            const data = await res.json();
            
            const mainTable = renderTable('Detailed Sales Order Log', [
                'Execution ID', 'Date Submitted', 'Sender', 'Doc #', 'Status'
            ], data.map(r => [
                r['Execution id'],
                r['Date Submitted'] || '-',
                r['Email from'],
                r['Sales Order No.'] || r['Document number'] || '-',
                `<span class="badge ${r['Status']?.toLowerCase().includes('submitted') ? 'badge-success' : 'badge-fail'}">${r['Status']}</span>`
            ]));

            const fails = data.filter(r => r['Status']?.toLowerCase().includes('fail'));
            const exceptionTable = renderTable('Sales Order Exceptions Table (Cleaned)', [
                'Execution ID', 'Sender', 'Filtered Error'
            ], fails.map(r => {
                let cleanMsg = r['Status'];
                try {
                    if (cleanMsg.includes('{')) {
                        const match = cleanMsg.match(/\{.*\}/);
                        if (match) {
                            const json = JSON.parse(match[0].replace(/'/g, '"'));
                            cleanMsg = json.message || json.error || cleanMsg;
                        }
                    }
                } catch(e) {}
                
                return [
                    r['Execution id'],
                    r['Email from'],
                    `<div class="error-msg" title="${r['Status']}">${cleanMsg}</div>`
                ];
            }));

            area.innerHTML = mainTable + exceptionTable;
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
        const container = document.getElementById('chart-container');
        container.innerHTML = `
            <div class="chart-card column-span-2" id="chart-sales-volume"><h3>Sales Order Processing Volume (Received vs Submitted)</h3></div>
            <div class="chart-card" id="chart-treemap"><h3>Failure Root Causes (Treemap)</h3></div>
            <div class="chart-card" id="chart-scatter"><h3>Time taken vs. Success/Failure</h3></div>
        `;

        try {
            const [trendRes, errorRes, scatterRes] = await Promise.all([
                fetch(`/api/Sales order/trends?${queryStr}`),
                fetch(`/api/Sales order/failure-root-causes?${queryStr}`),
                fetch(`/api/Sales order/scatter-data?${queryStr}`)
            ]);

            const trends = await trendRes.json();
            const errors = await errorRes.json();
            const scatter = await scatterRes.json();

            new ApexCharts(document.getElementById('chart-sales-volume'), {
                chart: { type: 'area', height: 350, toolbar: { show: false } },
                series: [
                    { name: 'Received', data: trends.received },
                    { name: 'Submitted (SAP)', data: trends.submitted }
                ],
                xaxis: { categories: trends.dates, type: 'datetime' },
                colors: ['#F59E0B', '#10B981'],
                stroke: { curve: 'monotoneCubic', width: 2 },
                fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.1 } },
                dataLabels: { enabled: false }
            }).render();

            const treemapData = Object.entries(errors).map(([k, v]) => ({ x: k, y: v }));
            new ApexCharts(document.getElementById('chart-treemap'), {
                chart: { type: 'treemap', height: 350 },
                series: [{ data: treemapData }],
                colors: ['#4F46E5'],
                plotOptions: {
                    treemap: {
                        enableShades: true,
                        shadeIntensity: 0.5,
                        distributed: true,
                        colorScale: { ranges: [{ from: 0, to: 1000, color: '#6366F1' }] }
                    }
                }
            }).render();

            new ApexCharts(document.getElementById('chart-scatter'), {
                chart: { type: 'scatter', height: 350, zoom: { enabled: true, type: 'xy' } },
                series: [
                    { name: 'Success', data: scatter.success },
                    { name: 'Failure', data: scatter.failure }
                ],
                xaxis: { 
                    title: { text: 'Processing Time (Seconds)' },
                    tickAmount: 10,
                    labels: { formatter: (val) => parseFloat(val).toFixed(0) + 's' }
                },
                yaxis: { title: { text: 'Execution Spread' }, labels: { show: false } },
                colors: ['#10B981', '#EF4444'],
                markers: { size: 6, opacity: 0.7, strokeWidth: 2 }
            }).render();

        } catch (err) { console.error('Sales visuals error:', err); }
    }

    async function renderQuotationVisuals(queryStr) {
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

            const bidData = await bidRes.json();
            const matData = await matRes.json();
            const heatData = await heatRes.json();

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
                plotOptions: { bar: { horizontal: true, borderRadius: 4 } }
            }).render();

            new ApexCharts(document.getElementById('chart-heatmap'), {
                chart: { type: 'heatmap', height: 400, toolbar: { show: false } },
                series: heatData,
                dataLabels: { enabled: false },
                colors: ["#6366F1"],
                title: { text: 'Avg. Seconds by Hour', align: 'center', style: { color: '#64748B' } },
                plotOptions: {
                    heatmap: {
                        shadeIntensity: 0.5,
                        radius: 0,
                        useFillColorAsStroke: true,
                        colorScale: {
                            ranges: [
                                { from: 0, to: 30, name: 'Normal (0-30s)', color: '#10B981' },
                                { from: 31, to: 120, name: 'Warning (30s-120s)', color: '#F59E0B' },
                                { from: 121, to: 100000, name: 'Critical (>2min)', color: '#EF4444' }
                            ]
                        }
                    }
                }
            }).render();

        } catch (err) { console.error('Quotation visuals error:', err); }
    }

    async function renderOverviewVisuals(queryStr, kpiData) {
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

            const trends = await trendRes.json();
            const errors = await errorRes.json();
            const requesters = await requestersRes.json();

            container.innerHTML = `
                <div class="chart-card column-span-2" id="chart-trends"><h3>Volume Trends (Quotations vs Sales)</h3></div>
                <div class="chart-card" id="chart-status"><h3>Overall Status Distribution</h3></div>
                <div class="chart-card" id="chart-requesters"><h3>Top Requesters (Global)</h3></div>
                <div class="chart-card column-span-2" id="chart-errors"><h3>Failure Reasons (Errors by Type)</h3></div>
            `;

            new ApexCharts(document.getElementById('chart-trends'), {
                chart: { type: 'area', height: 350, toolbar: { show: false }, zoom: { enabled: false } },
                series: [
                    { name: 'Total Transactions', data: trends.total },
                    { name: 'Quotations', data: trends.quotes },
                    { name: 'Sales Orders', data: trends.sales }
                ],
                xaxis: { categories: trends.dates, type: 'datetime' },
                colors: ['#94A3B8', '#4F46E5', '#10B981'],
                stroke: { curve: 'smooth', width: [4, 2, 2] },
                fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: [0.1, 0.4, 0.4], opacityTo: 0.1 } },
                dataLabels: { enabled: false },
                legend: { position: 'top', horizontalAlign: 'right' }
            }).render();

            const remaining = Math.max(0, kpiData.total_requested - kpiData.success_count - kpiData.fail_count);
            new ApexCharts(document.getElementById('chart-status'), {
                chart: { type: 'donut', height: 350 },
                series: [kpiData.success_count, kpiData.fail_count, remaining],
                labels: ['Submitted', 'Failed', 'Received/Pending'],
                colors: ['#10B981', '#EF4444', '#94A3B8'],
                plotOptions: { pie: { donut: { size: '70%', labels: { show: true, total: { show: true, label: 'TOTAL' } } } } },
                legend: { position: 'bottom' }
            }).render();

            new ApexCharts(document.getElementById('chart-requesters'), {
                chart: { type: 'bar', height: 350, toolbar: { show: false } },
                series: [{ name: 'Requests', data: Object.values(requesters) }],
                xaxis: { categories: Object.keys(requesters) },
                colors: ['#4F46E5'],
                plotOptions: { bar: { borderRadius: 4, horizontal: true } }
            }).render();

            new ApexCharts(document.getElementById('chart-errors'), {
                chart: { type: 'bar', height: 350, toolbar: { show: false } },
                series: [{ name: 'Errors', data: Object.values(errors) }],
                xaxis: { categories: Object.keys(errors) },
                colors: ['#EF4444'],
                plotOptions: { bar: { borderRadius: 6, dataLabels: { position: 'top' } } },
                title: { align: 'center', style: { color: '#64748B' } }
            }).render();

        } catch (err) { console.error('Overview visuals error:', err); }
    }

    function renderKPIs(page, data) {
        const kpiRow = document.getElementById('kpi-row');
        let cards = [];

        if (page === 'overview') {
            cards = [
                { title: 'Total Received', value: data.total_requested, icon: 'mail' },
                { title: 'Processed (Q / S)', value: `${data.quote_count} / ${data.sales_count}`, icon: 'git-branch' },
                { title: 'Overall Success-rate', value: `${data.success_rate}%`, icon: 'trending-up', color: (data.success_rate > 90 ? 'success-text' : '') },
                { title: 'Avg. Processing Time', value: `${data.avg_processing_time_sec}s`, icon: 'clock' },
                { title: 'Failed Transactions', value: data.fail_count, icon: 'alert-triangle', color: 'error-text' }
            ];
        } else if (page === 'quotations') {
            cards = [
                { title: 'Quotations Requested', value: data.total_requested, icon: 'file-text' },
                { title: 'Created in SAP', value: data.success_count, icon: 'check-circle', color: 'success-text' },
                { title: 'Success-rate', value: `${data.success_rate}%`, icon: 'pie-chart' },
                { title: 'Avg. Time', value: `${data.avg_processing_time_sec}s`, icon: 'timer' },
                { title: 'Line Items Quoted', value: data.total_line_items, icon: 'list' }
            ];
        } else if (page === 'sales') {
            cards = [
                { title: 'Sales Requested', value: data.total_requested, icon: 'shopping-cart' },
                { title: 'Created in SAP', value: data.success_count, icon: 'clipboard-check', color: 'success-text' },
                { title: 'Success-rate', value: `${data.success_rate}%`, icon: 'activity' },
                { title: 'Material Match-fail', value: `${data.material_match_fail_rate}%`, icon: 'search-x', color: (data.material_match_fail_rate > 0 ? 'error-text' : '') }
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
            console.log('Filter options loaded.');
        } catch (err) {
            console.error('Failed to load filter options:', err);
        }
    }

    // Initialize
    initFilterOptions();
});
