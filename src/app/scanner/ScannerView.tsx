"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
    Paper, TextField, Button, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, IconButton, Typography, CircularProgress,
    FormControl, InputLabel, Select as MuiSelect, MenuItem, Box,
    TableSortLabel
} from "@mui/material";
import { getScannerInstruments, getScannerData, populateScannerInstruments, getScannerResults, populateScannerFno, fetchFnoList, fetchMasterInstruments, populateScannerAll } from "@/services/api";
import { Activity, Search, RefreshCw, StopCircle, Database, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";

// Types
interface ScannerData {
    [key: string]: any;
}

type SortKey = 'name' | 'ltp' | 'volume' | 'vol_surge' | 'change' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'change_7d' | 'change_30d' | 'rsi' | 'adx' | 'stoch_k' | 'stoch_d' | 'dmp' | 'dmn' | 'macd_hist' | 'bb_upper' | 'bb_middle' | 'bb_lower' | 'sma_50' | 'sma_200' | 's1' | 'r1' | 's2' | 'r2' | 'box_formation' | 'high_52w' | 'low_52w'
    | 'weekly_rsi' | 'weekly_macd' | 'weekly_macd_signal' | 'weekly_macd_hist' | 'weekly_stoch_k' | 'weekly_stoch_d' | 'weekly_adx' | 'weekly_sma_50' | 'weekly_sma_200'
    | 'monthly_rsi' | 'monthly_macd' | 'monthly_macd_signal' | 'monthly_macd_hist' | 'monthly_stoch_k' | 'monthly_stoch_d' | 'monthly_adx' | 'monthly_sma_50' | 'monthly_sma_200'
    | 'multibagger_score';

interface FilterRule {
    id: string;
    column: SortKey;
    operator: '>' | '<' | '>=' | '<=' | '==' | '!=';
    value: number;
}

const COLUMN_LABELS: Record<SortKey, string> = {
    name: 'Instrument',
    ltp: 'LTP',
    volume: 'Volume',
    vol_surge: 'Vol Surge',
    change: 'Change %',
    d1: 'D-1 %', d2: 'D-2 %', d3: 'D-3 %', d4: 'D-4 %', d5: 'D-5 %',
    change_7d: '7D Change %',
    change_30d: '30D Change %',
    rsi: 'RSI (Daily)',
    adx: 'ADX (Daily)',
    stoch_k: 'Stoch K', stoch_d: 'Stoch D',
    dmp: '+DI', dmn: '-DI',
    macd_hist: 'MACD Hist (Daily)',
    bb_upper: 'BB Upper', bb_middle: 'BB Middle', bb_lower: 'BB Lower',
    sma_50: 'SMA 50', sma_200: 'SMA 200',
    s1: 'S1 Pivot', r1: 'R1 Pivot', s2: 'S2 Pivot', r2: 'R2 Pivot',
    box_formation: 'Box Containment',
    high_52w: '52W High',
    low_52w: '52W Low',
    weekly_rsi: 'Weekly RSI',
    weekly_macd: 'Weekly MACD',
    weekly_macd_signal: 'Weekly MACD Signal',
    weekly_macd_hist: 'Weekly MACD Hist',
    weekly_stoch_k: 'Weekly Stoch K',
    weekly_stoch_d: 'Weekly Stoch D',
    weekly_adx: 'Weekly ADX',
    weekly_sma_50: 'Weekly SMA 50',
    weekly_sma_200: 'Weekly SMA 200',
    monthly_rsi: 'Monthly RSI',
    monthly_macd: 'Monthly MACD',
    monthly_macd_signal: 'Monthly MACD Signal',
    monthly_macd_hist: 'Monthly MACD Hist',
    monthly_stoch_k: 'Monthly Stoch K',
    monthly_stoch_d: 'Monthly Stoch D',
    monthly_adx: 'Monthly ADX',
    monthly_sma_50: 'Monthly SMA 50',
    monthly_sma_200: 'Monthly SMA 200',
    multibagger_score: 'Multibagger MACD Score'
};

const FILTERABLE_COLUMNS: SortKey[] = [
    'ltp', 'volume', 'vol_surge', 'change',
    'd1', 'd2', 'd3', 'd4', 'd5',
    'change_7d', 'change_30d',
    'high_52w', 'low_52w',
    'rsi', 'adx', 'stoch_k', 'stoch_d', 'dmp', 'dmn',
    'macd_hist', 'bb_upper', 'bb_middle', 'bb_lower',
    'sma_50', 'sma_200', 's1', 'r1', 's2', 'r2',
    'weekly_rsi', 'weekly_macd', 'weekly_macd_signal', 'weekly_macd_hist', 'weekly_stoch_k', 'weekly_stoch_d', 'weekly_adx', 'weekly_sma_50', 'weekly_sma_200',
    'monthly_rsi', 'monthly_macd', 'monthly_macd_signal', 'monthly_macd_hist', 'monthly_stoch_k', 'monthly_stoch_d', 'monthly_adx', 'monthly_sma_50', 'monthly_sma_200',
    'multibagger_score'
];

// Dual-layer cache: memoryCache + sessionStorage
const memoryCache: Record<string, any[]> = {};

const getCachedInstruments = (mode: string): any[] | null => {
    if (memoryCache[mode] && memoryCache[mode].length > 0) {
        return memoryCache[mode];
    }
    if (typeof window !== "undefined") {
        try {
            const stored = sessionStorage.getItem(`scanner_instruments_${mode}`);
            if (stored) {
                const parsed = JSON.parse(stored);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    memoryCache[mode] = parsed;
                    return parsed;
                }
            }
        } catch (e) {
            console.error("Cache read error", e);
        }
    }
    return null;
};

const setCachedInstruments = (mode: string, data: any[]) => {
    memoryCache[mode] = data;
    if (typeof window !== "undefined") {
        try {
            sessionStorage.setItem(`scanner_instruments_${mode}`, JSON.stringify(data));
        } catch (e) {
            console.error("Cache write error", e);
        }
    }
};

const clearCachedInstruments = (mode: string) => {
    delete memoryCache[mode];
    if (typeof window !== "undefined") {
        try {
            sessionStorage.removeItem(`scanner_instruments_${mode}`);
        } catch (e) {}
    }
};

interface ScannerViewProps {
    mode: "main" | "fno" | "all";
}

export default function ScannerView({ mode }: ScannerViewProps) {
    // Data State
    const [instruments, setInstruments] = useState<any[]>([]);
    const [scannerData, setScannerData] = useState<ScannerData>({});

    // UI State
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingDb, setIsLoadingDb] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [interval, setInterval] = useState("day");
    const [dataSource, setDataSource] = useState("history"); // combined, history, intraday

    // Sorting State
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({
        key: 'name',
        direction: 'asc'
    });

    // Batch Process State
    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState({ current: 0, total: 0 });
    const processRef = useRef(false);
    const [autoRefresh, setAutoRefresh] = useState(false);
    const [refreshInterval, setRefreshInterval] = useState(5); // Minutes
    const [filters, setFilters] = useState<FilterRule[]>([]);
    const [timeframeView, setTimeframeView] = useState<'all' | 'daily' | 'weekly' | 'monthly' | 'multibagger'>('all');
    const [newFilter, setNewFilter] = useState<Omit<FilterRule, 'id'>>({
        column: 'rsi',
        operator: '<',
        value: 30
    });

    const applyMultibaggerPreset = () => {
        setTimeframeView('multibagger');
        if (!filters.some(f => f.column === 'multibagger_score')) {
            setFilters(prev => [...prev, { id: Date.now().toString(), column: 'multibagger_score', operator: '>=', value: 60 }]);
        }
    };

    const applyMonthlyMacdPreset = () => {
        setTimeframeView('monthly');
        if (!filters.some(f => f.column === 'monthly_macd_hist')) {
            setFilters(prev => [...prev, { id: Date.now().toString(), column: 'monthly_macd_hist', operator: '>', value: 0 }]);
        }
    };

    const applyWeeklyMacdPreset = () => {
        setTimeframeView('weekly');
        if (!filters.some(f => f.column === 'weekly_macd_hist')) {
            setFilters(prev => [...prev, { id: Date.now().toString(), column: 'weekly_macd_hist', operator: '>', value: 0 }]);
        }
    };
    const autoRefreshRef = useRef<any>(null);
    const topScrollRef = useRef<HTMLDivElement>(null);
    const tableContainerRef = useRef<HTMLDivElement>(null);
    const tableRef = useRef<HTMLTableElement>(null);
    const [tableWidth, setTableWidth] = useState(0);
    const [displayLimit, setDisplayLimit] = useState(100);

    // Initial Load - Directly loads the instruments specific to this page
    useEffect(() => {
        loadInstruments();
    }, [mode]);

    // Sync scrollbars
    const handleTopScroll = () => {
        if (topScrollRef.current && tableContainerRef.current) {
            tableContainerRef.current.scrollLeft = topScrollRef.current.scrollLeft;
        }
    };

    const handleTableScroll = () => {
        if (topScrollRef.current && tableContainerRef.current) {
            topScrollRef.current.scrollLeft = tableContainerRef.current.scrollLeft;
        }
    };

    const loadSavedResultsOnly = async () => {
        try {
            const savedResults = await getScannerResults(mode);
            if (savedResults && savedResults.length > 0) {
                const initialData: Record<string, any> = {};
                savedResults.forEach((item: any) => {
                    if (item.instrument_key) {
                        initialData[item.instrument_key] = item;
                    }
                });
                setScannerData(initialData);
                if (savedResults[0].updated_at) {
                    setLastUpdated(new Date(savedResults[0].updated_at));
                }
            }
        } catch (error) {
            console.error("Failed to load saved results only", error);
        }
    };

    const loadInstruments = async () => {
        setIsLoading(true);
        try {
            // 1. Check cache first
            const cached = getCachedInstruments(mode);
            if (cached && cached.length > 0) {
                console.log(`[Cache] Loaded ${cached.length} instruments for mode: ${mode}`);
                setInstruments(cached);
                setIsLoading(false);
                
                // Still load DB results
                await loadSavedResultsOnly();
                return;
            }

            // 2. Fetch from backend with specific mode type
            const data = await getScannerInstruments(mode);
            console.log(`Loaded instruments from DB for ${mode}:`, data?.length);

            // If empty in DB, auto-populate for convenience!
            if ((!data || data.length === 0) && !isProcessing) {
                console.log(`Instruments list is empty for ${mode}. Auto-populating...`);
                if (mode === "main") {
                    await handlePopulate(true);
                } else if (mode === "fno") {
                    await handlePopulateFno(true);
                } else if (mode === "all") {
                    await handlePopulateAll(true);
                }
                return;
            }

            const currentInstruments = data || [];
            
            // Save to cache
            if (currentInstruments.length > 0) {
                setCachedInstruments(mode, currentInstruments);
            }
            setInstruments(currentInstruments);

            // Load Saved Results
            await loadSavedResultsOnly();

        } catch (error) {
            console.error("Failed to load instruments", error);
        } finally {
            setIsLoading(false);
        }
    };

    // Load only from DB (no Upstox API call)
    const loadFromDb = async () => {
        setIsLoadingDb(true);
        try {
            const savedResults = await getScannerResults(mode);
            if (savedResults && savedResults.length > 0) {
                const dbData: Record<string, any> = {};
                savedResults.forEach((item: any) => {
                    if (item.instrument_key) {
                        dbData[item.instrument_key] = item;
                    }
                });

                setScannerData(dbData);
                if (savedResults[0].updated_at) {
                    setLastUpdated(new Date(savedResults[0].updated_at));
                } else {
                    setLastUpdated(new Date());
                }
                console.log(`Loaded ${savedResults.length} results from DB (no API call)`);
            } else {
                console.log("No saved results found in DB");
            }
        } catch (error) {
            console.error("Failed to load from DB", error);
        } finally {
            setIsLoadingDb(false);
        }
    };

    // Sorting Handler
    const handleRequestSort = (property: SortKey) => {
        const isAsc = sortConfig.key === property && sortConfig.direction === 'asc';
        setSortConfig({ key: property, direction: isAsc ? 'desc' : 'asc' });
    };

    // Helper to get numeric/comparable value for a column
    const getVal = (inst: any, k: SortKey) => {
        if (k === 'name') return (inst.name || inst.trading_symbol || "").toLowerCase();

        const data = scannerData[inst.instrument_key];
        if (!data) return null;

        if (k === 'ltp') return data[k] ?? null;
        if (k === 'volume') return data.volume ?? 0;
        if (k === 'vol_surge') return data.vol_surge ?? 0;

        if (k === 'change') {
            const change = data.change;
            const ltp = data.ltp;
            const prev_close = data.prev_close;
            if (change !== undefined && ltp !== undefined) {
                const prev = prev_close > 0 ? prev_close : (ltp - change);
                if (prev === 0) return 0;
                return (change / prev) * 100;
            }
            return null;
        }

        // Multi-day change sorting
        if (k.startsWith('d') && k.length === 2) {
            const idx = parseInt(k.substring(1)) - 1;
            return data.daily_changes?.[idx]?.pct ?? null;
        }
        if (k === 'change_7d' || k === 'change_30d') {
            return data[k] ?? null;
        }

        if (k === 'high_52w') {
            const high = data.high_52w;
            const ltp = data.ltp;
            if (high && ltp) {
                return ((high - ltp) / high) * 100; // Sort by % difference below 52W High
            }
            return null;
        }

        if (k === 'low_52w') {
            const low = data.low_52w;
            const ltp = data.ltp;
            if (low && ltp) {
                return ((ltp - low) / low) * 100; // Sort by % difference above 52W Low
            }
            return null;
        }

        const inds = data.indicators || {};
        const pp = inds.pivot_points || {};

        // Pivot Sorting: Sort by Diff % (LTP - Level) / Level
        if (['s1', 'r1', 's2', 'r2', 'sma_50', 'sma_200'].includes(k)) {
            const ltp = data.ltp;
            let level = 0;

            if (['s1', 'r1', 's2', 'r2'].includes(k)) level = pp[k];
            else level = inds[k];

            if (level && ltp) {
                return (ltp - level) / level * 100; // Return as percentage difference
            }
            return null;
        }

        if (k === 'box_formation') {
            if (!inds.box_formation) return -1;
            // Sort by breakout first, then containment
            const b = inds.box_formation.breakout;
            if (b === 'up') return 1000 + (inds.box_formation.containment || 0);
            if (b === 'down') return 500 + (inds.box_formation.containment || 0);
            if (inds.box_formation.detected) return 100 + (inds.box_formation.containment || 0);
            return inds.box_formation.containment || 0;
        }

        return inds[k] ?? null;
    };

    // Helper to get RAW numeric value for filter comparisons (not transformed like getVal)
    const getFilterVal = (inst: any, k: SortKey): number | null => {
        const data = scannerData[inst.instrument_key];
        if (!data) return null;

        // Direct raw values
        if (k === 'ltp') return data.ltp ?? null;
        if (k === 'volume') return data.volume ?? null;
        if (k === 'vol_surge') return data.vol_surge ?? null;
        if (k === 'change') {
            const change = data.change;
            const prev_close = data.prev_close;
            const ltp = data.ltp;
            if (change !== undefined && ltp !== undefined) {
                const prev = prev_close > 0 ? prev_close : (ltp - change);
                if (prev === 0) return 0;
                return (change / prev) * 100;
            }
            return null;
        }
        // Multi-day changes
        if (k.startsWith('d') && k.length === 2) {
            const idx = parseInt(k.substring(1)) - 1;
            return data.daily_changes?.[idx]?.pct ?? null;
        }
        if (k === 'change_7d' || k === 'change_30d') return data[k] ?? null;
        // 52W columns - return RAW price values for filtering
        if (k === 'high_52w') return data.high_52w ?? null;
        if (k === 'low_52w') return data.low_52w ?? null;
        // Indicator values - return raw values
        const inds = data.indicators || {};
        const pp = inds.pivot_points || {};
        if (['s1', 'r1', 's2', 'r2'].includes(k)) return pp[k] ?? null;
        if (['sma_50', 'sma_200'].includes(k)) return inds[k] ?? null;
        // Standard indicators
        return inds[k] ?? null;
    };

    // Derived State (Search + Sort + Filter)
    const sortedInstruments = useMemo(() => {
        // 1. Filter by Search Term
        let result = instruments.filter(i => {
            const term = searchTerm.toLowerCase();
            const name = (i.name || i.instrument_key || "").toLowerCase();
            const symbol = (i.trading_symbol || "").toLowerCase();
            return name.includes(term) || symbol.includes(term);
        });

        // 2. Filter by Query Rules
        if (filters.length > 0) {
            result = result.filter(inst => {
                return filters.every(rule => {
                    const val = getFilterVal(inst, rule.column);
                    if (val === null) return false;

                    switch (rule.operator) {
                        case '>': return val > rule.value;
                        case '<': return val < rule.value;
                        case '>=': return val >= rule.value;
                        case '<=': return val <= rule.value;
                        case '==': return val == rule.value;
                        case '!=': return val != rule.value;
                        default: return true;
                    }
                });
            });
        }

        // 3. Sort
        result.sort((a, b) => {
            const key = sortConfig.key;
            const dir = sortConfig.direction === 'asc' ? 1 : -1;

            const valA = getVal(a, key);
            const valB = getVal(b, key);

            if (valA === null) return 1;
            if (valB === null) return -1;

            if (valA < valB) return -1 * dir;
            if (valA > valB) return 1 * dir;
            return 0;
        });

        return result;

    }, [instruments, scannerData, searchTerm, sortConfig, filters]);

    const displayedInstruments = useMemo(() => {
        return sortedInstruments.slice(0, displayLimit);
    }, [sortedInstruments, displayLimit]);

    // Update table width for top scrollbar
    useEffect(() => {
        if (tableRef.current) {
            const updateWidth = () => {
                if (tableRef.current) setTableWidth(tableRef.current.scrollWidth);
            };
            updateWidth();
            window.addEventListener('resize', updateWidth);
            // Also update after data loads
            const timer = setTimeout(updateWidth, 1000);
            return () => {
                window.removeEventListener('resize', updateWidth);
                clearTimeout(timer);
            };
        }
    }, [sortedInstruments, scannerData]);

    // Populate Logic
    const handlePopulate = async (forceNoConfirm = false) => {
        console.log("Populating Nifty 50 instruments...");
        setIsLoading(true);
        try {
            await populateScannerInstruments("NIFTY 50");
            clearCachedInstruments("main");
            await loadInstruments();
        } catch (error) {
            console.error("Failed to populate instruments", error);
        } finally {
            setIsLoading(false);
        }
    };

    const handlePopulateFno = async (forceNoConfirm = false) => {
        if (!forceNoConfirm && !confirm("This will replace current scanner instruments with all FNO stocks. Continue?")) return;
        setIsLoading(true);
        try {
            const res = await populateScannerFno();
            if (res.status === "success") {
                clearCachedInstruments("fno");
                await loadInstruments();
                return true;
            } else {
                console.error("Failed to load FNO: " + res.message);
                return false;
            }
        } catch (error) {
            console.error("Failed to populate FNO", error);
        } finally {
            setIsLoading(false);
        }
    };

    const handlePopulateAll = async (forceNoConfirm = false) => {
        if (!forceNoConfirm && !confirm("This will replace current instruments with ALL NSE Equity stocks (2000+). It may be slow to scan. Continue?")) return;
        setIsLoading(true);
        try {
            const res = await populateScannerAll();
            if (res.status === "success") {
                clearCachedInstruments("all");
                await loadInstruments();
            } else {
                console.error("Failed to load All: " + res.message);
            }
        } catch (error) {
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleUpdateFno = async () => {
        setIsLoading(true);
        try {
            const fnoRes = await fetchFnoList();
            if (fnoRes.status !== "success") {
                console.error("Failed to fetch FNO list from NSE: " + fnoRes.message);
                setIsLoading(false);
                return;
            }
            const popRes = await handlePopulateFno(true);
            if (popRes) {
                console.log(`Successfully Updated FNO List & Loaded ${fnoRes.count} Symbols.`);
            }
        } catch (error) {
            console.error(error);
            console.error("Error updating FNO list");
        }
        setIsLoading(false);
    };

    const handleUpdateMaster = async () => {
        if (!confirm("This will download 10MB+ Master List. It may take 10-20 seconds. Continue?")) return;
        setIsLoading(true);
        try {
            const res = await fetchMasterInstruments();
            if (res.status === "success") {
                console.log(res.message);
                setLastUpdated(new Date());
            } else {
                console.error("Failed: " + res.message);
            }
        } catch (e) {
            console.error(e);
            console.error("Error updating master list");
        }
        setIsLoading(false);
    };

    // Scan Logic
    const handleStartScan = async (batchSize = 10, force = false) => {
        const targetList = sortedInstruments;
        if (targetList.length === 0) return;

        setIsProcessing(true);
        processRef.current = true;

        const allKeys = targetList.map(i => i.instrument_key);
        const total = allKeys.length;
        setProgress({ current: 0, total });

        const BATCH_SIZE = batchSize;

        for (let i = 0; i < total; i += BATCH_SIZE) {
            if (!processRef.current) break;

            const batch = allKeys.slice(i, i + BATCH_SIZE);
            console.log(`Scanning Batch ${Math.floor(i / BATCH_SIZE) + 1} (Force: ${force}):`, batch);

            await fetchBatch(batch, force);

            setProgress({ current: Math.min(i + BATCH_SIZE, total), total });
            await new Promise(r => setTimeout(r, 100));
        }

        setIsProcessing(false);
        processRef.current = false;
        setLastUpdated(new Date());
    };

    const handleStopScan = () => {
        processRef.current = false;
        setIsProcessing(false);
    };

    // Auto Refresh Effect
    useEffect(() => {
        if (autoRefresh) {
            const ms = Math.max(refreshInterval, 1) * 60 * 1000;
            const intervalId = window.setInterval(() => {
                if (!processRef.current && !isProcessing) {
                    handleStartScan(1, false);
                }
            }, ms > 10000 ? ms : 10000);

            autoRefreshRef.current = intervalId;
        } else {
            if (autoRefreshRef.current) {
                clearInterval(autoRefreshRef.current);
                autoRefreshRef.current = null;
            }
        }
        return () => {
            if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
        };
    }, [autoRefresh, isProcessing, refreshInterval]);

    const fetchBatch = async (keys: string[], force = false) => {
        const dataList = await getScannerData(keys, interval, dataSource, force);
        console.log("Scanner Batch Response:", dataList);

        if (dataList && dataList.length > 0) {
            setScannerData(prev => {
                const next = { ...prev };
                dataList.forEach((item: any) => {
                    if (item && item.instrument_key) {
                        next[item.instrument_key] = item;
                    }
                    if (item && item.data && item.data.instrument_key) {
                        next[item.data.instrument_key] = item.data;
                    }
                });
                return next;
            });
        }
    };

    const fmt = (n: number) => n?.toFixed(2) ?? "-";

    const SortHeader = ({ id, label, align = "right", sticky = false }: { id: SortKey, label: string, align?: "left" | "right" | "center", sticky?: boolean }) => (
        <TableCell 
            align={align} 
            className={`font-bold dark:bg-[#2d3748] dark:text-slate-200 p-2 ${sticky ? 'z-30' : ''}`}
            sx={{
                whiteSpace: 'nowrap',
                ...(sticky ? {
                    position: 'sticky',
                    left: 0,
                    zIndex: 40,
                    backgroundColor: (theme) => theme.palette.mode === 'dark' ? '#374151' : '#f9fafb',
                    boxShadow: '2px 0 5px -2px rgba(0,0,0,0.3)'
                } : {})
            }}
        >
            <TableSortLabel
                active={sortConfig.key === id}
                direction={sortConfig.key === id ? sortConfig.direction : 'asc'}
                onClick={() => handleRequestSort(id)}
            >
                {label}
            </TableSortLabel>
        </TableCell>
    );

    return (
        <div className="p-4 bg-gray-50 dark:bg-[#1e2433] min-h-screen">
            <style jsx global>{`
                .custom-scrollbar::-webkit-scrollbar {
                    width: 8px;
                    height: 8px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background: #4f46e5;
                    border-radius: 10px;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: #4338ca;
                }
            `}</style>
            
            {/* Header / Toolbar */}
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                <div>
                    <h1 className="text-2xl font-bold dark:text-slate-100">
                        {mode === "main" && "Market Scanner"}
                        {mode === "fno" && "FnO Stocks Scanner"}
                        {mode === "all" && "All Stocks Scanner"}
                    </h1>
                    <p className="text-xs text-gray-500">
                        Instruments: {instruments.length} | Visible: {sortedInstruments.length}
                        {lastUpdated && ` | Updated: ${lastUpdated.toLocaleTimeString()}`}
                    </p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto">
                    {/* Interval Select */}
                    <FormControl size="small" className="min-w-[100px]">
                        <InputLabel>Interval</InputLabel>
                        <MuiSelect
                            value={interval}
                            label="Interval"
                            onChange={(e) => setInterval(e.target.value)}
                            disabled={isProcessing}
                        >
                            <MenuItem value="1minute">1 Min</MenuItem>
                            <MenuItem value="3minute">3 Min</MenuItem>
                            <MenuItem value="5minute">5 Min</MenuItem>
                            <MenuItem value="15minute">15 Min</MenuItem>
                            <MenuItem value="30minute">30 Min</MenuItem>
                            <MenuItem value="60minute">1 Hour</MenuItem>
                            <MenuItem value="day">Day</MenuItem>
                            <MenuItem value="week">Week</MenuItem>
                            <MenuItem value="month">Month</MenuItem>
                        </MuiSelect>
                    </FormControl>

                    {/* Data Source Select */}
                    <FormControl size="small" className="min-w-[120px]">
                        <InputLabel>Source</InputLabel>
                        <MuiSelect
                            value={dataSource}
                            label="Source"
                            onChange={(e) => setDataSource(e.target.value)}
                            disabled={isProcessing}
                        >
                            <MenuItem value="combined">Combined</MenuItem>
                            <MenuItem value="history">History Only</MenuItem>
                            <MenuItem value="intraday">Intraday Only</MenuItem>
                        </MuiSelect>
                    </FormControl>

                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                        <Input
                            placeholder="Search..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-8 w-[150px] md:w-[200px]"
                        />
                    </div>

                    {/* Scan Controls */}
                    <div className="flex gap-2 mr-2">
                        {mode === "main" && (
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={() => handlePopulate(false)}
                                disabled={isProcessing || isLoading}
                                className="dark:text-slate-300"
                            >
                                Load Main
                            </Button>
                        )}
                        {mode === "all" && (
                            <>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    onClick={() => handlePopulateAll(false)}
                                    disabled={isProcessing || isLoading}
                                    className="dark:text-slate-300"
                                >
                                    Load All Stocks
                                </Button>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    color="warning"
                                    onClick={handleUpdateMaster}
                                    disabled={isProcessing || isLoading}
                                    className="dark:text-slate-300 ml-2"
                                >
                                    Update Master DB
                                </Button>
                            </>
                        )}
                        {mode === "fno" && (
                            <>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    onClick={() => handlePopulateFno(false)}
                                    disabled={isProcessing || isLoading}
                                    className="dark:text-slate-300"
                                >
                                    Load FnO Stocks
                                </Button>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    onClick={handleUpdateFno}
                                    disabled={isProcessing || isLoading}
                                    className="dark:text-slate-300 ml-2"
                                >
                                    Update FNO List (NSE)
                                </Button>
                            </>
                        )}
                    </div>

                    {isProcessing ? (
                        <div className="flex items-center gap-2 bg-blue-100 dark:bg-blue-900 px-3 py-1.5 rounded-md">
                            <CircularProgress size={16} />
                            <span className="text-xs font-mono">{progress.current}/{progress.total}</span>
                            <IconButton size="small" color="error" onClick={handleStopScan}>
                                <StopCircle size={16} />
                            </IconButton>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outlined"
                                color="info"
                                startIcon={isLoadingDb ? <CircularProgress size={14} /> : <Database size={16} />}
                                onClick={loadFromDb}
                                disabled={isLoadingDb}
                            >
                                {isLoadingDb ? 'Loading...' : 'Load from DB'}
                            </Button>

                            <Button
                                variant="contained"
                                color="success"
                                startIcon={<Activity size={16} />}
                                onClick={() => handleStartScan(10, false)}
                                disabled={sortedInstruments.length === 0}
                                title="Fast incremental scan using DB cache"
                            >
                                Start Scan
                            </Button>

                            <Button
                                variant="contained"
                                color="error"
                                startIcon={<RefreshCw size={16} />}
                                onClick={() => handleStartScan(10, true)}
                                disabled={sortedInstruments.length === 0 || isProcessing}
                                title="Force purge DB cache and re-download full historical data from Upstox"
                            >
                                Force Scan (Full)
                            </Button>

                            <div className="flex items-center gap-1 bg-gray-200 dark:bg-[#252d3d] px-2 py-1 rounded">
                                <span className="text-xs">Auto (min):</span>
                                <input
                                    type="number"
                                    value={refreshInterval}
                                    onChange={(e) => setRefreshInterval(Number(e.target.value))}
                                    className="w-12 text-xs p-1 rounded border border-gray-300 dark:bg-[#2d3748] dark:text-white"
                                    min={1}
                                />
                                <input
                                    type="checkbox"
                                    checked={autoRefresh}
                                    onChange={(e) => setAutoRefresh(e.target.checked)}
                                    className="cursor-pointer ml-1"
                                />
                            </div>
                        </div>
                    )}

                    <IconButton onClick={() => {
                        clearCachedInstruments(mode);
                        loadInstruments();
                    }} disabled={isProcessing}>
                        <RefreshCw size={18} className={isLoading ? "animate-spin" : ""} />
                    </IconButton>
                </div>
            </div>

            {/* Query Builder / Filters */}
            <div className="bg-white dark:bg-[#252d3d] p-4 rounded-lg shadow-sm mb-6 border border-gray-100 dark:border-[#4a6fa5]">
                <div className="flex flex-wrap items-center gap-4 mb-4">
                    <Typography variant="subtitle2" className="text-gray-600 dark:text-slate-400 font-bold">Query Builder:</Typography>
                    
                    <FormControl size="small" className="min-w-[150px]">
                        <MuiSelect
                            value={newFilter.column}
                            onChange={(e) => setNewFilter({ ...newFilter, column: e.target.value as SortKey })}
                        >
                            {FILTERABLE_COLUMNS.map(key => (
                                <MenuItem key={key} value={key}>{COLUMN_LABELS[key]}</MenuItem>
                            ))}
                        </MuiSelect>
                    </FormControl>

                    <FormControl size="small" className="min-w-[80px]">
                        <MuiSelect
                            value={newFilter.operator}
                            onChange={(e) => setNewFilter({ ...newFilter, operator: e.target.value as any })}
                        >
                            <MenuItem value=">">&gt;</MenuItem>
                            <MenuItem value="<">&lt;</MenuItem>
                            <MenuItem value=">=">&gt;=</MenuItem>
                            <MenuItem value="<=">&lt;=</MenuItem>
                            <MenuItem value="==">==</MenuItem>
                            <MenuItem value="!=">!=</MenuItem>
                        </MuiSelect>
                    </FormControl>

                    <TextField
                        size="small"
                        type="number"
                        placeholder="Value"
                        value={newFilter.value}
                        onChange={(e) => setNewFilter({ ...newFilter, value: parseFloat(e.target.value) || 0 })}
                        className="w-24"
                    />

                    <Button
                        variant="contained"
                        size="small"
                        startIcon={<Search size={14} />}
                        onClick={() => {
                            setFilters([...filters, { ...newFilter, id: Date.now().toString() }]);
                        }}
                    >
                        Add Rule
                    </Button>

                    {filters.length > 0 && (
                        <Button
                            variant="outlined"
                            size="small"
                            color="error"
                            onClick={() => setFilters([])}
                        >
                            Clear All
                        </Button>
                    )}
                </div>

                {filters.length > 0 && (
                    <>
                    <div className="flex flex-wrap gap-2">
                        {filters.map(filter => (
                            <div key={filter.id} className="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-3 py-1 rounded-full text-xs flex items-center gap-2 border border-blue-100 dark:border-blue-800">
                                <span className="font-bold">{COLUMN_LABELS[filter.column]}</span>
                                <span>{filter.operator}</span>
                                <span className="font-bold">{filter.value}</span>
                                <button 
                                    onClick={() => setFilters(filters.filter(f => f.id !== filter.id))}
                                    className="hover:text-blue-900 dark:hover:text-blue-100 font-bold"
                                >
                                    ×
                                </button>
                            </div>
                        ))}
                    </div>
                    <div className="text-xs text-gray-500 mt-2">Showing {sortedInstruments.length} of {instruments.length} instruments</div>
                    </>
                )}

                {/* Timeframe View & Multibagger Quick Presets */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-3 border-t border-gray-100 dark:border-gray-700">
                    <div className="flex items-center gap-2">
                        <Typography variant="caption" className="font-bold text-gray-500 dark:text-slate-400">View Focus:</Typography>
                        <div className="flex bg-gray-100 dark:bg-[#1a202c] p-1 rounded-md text-xs">
                            <button
                                onClick={() => setTimeframeView('all')}
                                className={`px-2.5 py-1 rounded font-medium transition ${timeframeView === 'all' ? 'bg-white dark:bg-[#2d3748] shadow text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-600 dark:text-slate-400'}`}
                            >
                                All Columns
                            </button>
                            <button
                                onClick={() => setTimeframeView('daily')}
                                className={`px-2.5 py-1 rounded font-medium transition ${timeframeView === 'daily' ? 'bg-white dark:bg-[#2d3748] shadow text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-600 dark:text-slate-400'}`}
                            >
                                Daily
                            </button>
                            <button
                                onClick={() => setTimeframeView('weekly')}
                                className={`px-2.5 py-1 rounded font-medium transition ${timeframeView === 'weekly' ? 'bg-white dark:bg-[#2d3748] shadow text-indigo-600 dark:text-indigo-400 font-bold' : 'text-gray-600 dark:text-slate-400'}`}
                            >
                                Weekly
                            </button>
                            <button
                                onClick={() => setTimeframeView('monthly')}
                                className={`px-2.5 py-1 rounded font-medium transition ${timeframeView === 'monthly' ? 'bg-white dark:bg-[#2d3748] shadow text-purple-600 dark:text-purple-400 font-bold' : 'text-gray-600 dark:text-slate-400'}`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setTimeframeView('multibagger')}
                                className={`px-2.5 py-1 rounded font-bold transition ${timeframeView === 'multibagger' ? 'bg-amber-500 text-white shadow' : 'text-amber-600 dark:text-amber-400'}`}
                            >
                                🔥 Multibagger Setup Focus
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Typography variant="caption" className="font-bold text-gray-500 dark:text-slate-400">Quick Filters:</Typography>
                        <Button
                            size="small"
                            variant="contained"
                            color="warning"
                            className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                            onClick={applyMultibaggerPreset}
                        >
                            🎯 Multibagger Setup (Monthly MACD)
                        </Button>
                        <Button
                            size="small"
                            variant="outlined"
                            color="secondary"
                            className="text-xs"
                            onClick={applyMonthlyMacdPreset}
                        >
                            📅 Monthly Bullish MACD
                        </Button>
                        <Button
                            size="small"
                            variant="outlined"
                            color="primary"
                            className="text-xs"
                            onClick={applyWeeklyMacdPreset}
                        >
                            ⚡ Weekly Bullish MACD
                        </Button>
                    </div>
                </div>
            </div>

            {/* Top Sync Scrollbar */}
            <div 
                ref={topScrollRef}
                onScroll={handleTopScroll}
                className="overflow-x-auto h-4 mb-1 custom-scrollbar"
                style={{ width: '100%' }}
            >
                <div style={{ width: `${tableWidth}px`, height: '1px' }}></div>
            </div>

            {/* Table */}
            <Paper className="shadow-md rounded-lg custom-scrollbar dark:bg-[#252d3d]">
                <TableContainer 
                    component="div"
                    ref={tableContainerRef}
                    onScroll={handleTableScroll}
                    sx={{ maxHeight: 'calc(100vh - 200px)', overflow: 'auto' }}
                >
                    <Table size="small" stickyHeader ref={tableRef}>
                        <TableHead>
                            <TableRow>
                                <SortHeader id="name" label="Instrument" align="left" sticky={true} />
                                <SortHeader id="ltp" label="LTP" />
                                <SortHeader id="change" label="Chg %" />
                                
                                {/* Multibagger & Multi-timeframe Summary Headers */}
                                <SortHeader id="multibagger_score" label="🎯 Setup Score" />
                                <SortHeader id="monthly_macd_hist" label="📅 Monthly MACD" />
                                <SortHeader id="weekly_macd_hist" label="⚡ Weekly MACD" />

                                {(timeframeView === 'all' || timeframeView === 'daily') && (
                                    <>
                                        <SortHeader id="volume" label="Vol" />
                                        <SortHeader id="vol_surge" label="Surge" />
                                        <SortHeader id="high_52w" label="52W High" />
                                        <SortHeader id="low_52w" label="52W Low" />
                                        <SortHeader id="box_formation" label="Box" align="center" />
                                        <SortHeader id="d1" label="D-1" />
                                        <SortHeader id="d2" label="D-2" />
                                        <SortHeader id="d3" label="D-3" />
                                        <SortHeader id="d4" label="D-4" />
                                        <SortHeader id="d5" label="D-5" />
                                        <SortHeader id="change_7d" label="7D" />
                                        <SortHeader id="change_30d" label="30D" />
                                        <SortHeader id="rsi" label="Daily RSI" />
                                        <SortHeader id="adx" label="Daily ADX" />
                                        <SortHeader id="sma_50" label="SMA 50" />
                                        <SortHeader id="sma_200" label="SMA 200" />
                                        <SortHeader id="stoch_k" label="Daily Stoch" />
                                        <SortHeader id="dmp" label="DMI" />
                                        <SortHeader id="macd_hist" label="Daily MACD" />
                                        <TableCell align="right" className="font-bold dark:bg-[#2d3748] dark:text-slate-200">Bollinger</TableCell>
                                        <SortHeader id="s1" label="S1" />
                                        <SortHeader id="r1" label="R1" />
                                    </>
                                )}

                                {(timeframeView === 'all' || timeframeView === 'monthly' || timeframeView === 'multibagger') && (
                                    <>
                                        <SortHeader id="monthly_rsi" label="M. RSI" />
                                        <SortHeader id="monthly_stoch_k" label="M. Stoch" />
                                        <SortHeader id="monthly_adx" label="M. ADX" />
                                        <SortHeader id="monthly_sma_50" label="M. SMA 50" />
                                        <SortHeader id="monthly_sma_200" label="M. SMA 200" />
                                    </>
                                )}

                                {(timeframeView === 'all' || timeframeView === 'weekly' || timeframeView === 'multibagger') && (
                                    <>
                                        <SortHeader id="weekly_rsi" label="W. RSI" />
                                        <SortHeader id="weekly_stoch_k" label="W. Stoch" />
                                        <SortHeader id="weekly_adx" label="W. ADX" />
                                        <SortHeader id="weekly_sma_50" label="W. SMA 50" />
                                        <SortHeader id="weekly_sma_200" label="W. SMA 200" />
                                    </>
                                )}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {displayedInstruments.map((inst) => {
                                const data = scannerData[inst.instrument_key];
                                const indicators = data?.indicators || {};
                                const ltp = data?.ltp || 0;
                                const change = data?.change || 0;
                                const prev_close = data?.prev_close || 0;
                                const changePct = prev_close > 0 ? (change / prev_close) * 100 : (ltp ? (change / (ltp - change)) * 100 : 0);
                                const hasData = !!data;
                                const pp = indicators.pivot_points || {};

                                return (
                                    <TableRow key={inst.instrument_key} className="hover:bg-gray-50 dark:hover:bg-[#2d3748]">
                                        <TableCell 
                                            component="th" 
                                            scope="row"
                                            sx={{
                                                position: 'sticky',
                                                left: 0,
                                                zIndex: 20,
                                                backgroundColor: (theme) => theme.palette.mode === 'dark' ? '#1f2937' : '#fff',
                                                boxShadow: '2px 0 5px -2px rgba(0,0,0,0.2)'
                                            }}
                                        >
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium dark:text-slate-100">{inst.name || inst.trading_symbol || inst.instrument_key}</span>
                                                    {inst.trading_symbol && (
                                                        <a
                                                            href={`https://www.screener.in/company/${inst.trading_symbol.replace(/-EQ$/i, '')}/`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-gray-400 hover:text-blue-500"
                                                            title="Open in Screener.in"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <ExternalLink size={12} />
                                                        </a>
                                                    )}
                                                </div>
                                                <span className="text-[10px] text-gray-400">{inst.instrument_key.split('|')[0]}</span>
                                            </div>
                                        </TableCell>

                                        <TableCell align="right" className="font-mono dark:text-slate-200">
                                            {hasData ? fmt(ltp) : '-'}
                                        </TableCell>

                                        <TableCell align="right">
                                            {hasData ? (
                                                <div className={`text-xs ${change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                                    {change > 0 && '+'}{fmt(change)} <br />
                                                    ({changePct.toFixed(2)}%)
                                                </div>
                                            ) : '-'}
                                        </TableCell>

                                        {/* Multibagger Score Badge Cell */}
                                        <TableCell align="right">
                                            {hasData && indicators.multibagger_score != null ? (
                                                <div className="flex flex-col items-end">
                                                    <span
                                                        title={indicators.multibagger_reasons?.join(" | ") || ""}
                                                        className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono border ${
                                                            indicators.multibagger_score >= 60
                                                                ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-700 animate-pulse'
                                                                : indicators.multibagger_score >= 40
                                                                ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300'
                                                                : 'bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-800 dark:text-gray-400'
                                                        }`}
                                                    >
                                                        {indicators.multibagger_score >= 60 ? '🎯 ' : ''}{indicators.multibagger_score}%
                                                    </span>
                                                    {indicators.multibagger_setup && (
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400">Monthly Reversal</span>
                                                    )}
                                                </div>
                                            ) : '-'}
                                        </TableCell>

                                        {/* Monthly MACD Cell */}
                                        <TableCell align="right">
                                            {hasData && indicators.monthly_macd != null ? (
                                                <div className="flex flex-col items-end text-[10px] font-mono">
                                                    <span className="text-purple-600 dark:text-purple-400 font-medium">M: {fmt(indicators.monthly_macd)}</span>
                                                    <span className="text-gray-400">S: {fmt(indicators.monthly_macd_signal)}</span>
                                                    <span className={`font-bold ${indicators.monthly_macd_hist >= 0 ? 'text-green-500' : (indicators.monthly_macd_hist > indicators.monthly_macd_hist_prev ? 'text-emerald-400' : 'text-red-500')}`}>
                                                        H: {fmt(indicators.monthly_macd_hist)}
                                                        {indicators.monthly_macd_hist > indicators.monthly_macd_hist_prev && ' ↗'}
                                                    </span>
                                                </div>
                                            ) : '-'}
                                        </TableCell>

                                        {/* Weekly MACD Cell */}
                                        <TableCell align="right">
                                            {hasData && indicators.weekly_macd != null ? (
                                                <div className="flex flex-col items-end text-[10px] font-mono">
                                                    <span className="text-indigo-600 dark:text-indigo-400 font-medium">M: {fmt(indicators.weekly_macd)}</span>
                                                    <span className="text-gray-400">S: {fmt(indicators.weekly_macd_signal)}</span>
                                                    <span className={`font-bold ${indicators.weekly_macd_hist >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                        H: {fmt(indicators.weekly_macd_hist)}
                                                    </span>
                                                </div>
                                            ) : '-'}
                                        </TableCell>

                                        {(timeframeView === 'all' || timeframeView === 'daily') && (
                                            <>
                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && data?.volume != null ? (
                                                        (() => {
                                                            const v = data.volume;
                                                            let display = '';
                                                            if (v >= 10000000) display = (v / 10000000).toFixed(2) + ' Cr';
                                                            else if (v >= 100000) display = (v / 100000).toFixed(2) + ' L';
                                                            else if (v >= 1000) display = (v / 1000).toFixed(1) + ' K';
                                                            else display = v.toLocaleString();
                                                            return <span>{display}</span>;
                                                        })()
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs">
                                                    {hasData && data?.vol_surge != null ? (
                                                        (() => {
                                                            const s = data.vol_surge;
                                                            const surgeStyle = s >= 2.0
                                                                ? { color: '#10b981', fontWeight: 'bold' as const }
                                                                : s >= 1.5
                                                                    ? { color: '#f59e0b', fontWeight: 'bold' as const }
                                                                    : { color: '#9ca3af' };
                                                            return (
                                                                <div className="flex flex-col items-end">
                                                                    <span style={surgeStyle}>{s.toFixed(1)}x</span>
                                                                </div>
                                                            );
                                                        })()
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && data.high_52w ? (
                                                        (() => {
                                                            const diffPct = ((data.high_52w - ltp) / data.high_52w * 100);
                                                            const isNearHigh = diffPct <= 3.0;
                                                            return (
                                                                <div className="flex flex-col items-end">
                                                                    <span style={isNearHigh ? { color: "#10b981", fontWeight: "bold" } : {}}>
                                                                        {fmt(data.high_52w)}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })()
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && data.low_52w ? (
                                                        (() => {
                                                            const diffPct = ((ltp - data.low_52w) / data.low_52w * 100);
                                                            const isNearLow = diffPct <= 3.0;
                                                            return (
                                                                <div className="flex flex-col items-end">
                                                                    <span style={isNearLow ? { color: "#f43f5e", fontWeight: "bold" } : {}}>
                                                                        {fmt(data.low_52w)}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })()
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="center">
                                                    {hasData && indicators.box_formation ? (
                                                        <div className="flex flex-col items-center gap-1 min-w-[50px]">
                                                            {indicators.box_formation.breakout === 'up' && (
                                                                <span className="bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 font-bold px-1.5 py-0.5 rounded text-[10px] border border-emerald-200 dark:border-emerald-800">🚀 UP</span>
                                                            )}
                                                            {indicators.box_formation.breakout === 'down' && (
                                                                <span className="bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 font-bold px-1.5 py-0.5 rounded text-[10px] border border-rose-200 dark:border-rose-800">📉 DOWN</span>
                                                            )}
                                                            {indicators.box_formation.breakout === 'none' && indicators.box_formation.detected && (
                                                                <span className="bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-bold px-1.5 py-0.5 rounded text-[10px] border border-blue-200 dark:border-blue-800">BOX</span>
                                                            )}
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                {[0, 1, 2, 3, 4].map((idx) => {
                                                    const dc = data?.daily_changes?.[idx];
                                                    return (
                                                        <TableCell key={idx} align="right">
                                                            {hasData && dc?.pct != null ? (
                                                                <div className="flex flex-col items-end text-[10px] font-mono">
                                                                    <span className={dc.pct >= 0 ? 'text-green-600' : 'text-red-600'}>
                                                                        {dc.pct > 0 && '+'}{dc.pct.toFixed(2)}%
                                                                    </span>
                                                                </div>
                                                            ) : '-'}
                                                        </TableCell>
                                                    );
                                                })}

                                                <TableCell align="right">
                                                    {hasData && data?.change_7d != null ? (
                                                        <div className="flex flex-col items-end text-[10px] font-mono">
                                                            <span className={data.change_7d >= 0 ? 'text-green-600' : 'text-red-600'}>
                                                                {data.change_7d > 0 && '+'}{data.change_7d.toFixed(2)}%
                                                            </span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData && data?.change_30d != null ? (
                                                        <div className="flex flex-col items-end text-[10px] font-mono">
                                                            <span className={data.change_30d >= 0 ? 'text-green-600' : 'text-red-600'}>
                                                                {data.change_30d > 0 && '+'}{data.change_30d.toFixed(2)}%
                                                            </span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className={`font-bold ${indicators.rsi > 70 ? 'text-red-500' : indicators.rsi < 30 ? 'text-green-500' : 'dark:text-slate-200'}`}>
                                                    {hasData ? fmt(indicators.rsi) : '-'}
                                                </TableCell>
                                                <TableCell align="right" className="font-mono dark:text-slate-300">
                                                    {hasData ? fmt(indicators.adx) : '-'}
                                                </TableCell>
                                                <TableCell align="right" className="font-mono dark:text-slate-300">
                                                    {hasData ? fmt(indicators.sma_50) : '-'}
                                                </TableCell>
                                                <TableCell align="right" className="font-mono dark:text-slate-300">
                                                    {hasData ? fmt(indicators.sma_200) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData ? (
                                                        <div className="flex flex-col text-[10px]">
                                                            <span className="text-blue-500">K: {fmt(indicators.stoch_k)}</span>
                                                            <span className="text-orange-500">D: {fmt(indicators.stoch_d)}</span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData ? (
                                                        <div className="flex flex-col text-[10px]">
                                                            <span className="text-green-500">+DI: {fmt(indicators.dmp)}</span>
                                                            <span className="text-red-500">-DI: {fmt(indicators.dmn)}</span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData ? (
                                                        <div className="flex flex-col text-[10px] items-end">
                                                            <span className={`font-bold ${indicators.macd_hist >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                H: {fmt(indicators.macd_hist)}
                                                            </span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData ? (
                                                        <div className="flex flex-col gap-0.5 items-end text-[10px]">
                                                            <span className="text-gray-400">U: <span className="text-gray-600 dark:text-slate-300">{fmt(indicators.bb_upper)}</span></span>
                                                            <span className="text-gray-400">L: <span className="text-gray-600 dark:text-slate-300">{fmt(indicators.bb_lower)}</span></span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                {[
                                                    { key: 's1', label: 'S1', color: 'text-green-500' },
                                                    { key: 'r1', label: 'R1', color: 'text-red-500' }
                                                ].map(({ key, color }) => {
                                                    const val = pp[key];
                                                    return (
                                                        <TableCell key={key} align="right">
                                                            {hasData && val ? (
                                                                <span className={`${color} font-bold text-[10px]`}>{fmt(val)}</span>
                                                            ) : '-'}
                                                        </TableCell>
                                                    );
                                                })}
                                            </>
                                        )}

                                        {(timeframeView === 'all' || timeframeView === 'monthly' || timeframeView === 'multibagger') && (
                                            <>
                                                <TableCell align="right" className={`font-bold ${indicators.monthly_rsi > 70 ? 'text-red-500' : indicators.monthly_rsi < 40 ? 'text-green-500 font-bold font-mono' : 'dark:text-slate-200 font-mono'}`}>
                                                    {hasData && indicators.monthly_rsi != null ? fmt(indicators.monthly_rsi) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData && indicators.monthly_stoch_k != null ? (
                                                        <div className="flex flex-col text-[10px]">
                                                            <span className="text-purple-500 font-bold">K: {fmt(indicators.monthly_stoch_k)}</span>
                                                            <span className="text-orange-500">D: {fmt(indicators.monthly_stoch_d)}</span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && indicators.monthly_adx != null ? fmt(indicators.monthly_adx) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && indicators.monthly_sma_50 != null ? fmt(indicators.monthly_sma_50) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && indicators.monthly_sma_200 != null ? fmt(indicators.monthly_sma_200) : '-'}
                                                </TableCell>
                                            </>
                                        )}

                                        {(timeframeView === 'all' || timeframeView === 'weekly' || timeframeView === 'multibagger') && (
                                            <>
                                                <TableCell align="right" className={`font-bold ${indicators.weekly_rsi > 70 ? 'text-red-500' : indicators.weekly_rsi < 40 ? 'text-green-500' : 'dark:text-slate-200'}`}>
                                                    {hasData && indicators.weekly_rsi != null ? fmt(indicators.weekly_rsi) : '-'}
                                                </TableCell>

                                                <TableCell align="right">
                                                    {hasData && indicators.weekly_stoch_k != null ? (
                                                        <div className="flex flex-col text-[10px]">
                                                            <span className="text-indigo-500 font-bold">K: {fmt(indicators.weekly_stoch_k)}</span>
                                                            <span className="text-orange-500">D: {fmt(indicators.weekly_stoch_d)}</span>
                                                        </div>
                                                    ) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && indicators.weekly_adx != null ? fmt(indicators.weekly_adx) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && indicators.weekly_sma_50 != null ? fmt(indicators.weekly_sma_50) : '-'}
                                                </TableCell>

                                                <TableCell align="right" className="font-mono text-xs dark:text-slate-300">
                                                    {hasData && indicators.weekly_sma_200 != null ? fmt(indicators.weekly_sma_200) : '-'}
                                                </TableCell>
                                            </>
                                        )}
                                    </TableRow>
                                );
                            })}
                            {sortedInstruments.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={23} align="center" className="py-8 text-gray-500">
                                        <div className="flex flex-col items-center gap-4">
                                            <Typography variant="body2">No instruments found.</Typography>
                                            {instruments.length === 0 && mode === "main" && (
                                                <Button
                                                    variant="outlined"
                                                    startIcon={<Database size={16} />}
                                                    onClick={() => handlePopulate(true)}
                                                >
                                                    Populate Nifty 50
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                {sortedInstruments.length > displayLimit && (
                    <Box sx={{ p: 2, textAlign: 'center' }}>
                        <Button 
                            variant="outlined" 
                            onClick={() => setDisplayLimit(prev => prev + 200)}
                            startIcon={<RefreshCw size={16} />}
                        >
                            Load More ({sortedInstruments.length - displayLimit} remaining)
                        </Button>
                    </Box>
                )}
            </Paper>
        </div>
    );
}
