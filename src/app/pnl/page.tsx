"use client";

import React, { useState, useMemo, useEffect } from 'react';
import * as xlsx from 'xlsx';
import { 
    ComposedChart, Area, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend, Cell 
} from 'recharts';
import { Upload, TrendingUp, TrendingDown, Activity, Calendar, DollarSign, Database, Table as TableIcon, LineChart as ChartIcon, CheckCircle2, AlertCircle, Layers } from 'lucide-react';

export default function PnLPage() {
    const [workbook, setWorkbook] = useState<xlsx.WorkBook | null>(null);
    const [sheets, setSheets] = useState<string[]>([]);
    const [selectedSheet, setSelectedSheet] = useState<string>('');
    
    const [data, setData] = useState<any[]>([]);
    const [columns, setColumns] = useState<string[]>([]);
    const [dateCol, setDateCol] = useState<string>('');
    const [capitalCol, setCapitalCol] = useState<string>('');
    const [pnlCol, setPnlCol] = useState<string>('');
    
    const [fileName, setFileName] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'chart' | 'data'>('chart');
    const [isDragging, setIsDragging] = useState(false);

    const handleFileUpload = (file: File | undefined) => {
        if (!file) return;

        setFileName(file.name);
        setError(null);
        setWorkbook(null);
        setSheets([]);
        setData([]);
        setColumns([]);

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target?.result;
                const wb = xlsx.read(bstr, { type: 'binary', cellDates: true });
                setWorkbook(wb);
                setSheets(wb.SheetNames);
                setSelectedSheet(wb.SheetNames[0]);
            } catch (err) {
                console.error(err);
                setError('Failed to parse the Excel file. Please ensure it is a valid .xlsx or .xls file.');
            }
        };
        reader.onerror = () => setError('Error reading the file.');
        reader.readAsBinaryString(file);
    };

    // Process the selected sheet whenever it changes
    useEffect(() => {
        if (!workbook || !selectedSheet) return;

        try {
            const worksheet = workbook.Sheets[selectedSheet];
            
            // Read as array of arrays to find the true header row
            const aoa: any[][] = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
            
            if (aoa.length === 0) {
                setError(`Sheet "${selectedSheet}" appears to be empty.`);
                setData([]);
                setColumns([]);
                return;
            }

            // Heuristic: Find the row with the most string columns (often the header row in broker reports)
            let headerRowIndex = 0;
            let maxCols = 0;
            for (let i = 0; i < Math.min(20, aoa.length); i++) {
                const row = aoa[i];
                if (Array.isArray(row)) {
                    const validCols = row.filter(cell => typeof cell === 'string' && cell.trim() !== '');
                    if (validCols.length > maxCols) {
                        maxCols = validCols.length;
                        headerRowIndex = i;
                    }
                }
            }

            const headerRow = aoa[headerRowIndex] || [];
            
            // Clean headers and keep track of their indices to map data
            const validHeaders: { name: string, index: number }[] = [];
            headerRow.forEach((h, idx) => {
                if (h && typeof h === 'string' && h.trim() !== '') {
                    // Prevent duplicate header names
                    let cleanName = h.trim();
                    let count = 1;
                    while (validHeaders.some(vh => vh.name === cleanName)) {
                        cleanName = `${h.trim()} (${count})`;
                        count++;
                    }
                    validHeaders.push({ name: cleanName, index: idx });
                }
            });

            const headers = validHeaders.map(h => h.name);
            setColumns(headers);

            // Extract data starting from the row AFTER the header
            const rawDataRows = aoa.slice(headerRowIndex + 1);
            const jsonData = rawDataRows.map(row => {
                const obj: any = {};
                validHeaders.forEach(h => {
                    obj[h.name] = row[h.index];
                });
                return obj;
            }).filter(row => {
                // Filter out completely empty rows
                return validHeaders.some(h => row[h.name] !== undefined && row[h.name] !== null && row[h.name] !== '');
            });

            // Auto-detect columns intelligently
            const dateKeywords = ['date', 'time', 'day', 'timestamp'];
            const capitalKeywords = ['capital', 'balance', 'net', 'total', 'equity', 'value'];
            const pnlKeywords = ['pnl', 'realized', 'profit', 'loss', 'change', 'mtm', 'm2m'];

            let guessedDateCol = headers.find(h => dateKeywords.some(k => h.toLowerCase().includes(k))) || headers[0] || '';
            let guessedCapitalCol = headers.find(h => capitalKeywords.some(k => h.toLowerCase().includes(k))) || headers[1] || headers[0] || '';
            let guessedPnlCol = headers.find(h => pnlKeywords.some(k => h.toLowerCase().includes(k))) || '';

            setDateCol(guessedDateCol);
            setCapitalCol(guessedCapitalCol);
            setPnlCol(guessedPnlCol);
            setData(jsonData);
            setError(null);
        } catch (err) {
            console.error(err);
            setError(`Error processing sheet "${selectedSheet}".`);
        }
    }, [workbook, selectedSheet]);

    const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        handleFileUpload(e.target.files?.[0]);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.name.endsWith('.csv'))) {
            handleFileUpload(file);
        } else {
            setError('Please drop a valid Excel file (.xlsx or .xls)');
        }
    };

    // Process data for the chart and metrics
    const { chartData, metrics } = useMemo(() => {
        if (!data.length || !dateCol || !capitalCol) return { chartData: [], metrics: null };

        let totalPoints = 0;
        let startVal = 0;
        let endVal = 0;
        let highest = -Infinity;
        let lowest = Infinity;

        const processed = data.map((row, index) => {
            let parsedDate = row[dateCol];
            let parsedCapital = row[capitalCol];
            let parsedPnl = pnlCol ? row[pnlCol] : 0;

            // Normalize Date
            if (parsedDate instanceof Date) {
                parsedDate = parsedDate.toLocaleDateString();
            } else if (typeof parsedDate === 'number') {
                const d = new Date((parsedDate - (25567 + 2)) * 86400 * 1000);
                parsedDate = d.toLocaleDateString();
            } else {
                parsedDate = String(parsedDate || `Row ${index + 1}`);
            }

            // Normalize Capital
            if (typeof parsedCapital === 'string') {
                parsedCapital = parseFloat(parsedCapital.replace(/,/g, '').replace(/[^\d.-]/g, ''));
            }
            if (isNaN(parsedCapital) || parsedCapital === null || parsedCapital === undefined) {
                parsedCapital = 0;
            }

            // Normalize PnL
            if (typeof parsedPnl === 'string') {
                parsedPnl = parseFloat(parsedPnl.replace(/,/g, '').replace(/[^\d.-]/g, ''));
            }
            if (isNaN(parsedPnl) || parsedPnl === null || parsedPnl === undefined) {
                parsedPnl = 0;
            }

            if (index === 0) startVal = parsedCapital;
            endVal = parsedCapital;
            if (parsedCapital > highest) highest = parsedCapital;
            if (parsedCapital < lowest) lowest = parsedCapital;

            totalPoints++;

            return {
                date: parsedDate,
                capital: parsedCapital,
                pnl: parsedPnl,
                originalRow: row
            };
        });

        const netChange = endVal - startVal;
        const netChangePercent = startVal !== 0 ? (netChange / Math.abs(startVal)) * 100 : 0;
        const isPositive = endVal >= startVal;

        return {
            chartData: processed,
            metrics: {
                totalPoints,
                startVal,
                endVal,
                highest: highest === -Infinity ? 0 : highest,
                lowest: lowest === Infinity ? 0 : lowest,
                netChange,
                netChangePercent,
                isPositive,
                startDate: processed[0]?.date || 'N/A',
                endDate: processed[processed.length - 1]?.date || 'N/A'
            }
        };
    }, [data, dateCol, capitalCol, pnlCol]);

    return (
        <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0f172a] text-slate-900 dark:text-slate-100 p-4 md:p-8 transition-colors duration-300">
            <div className="max-w-7xl mx-auto space-y-8">
                
                {/* Header */}
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400 tracking-tight flex items-center gap-3">
                            <Activity className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                            Premium PnL Analytics
                        </h1>
                        <p className="text-slate-500 dark:text-slate-400 mt-1 font-medium">
                            Visualize your capital flow with highlighted PnL
                        </p>
                    </div>
                    
                    {chartData.length > 0 && (
                        <div className="flex bg-white dark:bg-[#1e293b] p-1 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
                            <button
                                onClick={() => setViewMode('chart')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                                    viewMode === 'chart' 
                                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 shadow-sm' 
                                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                                }`}
                            >
                                <ChartIcon className="w-4 h-4" /> Chart
                            </button>
                            <button
                                onClick={() => setViewMode('data')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                                    viewMode === 'data' 
                                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 shadow-sm' 
                                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                                }`}
                            >
                                <TableIcon className="w-4 h-4" /> Data
                            </button>
                        </div>
                    )}
                </div>

                {/* Main Content Area */}
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    
                    {/* Sidebar / Upload Area */}
                    <div className="lg:col-span-1 space-y-6">
                        <div className="bg-white dark:bg-[#1e293b] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 transition-all duration-300">
                            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                                <Database className="w-5 h-5 text-indigo-500" />
                                Data Source
                            </h2>
                            
                            <label 
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                                htmlFor="file-upload" 
                                className={`flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 ${
                                    isDragging 
                                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-[#162032]'
                                }`}
                            >
                                <div className="flex flex-col items-center justify-center pt-5 pb-6 px-4 text-center">
                                    <Upload className={`w-10 h-10 mb-3 ${isDragging ? 'text-blue-500' : 'text-slate-400'}`} />
                                    <p className="mb-1 text-sm text-slate-600 dark:text-slate-300">
                                        <span className="font-bold text-blue-600 dark:text-blue-400">Click to upload</span> or drag and drop
                                    </p>
                                    <p className="text-xs text-slate-500">.xlsx, .xls</p>
                                </div>
                                <input id="file-upload" type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={onFileChange} />
                            </label>

                            {fileName && (
                                <div className="mt-4 flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 p-3 rounded-lg border border-emerald-100 dark:border-emerald-500/20 transition-all">
                                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                                    <span className="font-medium truncate">{fileName}</span>
                                </div>
                            )}

                            {error && (
                                <div className="mt-4 flex items-start gap-2 text-sm text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 p-3 rounded-lg border border-rose-100 dark:border-rose-500/20 transition-all">
                                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                                    <span className="font-medium">{error}</span>
                                </div>
                            )}
                            
                            {sheets.length > 1 && (
                                <div className="space-y-4 pt-6 mt-6 border-t border-slate-200 dark:border-slate-700 transition-all">
                                    <div>
                                        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                                            <Layers className="w-4 h-4" /> Excel Sheet
                                        </label>
                                        <select 
                                            className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                                            value={selectedSheet}
                                            onChange={(e) => setSelectedSheet(e.target.value)}
                                        >
                                            {sheets.map(s => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    </div>
                                </div>
                            )}

                            {columns.length > 0 && (
                                <div className="space-y-4 pt-6 mt-6 border-t border-slate-200 dark:border-slate-700 transition-all">
                                    <div>
                                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">X-Axis (Date)</label>
                                        <select 
                                            className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                                            value={dateCol}
                                            onChange={(e) => setDateCol(e.target.value)}
                                        >
                                            {columns.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Y-Axis (Capital)</label>
                                        <select 
                                            className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                                            value={capitalCol}
                                            onChange={(e) => setCapitalCol(e.target.value)}
                                        >
                                            {columns.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">PnL Highlight (Optional)</label>
                                        <select 
                                            className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                                            value={pnlCol}
                                            onChange={(e) => setPnlCol(e.target.value)}
                                        >
                                            <option value="">-- None --</option>
                                            {columns.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Chart / Data Area */}
                    <div className="lg:col-span-3 space-y-6">
                        {chartData.length > 0 ? (
                            <>
                                {/* Metrics Cards */}
                                {metrics && (
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 transition-all duration-300">
                                        <div className="bg-white dark:bg-[#1e293b] rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                                            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-2">
                                                <DollarSign className="w-4 h-4" /> <span className="text-sm font-semibold uppercase tracking-wider">Current Val</span>
                                            </div>
                                            <div className="text-2xl font-bold font-mono">
                                                {metrics.endVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                            </div>
                                        </div>
                                        <div className="bg-white dark:bg-[#1e293b] rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                                            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-2">
                                                {metrics.isPositive ? <TrendingUp className="w-4 h-4 text-emerald-500" /> : <TrendingDown className="w-4 h-4 text-rose-500" />}
                                                <span className="text-sm font-semibold uppercase tracking-wider">Net Change</span>
                                            </div>
                                            <div className={`text-2xl font-bold font-mono ${metrics.isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                {metrics.netChange > 0 ? '+' : ''}{metrics.netChange.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                                <span className="text-sm ml-1 opacity-70">({metrics.netChangePercent.toFixed(2)}%)</span>
                                            </div>
                                        </div>
                                        <div className="bg-white dark:bg-[#1e293b] rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                                            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-2">
                                                <Activity className="w-4 h-4" /> <span className="text-sm font-semibold uppercase tracking-wider">Peak Val</span>
                                            </div>
                                            <div className="text-2xl font-bold font-mono text-indigo-500 dark:text-indigo-400">
                                                {metrics.highest.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                            </div>
                                        </div>
                                        <div className="bg-white dark:bg-[#1e293b] rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                                            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-2">
                                                <Calendar className="w-4 h-4" /> <span className="text-sm font-semibold uppercase tracking-wider">Timeline</span>
                                            </div>
                                            <div className="text-xl font-bold">
                                                {metrics.totalPoints} <span className="text-sm text-slate-400 font-sans font-normal">rows</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Main Visualization */}
                                <div className="bg-white dark:bg-[#1e293b] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-all duration-300">
                                    {viewMode === 'chart' ? (
                                        <div className="p-6 h-[550px] flex flex-col">
                                            <div className="flex justify-between items-center mb-6">
                                                <h3 className="text-xl font-bold">Capital Curve & PnL</h3>
                                                {metrics && (
                                                    <span className="text-sm text-slate-500 font-medium bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                                                        {metrics.startDate} — {metrics.endDate}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex-1 w-full min-h-0">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                                        <defs>
                                                            <linearGradient id="colorCapital" x1="0" y1="0" x2="0" y2="1">
                                                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                                            </linearGradient>
                                                        </defs>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} vertical={false} />
                                                        <XAxis 
                                                            dataKey="date" 
                                                            stroke="#64748b" 
                                                            tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }} 
                                                            tickLine={false}
                                                            axisLine={false}
                                                            minTickGap={40}
                                                        />
                                                        <YAxis 
                                                            yAxisId="capital"
                                                            stroke="#64748b" 
                                                            tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                                                            tickLine={false}
                                                            axisLine={false}
                                                            tickFormatter={(val) => {
                                                                if (Math.abs(val) >= 10000000) return `₹${(val / 10000000).toFixed(1)}Cr`;
                                                                if (Math.abs(val) >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
                                                                if (Math.abs(val) >= 1000) return `₹${(val / 1000).toFixed(1)}K`;
                                                                return val;
                                                            }}
                                                            domain={['auto', 'auto']}
                                                        />
                                                        {pnlCol && (
                                                            <YAxis 
                                                                yAxisId="pnl"
                                                                orientation="right"
                                                                stroke="#64748b" 
                                                                tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                                                                tickLine={false}
                                                                axisLine={false}
                                                                tickFormatter={(val) => {
                                                                    if (Math.abs(val) >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
                                                                    if (Math.abs(val) >= 1000) return `₹${(val / 1000).toFixed(1)}K`;
                                                                    return val;
                                                                }}
                                                                domain={['auto', 'auto']}
                                                            />
                                                        )}
                                                        <RechartsTooltip 
                                                            contentStyle={{ 
                                                                backgroundColor: 'rgba(15, 23, 42, 0.95)', 
                                                                border: '1px solid rgba(51, 65, 85, 0.5)', 
                                                                borderRadius: '12px', 
                                                                color: '#f8fafc',
                                                                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                                                                backdropFilter: 'blur(8px)'
                                                            }}
                                                            labelStyle={{ color: '#94a3b8', marginBottom: '8px', fontWeight: 'bold' }}
                                                            formatter={(value: number, name: string) => {
                                                                const formatted = value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
                                                                return [formatted, name === 'capital' ? capitalCol : pnlCol];
                                                            }}
                                                        />
                                                        <Legend />
                                                        {pnlCol && (
                                                            <Bar yAxisId="pnl" dataKey="pnl" name={pnlCol} fill="#10b981" opacity={0.8} radius={[4, 4, 0, 0]}>
                                                                {chartData.map((entry, index) => (
                                                                    <Cell key={`cell-${index}`} fill={entry.pnl >= 0 ? '#10b981' : '#ef4444'} />
                                                                ))}
                                                            </Bar>
                                                        )}
                                                        <Area 
                                                            yAxisId="capital"
                                                            type="monotone" 
                                                            dataKey="capital" 
                                                            name={capitalCol} 
                                                            stroke="#3b82f6" 
                                                            strokeWidth={3}
                                                            fillOpacity={1} 
                                                            fill="url(#colorCapital)" 
                                                            activeDot={{ r: 6, strokeWidth: 0, fill: '#60a5fa' }}
                                                        />
                                                    </ComposedChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="h-[550px] flex flex-col">
                                            <div className="p-6 border-b border-slate-200 dark:border-slate-800">
                                                <h3 className="text-xl font-bold">Raw Data ({chartData.length} rows)</h3>
                                            </div>
                                            <div className="flex-1 overflow-auto p-0">
                                                <table className="w-full text-sm text-left">
                                                    <thead className="text-xs uppercase bg-slate-50 dark:bg-[#162032] text-slate-500 dark:text-slate-400 sticky top-0 shadow-sm z-10">
                                                        <tr>
                                                            <th className="px-6 py-4 font-bold">#</th>
                                                            <th className="px-6 py-4 font-bold">Date ({dateCol})</th>
                                                            <th className="px-6 py-4 font-bold text-right">Value ({capitalCol})</th>
                                                            {pnlCol && <th className="px-6 py-4 font-bold text-right">PnL ({pnlCol})</th>}
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                                                        {chartData.map((row, i) => (
                                                            <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                                                <td className="px-6 py-3 text-slate-400">{i + 1}</td>
                                                                <td className="px-6 py-3 font-medium">{row.date}</td>
                                                                <td className="px-6 py-3 text-right font-mono font-medium">
                                                                    {row.capital.toLocaleString('en-IN')}
                                                                </td>
                                                                {pnlCol && (
                                                                    <td className={`px-6 py-3 text-right font-mono font-medium ${row.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                                        {row.pnl > 0 ? '+' : ''}{row.pnl.toLocaleString('en-IN')}
                                                                    </td>
                                                                )}
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="bg-white dark:bg-[#1e293b] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 h-full min-h-[400px] flex flex-col items-center justify-center p-8 text-center transition-all">
                                <div className="w-20 h-20 bg-slate-50 dark:bg-[#0f172a] rounded-full flex items-center justify-center mb-4 border border-slate-100 dark:border-slate-800">
                                    <ChartIcon className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                                </div>
                                <h3 className="text-xl font-bold text-slate-700 dark:text-slate-200 mb-2">No Data Yet</h3>
                                <p className="text-slate-500 dark:text-slate-400 max-w-sm">
                                    Upload your broker's Excel report using the panel on the left to see your capital analytics in action.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
