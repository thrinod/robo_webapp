"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Layers,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  deleteMarketAnalysisNote,
  FiiFaoSnapshot,
  getFiiHistory,
  getMarketAnalysisNotes,
  getMarketDailySnapshot,
  MarketAnalysisNotePayload,
  NiftyDailySnapshot,
  saveMarketAnalysisNote,
} from "@/services/api";
import { addDaysToDateString, formatDisplayDate, getTodayDateString } from "@/lib/date-countdown";

const LOCAL_STORAGE_KEY = "robotrader_market_analysis_notes";

const BIAS_OPTIONS = ["Bullish", "Bearish", "Sideways", "Volatile"] as const;

function formatNumber(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "–";
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function formatCrores(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "–";
  const prefix = val > 0 ? "+" : "";
  return `${prefix}${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(val)} Cr`;
}

function getBiasBadgeClasses(bias: string): string {
  switch (bias) {
    case "Bullish":
      return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60";
    case "Bearish":
      return "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 border-rose-200 dark:border-rose-700/60";
    case "Volatile":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-700/60";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700";
  }
}

export default function MarketNotesPage() {
  const [mounted, setMounted] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>("");

  // Saved notes map (by date)
  const [savedNotes, setSavedNotes] = useState<MarketAnalysisNotePayload[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [biasFilter, setBiasFilter] = useState<string>("All");

  // Active editor state
  const [bias, setBias] = useState<string>("Bullish");
  const [timeframe, setTimeframe] = useState<string>("15m");
  const [tags, setTags] = useState<string[]>([]);
  const [supportLevels, setSupportLevels] = useState<string>("");
  const [resistanceLevels, setResistanceLevels] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // Market & FII snapshot state
  const [niftyData, setNiftyData] = useState<NiftyDailySnapshot | null>(null);
  const [fiiData, setFiiData] = useState<FiiFaoSnapshot | null>(null);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [editingNifty, setEditingNifty] = useState(false);
  const [editingFii, setEditingFii] = useState(false);

  // Last 10 days FII table state
  const [fiiHistoryRows, setFiiHistoryRows] = useState<FiiFaoSnapshot[]>([]);
  const [fiiHistorySource, setFiiHistorySource] = useState<string | null>(null);
  const [loadingFiiHistory, setLoadingFiiHistory] = useState(false);

  // Save feedback
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const persistLocalNotes = useCallback((list: MarketAnalysisNotePayload[]) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
    } catch (err) {
      console.error("Failed to save market notes to localStorage:", err);
    }
  }, []);

  const fetchFiiHistory = useCallback(async (endDate?: string) => {
    setLoadingFiiHistory(true);
    try {
      const res = await getFiiHistory(60, endDate);
      setFiiHistoryRows(Array.isArray(res?.rows) ? res.rows : []);
      setFiiHistorySource(res?.source || null);
    } catch (err) {
      console.error("Error fetching 10-day FII history:", err);
      setFiiHistoryRows([]);
    } finally {
      setLoadingFiiHistory(false);
    }
  }, []);

  const fetchSnapshotForDate = useCallback(async (dateStr: string) => {
    if (!dateStr) return;
    setLoadingMarket(true);
    try {
      const res = await getMarketDailySnapshot(dateStr);
      if (res?.nifty) setNiftyData(res.nifty);
      if (res?.fii) setFiiData(res.fii);
    } catch (err) {
      console.error("Error fetching market daily snapshot:", err);
      setNiftyData({
        available: false,
        date: dateStr,
        message: "Backend unavailable or offline. You can enter Nifty values manually.",
      });
      setFiiData({
        available: false,
        date: dateStr,
        message: "Backend unavailable or offline. You can enter FII F&O values manually.",
      });
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  const loadDateIntoEditor = useCallback(
    (dateStr: string, notesList: MarketAnalysisNotePayload[]) => {
      setSelectedDate(dateStr);
      setEditingNifty(false);
      setEditingFii(false);
      setSaveMessage(null);

      const existing = notesList.find((n) => n.date === dateStr);
      if (existing) {
        setBias(existing.bias || "Neutral");
        setTimeframe(existing.timeframe || "15m");
        setTags(Array.isArray(existing.tags) ? existing.tags : []);
        setSupportLevels(existing.support_levels || "");
        setResistanceLevels(existing.resistance_levels || "");
        setNotes(existing.notes || "");
        setNiftyData(existing.nifty ?? null);
        setFiiData(existing.fii ?? null);

        // If stored note had no available Nifty or FII snapshot yet, try fetching live
        if (!existing.nifty?.available || !existing.fii?.available) {
          void fetchSnapshotForDate(dateStr);
        }
      } else {
        setBias("Neutral");
        setTimeframe("15m");
        setTags([]);
        setSupportLevels("");
        setResistanceLevels("");
        setNotes("");
        setNiftyData(null);
        setFiiData(null);
        void fetchSnapshotForDate(dateStr);
      }
    },
    [fetchSnapshotForDate]
  );

  // Initial load from MongoDB (with localStorage fallback)
  useEffect(() => {
    const today = getTodayDateString();
    let localList: MarketAnalysisNotePayload[] = [];
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) localList = parsed;
      }
    } catch {
      localList = [];
    }

    const init = async () => {
      const dbNotes = await getMarketAnalysisNotes();
      const merged = dbNotes && dbNotes.length > 0 ? dbNotes : localList;
      merged.sort((a, b) => b.date.localeCompare(a.date));
      setSavedNotes(merged);
      if (dbNotes && dbNotes.length > 0) {
        persistLocalNotes(merged);
      }
      loadDateIntoEditor(today, merged);
      void fetchFiiHistory(today);
      setMounted(true);
    };

    void init();
  }, [loadDateIntoEditor, persistLocalNotes, fetchFiiHistory]);

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    loadDateIntoEditor(nextDate, savedNotes);
  };

  const handleSaveNote = async () => {
    if (!selectedDate) return;
    setSaving(true);
    setSaveMessage(null);

    const payload: MarketAnalysisNotePayload = {
      date: selectedDate,
      bias,
      timeframe,
      tags,
      support_levels: supportLevels,
      resistance_levels: resistanceLevels,
      notes,
      nifty: niftyData,
      fii: fiiData,
      updated_at: new Date().toISOString(),
    };

    // Always update local state & localStorage immediately
    const updatedList = [payload, ...savedNotes.filter((n) => n.date !== selectedDate)].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    setSavedNotes(updatedList);
    persistLocalNotes(updatedList);

    try {
      await saveMarketAnalysisNote(payload);
      setSaveMessage("Saved to database & browser storage.");
    } catch {
      setSaveMessage("Saved to browser storage (backend offline).");
    } finally {
      setSaving(false);
      setTimeout(() => setSaveMessage(null), 3500);
    }
  };

  const handleDeleteNote = async (dateToDelete: string) => {
    const updatedList = savedNotes.filter((n) => n.date !== dateToDelete);
    setSavedNotes(updatedList);
    persistLocalNotes(updatedList);

    try {
      await deleteMarketAnalysisNote(dateToDelete);
    } catch {
      // ignore if backend offline
    }

    if (dateToDelete === selectedDate) {
      setNotes("");
      setSupportLevels("");
      setResistanceLevels("");
      setTags([]);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedNotes.filter((item) => {
      if (biasFilter !== "All" && item.bias !== biasFilter) return false;
      if (!q) return true;
      return (
        item.date.toLowerCase().includes(q) ||
        (item.notes || "").toLowerCase().includes(q) ||
        (item.support_levels || "").toLowerCase().includes(q) ||
        (item.resistance_levels || "").toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [savedNotes, searchQuery, biasFilter]);

  const niftyRangePercent = useMemo(() => {
    if (
      !niftyData?.available ||
      niftyData.high === null ||
      niftyData.high === undefined ||
      niftyData.low === null ||
      niftyData.low === undefined ||
      niftyData.close === null ||
      niftyData.close === undefined ||
      niftyData.high <= niftyData.low
    ) {
      return null;
    }
    const pct = ((niftyData.close - niftyData.low) / (niftyData.high - niftyData.low)) * 100;
    return Math.max(0, Math.min(100, pct));
  }, [niftyData]);

  const updateManualNiftyField = (field: keyof NiftyDailySnapshot, rawValue: string) => {
    const num = rawValue === "" ? null : Number(rawValue);
    setNiftyData((prev) => {
      const base: NiftyDailySnapshot = prev || {
        available: true,
        source: "Manual",
        date: selectedDate,
      };
      const next: NiftyDailySnapshot = {
        ...base,
        available: true,
        source: base.source || "Manual",
        date: selectedDate,
        [field]: Number.isNaN(num) ? null : num,
      };
      if (next.high !== null && next.high !== undefined && next.low !== null && next.low !== undefined) {
        next.range_points = Math.round((next.high - next.low) * 100) / 100;
      }
      return next;
    });
  };

  const updateManualFiiField = (field: keyof FiiFaoSnapshot, rawValue: string) => {
    const num = rawValue === "" ? 0 : Number(rawValue);
    setFiiData((prev) => {
      const base: FiiFaoSnapshot = prev || {
        available: true,
        source: "Manual",
        date: selectedDate,
      };
      const next: FiiFaoSnapshot = {
        ...base,
        available: true,
        source: base.source || "Manual",
        date: selectedDate,
        [field]: Number.isNaN(num) ? 0 : num,
      };
      next.future_index_net = (next.future_index_long || 0) - (next.future_index_short || 0);
      next.future_stock_net = (next.future_stock_long || 0) - (next.future_stock_short || 0);
      next.option_index_net =
        ((next.option_index_call_long || 0) - (next.option_index_call_short || 0)) -
        ((next.option_index_put_long || 0) - (next.option_index_put_short || 0));
      next.option_stock_net =
        ((next.option_stock_call_long || 0) - (next.option_stock_call_short || 0)) -
        ((next.option_stock_put_long || 0) - (next.option_stock_put_short || 0));
      return next;
    });
  };

  if (!mounted) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#1e2433] p-4 sm:p-6 lg:p-8 rounded-2xl">
        <div className="max-w-[1680px] mx-auto animate-pulse space-y-6">
          <div className="h-10 w-80 bg-gray-200 dark:bg-[#252d3d] rounded-lg" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="h-[500px] bg-gray-200 dark:bg-[#252d3d] rounded-2xl" />
            <div className="lg:col-span-2 h-[500px] bg-gray-200 dark:bg-[#252d3d] rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#1e2433] p-4 sm:p-6 lg:p-8 transition-colors duration-200 rounded-2xl">
      <div className="max-w-[1680px] mx-auto space-y-6">
        {/* Header + Date Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <BookOpen className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              Market &amp; Graph Analysis Notes
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-gray-600 dark:text-slate-400">
              Review Nifty 50 daily High/Low/Change and FII Futures &amp; Options activity for any date, and store your chart analysis notes right below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#252d3d] p-2 rounded-2xl border border-gray-200 dark:border-[#4a6fa5] shadow-sm self-start lg:self-auto">
            <button
              type="button"
              onClick={() => handleDateChange(addDaysToDateString(selectedDate, -1))}
              className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-[#1e2433] text-gray-700 dark:text-slate-300"
              title="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 px-1">
              <Calendar className="w-4 h-4 text-blue-500" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="bg-transparent text-sm font-semibold text-gray-900 dark:text-white outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => handleDateChange(addDaysToDateString(selectedDate, 1))}
              className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-[#1e2433] text-gray-700 dark:text-slate-300"
              title="Next Day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(getTodayDateString())}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-gray-100 dark:bg-[#1e2433] text-gray-700 dark:text-slate-200 hover:bg-blue-100 dark:hover:bg-blue-900/40"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => void fetchSnapshotForDate(selectedDate)}
              disabled={loadingMarket}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingMarket ? "animate-spin" : ""}`} />
              {loadingMarket ? "Fetching..." : "Fetch Data"}
            </button>
          </div>
        </div>

        {/* TOP ROW: (Nifty 50 + FII Futures & Options) | Last 60 Days FII Data */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Nifty 50 + FII Futures & Options stacked */}
          <div className="lg:col-span-5 min-w-0 flex flex-col gap-5">
            {/* Nifty 50 Daily Card */}
            <div className="min-w-0 bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      <Activity className="w-5 h-5 text-blue-500" />
                      Nifty 50 ({formatDisplayDate(selectedDate)})
                    </h2>
                    {niftyData?.source && (
                      <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                        Source: {niftyData.source}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingNifty((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 dark:border-[#4a6fa5] text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-[#1e2433]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editingNifty ? "Done" : "Edit"}
                  </button>
                </div>

                {editingNifty ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {(
                      [
                        { key: "open", label: "Open" },
                        { key: "high", label: "High" },
                        { key: "low", label: "Low" },
                        { key: "close", label: "Close" },
                        { key: "change", label: "Change (pts)" },
                        { key: "change_pct", label: "Change (%)" },
                      ] as const
                    ).map((f) => (
                      <div key={f.key}>
                        <label className="block text-gray-500 dark:text-slate-400 mb-1">{f.label}</label>
                        <input
                          type="number"
                          step="0.01"
                          value={niftyData?.[f.key] ?? ""}
                          onChange={(e) => updateManualNiftyField(f.key, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] text-gray-900 dark:text-white outline-none"
                        />
                      </div>
                    ))}
                  </div>
                ) : niftyData?.available ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500 dark:text-slate-400">Close / Spot</p>
                        <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                          {formatNumber(niftyData.close)}
                        </p>
                      </div>
                      {niftyData.change !== null && niftyData.change !== undefined && (
                        <div
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap ${
                            niftyData.change >= 0
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                          }`}
                        >
                          {niftyData.change >= 0 ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownRight className="w-4 h-4" />
                          )}
                          {niftyData.change >= 0 ? "+" : ""}
                          {formatNumber(niftyData.change)} ({niftyData.change >= 0 ? "+" : ""}
                          {formatNumber(niftyData.change_pct)}%)
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-2 border-t border-gray-100 dark:border-[#4a6fa5]/50">
                      <div>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Day Low</p>
                        <p className="text-base font-bold text-rose-600 dark:text-rose-400">
                          {formatNumber(niftyData.low)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Day High</p>
                        <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                          {formatNumber(niftyData.high)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Open</p>
                        <p className="text-base font-semibold text-gray-900 dark:text-white">
                          {formatNumber(niftyData.open)}
                        </p>
                      </div>
                    </div>

                    {niftyRangePercent !== null && (
                      <div>
                        <div className="flex justify-between text-[11px] text-gray-500 dark:text-slate-400 mb-1">
                          <span>Low: {formatNumber(niftyData.low)}</span>
                          <span>Range: {formatNumber(niftyData.range_points)} pts</span>
                          <span>High: {formatNumber(niftyData.high)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-gray-200 dark:bg-[#1e2433] relative overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500 rounded-full"
                            style={{ width: `${niftyRangePercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-300 dark:border-[#4a6fa5]/60 p-4 text-xs text-gray-500 dark:text-slate-400">
                    {loadingMarket
                      ? "Fetching Nifty 50 data..."
                      : niftyData?.message || "No Nifty data loaded for this date. Click Fetch Data or Edit to enter manually."}
                  </div>
                )}
              </div>

              {/* FII Futures & Options Card */}
              <div className="min-w-0 bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] space-y-4 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      <Layers className="w-5 h-5 text-indigo-500" />
                      FII Futures &amp; Options
                    </h2>
                    {fiiData?.source && (
                      <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                        Source: {fiiData.source}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingFii((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 dark:border-[#4a6fa5] text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-[#1e2433]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editingFii ? "Done" : "Edit"}
                  </button>
                </div>

                {editingFii ? (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        { key: "future_index_long", label: "Idx Fut Long / Buy" },
                        { key: "future_index_short", label: "Idx Fut Short / Sell" },
                        { key: "future_stock_long", label: "Stk Fut Long / Buy" },
                        { key: "future_stock_short", label: "Stk Fut Short / Sell" },
                        { key: "option_index_call_long", label: "Idx Opt Call Long / Buy" },
                        { key: "option_index_call_short", label: "Idx Opt Call Short / Sell" },
                        { key: "option_index_put_long", label: "Idx Opt Put Long" },
                        { key: "option_index_put_short", label: "Idx Opt Put Short" },
                      ] as const
                    ).map((f) => (
                      <div key={f.key}>
                        <label className="block text-gray-500 dark:text-slate-400 mb-1">{f.label}</label>
                        <input
                          type="number"
                          value={fiiData?.[f.key] ?? ""}
                          onChange={(e) => updateManualFiiField(f.key, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] text-gray-900 dark:text-white outline-none"
                        />
                      </div>
                    ))}
                  </div>
                ) : fiiData?.available ? (
                  <div className="space-y-3 text-xs">
                    {fiiData.cash_net !== null && fiiData.cash_net !== undefined && (
                      <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/60 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-gray-800 dark:text-slate-200">FII Cash Net</span>
                          <span
                            className={`text-base font-bold tabular-nums ${
                              fiiData.cash_net >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatCrores(fiiData.cash_net)}
                          </span>
                        </div>
                        {fiiData.cash_buy !== null && fiiData.cash_buy !== undefined && (
                          <p className="text-[11px] text-gray-500 dark:text-slate-400">
                            Buy: {formatCrores(fiiData.cash_buy)} &bull; Sell: {formatCrores(fiiData.cash_sell)}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      {(
                        [
                          {
                            title: "Index Futures",
                            netAmt: fiiData.future_index_net_amount,
                            buyAmt: fiiData.upstox_categories?.["NSE_FO|INDEX_FUTURES"]?.buy_amount,
                            sellAmt: fiiData.upstox_categories?.["NSE_FO|INDEX_FUTURES"]?.sell_amount,
                          },
                          {
                            title: "Index Options",
                            netAmt: fiiData.option_index_net_amount,
                            buyAmt: fiiData.upstox_categories?.["NSE_FO|INDEX_OPTIONS"]?.buy_amount,
                            sellAmt: fiiData.upstox_categories?.["NSE_FO|INDEX_OPTIONS"]?.sell_amount,
                          },
                          {
                            title: "Stock Futures",
                            netAmt: fiiData.future_stock_net_amount,
                            buyAmt: fiiData.upstox_categories?.["NSE_FO|STOCK_FUTURES"]?.buy_amount,
                            sellAmt: fiiData.upstox_categories?.["NSE_FO|STOCK_FUTURES"]?.sell_amount,
                          },
                          {
                            title: "Stock Options",
                            netAmt: fiiData.option_stock_net_amount,
                            buyAmt: fiiData.upstox_categories?.["NSE_FO|STOCK_OPTIONS"]?.buy_amount,
                            sellAmt: fiiData.upstox_categories?.["NSE_FO|STOCK_OPTIONS"]?.sell_amount,
                          },
                        ] as const
                      ).map((seg) => (
                        <div
                          key={seg.title}
                          className="p-3 rounded-xl bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5]/50"
                        >
                          <p className="text-gray-500 dark:text-slate-400 font-medium">{seg.title}</p>
                          <p
                            className={`text-base font-bold mt-0.5 tabular-nums ${
                              seg.netAmt === null || seg.netAmt === undefined
                                ? "text-gray-400"
                                : seg.netAmt >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatCrores(seg.netAmt)}
                          </p>
                          {seg.buyAmt !== null && seg.buyAmt !== undefined && (
                            <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1">
                              B: {formatCrores(seg.buyAmt)} &bull; S: {formatCrores(seg.sellAmt)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-300 dark:border-[#4a6fa5]/60 p-4 text-xs text-gray-500 dark:text-slate-400">
                    {loadingMarket
                      ? "Fetching FII Futures & Options data..."
                      : fiiData?.message || "No FII F&O data loaded for this date. Click Fetch Data or Edit to enter manually."}
                  </div>
                )}
              </div>
          </div>

          {/* Right Column: Last 60 Days FII Data Table (wider) */}
          <div className="lg:col-span-7 min-w-0 bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] flex flex-col space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-500" />
                  Last 60 Days FII Data
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                  {fiiHistorySource ? `${fiiHistorySource} • ` : ""}
                  Click any row to load date
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchFiiHistory(selectedDate)}
                disabled={loadingFiiHistory}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-gray-200 dark:border-[#4a6fa5] text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-[#1e2433] disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingFiiHistory ? "animate-spin" : ""}`} />
                {loadingFiiHistory ? "..." : "Refresh"}
              </button>
            </div>

            {loadingFiiHistory && fiiHistoryRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-500 dark:text-slate-400">
                Loading last 60 trading days of FII data...
              </div>
            ) : fiiHistoryRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 dark:border-[#4a6fa5]/60 p-5 text-center text-xs text-gray-500 dark:text-slate-400">
                No recent FII table data available right now. Ensure the backend is running or click Refresh.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[480px] overflow-y-auto flex-1">
                <table className="w-full text-left text-xs text-gray-600 dark:text-slate-300">
                  <thead className="text-[11px] uppercase bg-gray-50 dark:bg-[#2d3748] text-gray-700 dark:text-slate-300 sticky top-0 z-10">
                    <tr>
                      <th className="px-2.5 py-2 rounded-tl-lg">Date</th>
                      <th className="px-2.5 py-2 text-right">Nifty</th>
                      <th className="px-2.5 py-2 text-right">Cash Net</th>
                      <th className="px-2.5 py-2 text-right">Idx Fut</th>
                      <th className="px-2.5 py-2 text-right">Idx Opt</th>
                      <th className="px-2.5 py-2 text-right">Stk Fut</th>
                      <th className="px-2.5 py-2 text-right rounded-tr-lg">Stk Opt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fiiHistoryRows.map((row) => {
                      const isSelectedRow = row.date === selectedDate;
                      const renderCrCell = (val: number | null | undefined, bold = false) => (
                        <td
                          className={`px-2.5 py-2 text-right tabular-nums whitespace-nowrap ${
                            bold ? "font-bold" : "font-semibold"
                          } ${
                            val === null || val === undefined
                              ? "text-gray-400"
                              : val >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {formatCrores(val)}
                        </td>
                      );

                      return (
                        <tr
                          key={row.date}
                          onClick={() => handleDateChange(row.date)}
                          className={`cursor-pointer border-b dark:border-[#4a6fa5]/60 last:border-0 transition-colors ${
                            isSelectedRow
                              ? "bg-blue-50/80 dark:bg-blue-950/30"
                              : "hover:bg-gray-50 dark:hover:bg-[#2d3748]/50"
                          }`}
                        >
                          <td className="px-2.5 py-2 font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                            {formatDisplayDate(row.date)}
                          </td>
                          <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                            {row.nifty_close !== null && row.nifty_close !== undefined ? (
                              <div>
                                <span className="font-semibold text-gray-900 dark:text-white">
                                  {formatNumber(row.nifty_close)}
                                </span>
                                {row.nifty_change_pct !== null && row.nifty_change_pct !== undefined && (
                                  <span
                                    className={`block text-[10px] font-semibold ${
                                      row.nifty_change_pct >= 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-rose-600 dark:text-rose-400"
                                    }`}
                                  >
                                    {row.nifty_change_pct >= 0 ? "+" : ""}
                                    {formatNumber(row.nifty_change_pct)}%
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-gray-400">–</span>
                            )}
                          </td>
                          {renderCrCell(row.cash_net, true)}
                          {renderCrCell(row.future_index_net_amount, true)}
                          {renderCrCell(row.option_index_net_amount, true)}
                          {renderCrCell(row.future_stock_net_amount)}
                          {renderCrCell(row.option_stock_net_amount)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM ROW: Saved Analysis Sidebar + Simple Graph Analysis Notes */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Sidebar: Saved Notes History */}
          <div className="lg:col-span-4 bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] flex flex-col max-h-[460px]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-500" />
                Saved Analysis ({savedNotes.length})
              </h2>
            </div>

            {/* Search & Bias Filter */}
            <div className="space-y-2.5 mb-4">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search notes, date, levels, tags..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["All", ...BIAS_OPTIONS] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBiasFilter(b)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      biasFilter === b
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-gray-50 dark:bg-[#1e2433] text-gray-600 dark:text-slate-300 border-gray-200 dark:border-[#4a6fa5]/60"
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {filteredNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 dark:border-[#4a6fa5]/70 p-6 text-center text-sm text-gray-500 dark:text-slate-400">
                  {savedNotes.length === 0
                    ? "No saved notes yet. Write your chart analysis on the right and click Save Note."
                    : "No notes match your search/filter."}
                </div>
              ) : (
                filteredNotes.map((item) => {
                  const isActive = item.date === selectedDate;
                  const chg = item.nifty?.change;
                  const chgPct = item.nifty?.change_pct;
                  return (
                    <div
                      key={item.date}
                      onClick={() => loadDateIntoEditor(item.date, savedNotes)}
                      className={`cursor-pointer p-4 rounded-xl border transition-all ${
                        isActive
                          ? "bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 dark:border-blue-400"
                          : "bg-gray-50/80 dark:bg-[#1e2433] border-gray-200 dark:border-[#4a6fa5]/60 hover:border-blue-400"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-gray-900 dark:text-white">
                            {formatDisplayDate(item.date)}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getBiasBadgeClasses(
                                item.bias
                              )}`}
                            >
                              {item.bias}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-200/70 dark:bg-[#252d3d] text-gray-700 dark:text-slate-300 font-medium">
                              {item.timeframe}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteNote(item.date);
                          }}
                          title="Delete note"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {item.nifty?.available && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="font-semibold text-gray-800 dark:text-slate-200">
                            Nifty: {formatNumber(item.nifty.close)}
                          </span>
                          {chg !== null && chg !== undefined && (
                            <span
                              className={`font-semibold ${
                                chg >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {chg >= 0 ? "+" : ""}
                              {formatNumber(chg)} ({chg >= 0 ? "+" : ""}
                              {formatNumber(chgPct)}%)
                            </span>
                          )}
                          <span className="text-gray-500 dark:text-slate-400">
                            L: {formatNumber(item.nifty.low, 0)} / H: {formatNumber(item.nifty.high, 0)}
                          </span>
                        </div>
                      )}

                      {item.fii?.available && (
                        <div className="mt-1 text-[11px] text-gray-600 dark:text-slate-400">
                          FII Idx Fut:{" "}
                          <span
                            className={`font-semibold ${
                              (item.fii.future_index_net_amount || 0) >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatCrores(item.fii.future_index_net_amount)}
                          </span>
                        </div>
                      )}

                      {item.notes && (
                        <p className="mt-2 text-xs text-gray-600 dark:text-slate-300 line-clamp-2 whitespace-pre-line">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Main Area: Simple Graph Analysis Notes Editor */}
          <div className="lg:col-span-8 flex flex-col">
            <div className="bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-blue-500" />
                    Graph Analysis — {formatDisplayDate(selectedDate)}
                  </h2>

                  <div className="flex flex-wrap gap-1.5">
                    {BIAS_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setBias(option)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                          bias === option
                            ? getBiasBadgeClasses(option) + " ring-1 ring-blue-500/40"
                            : "bg-gray-50 dark:bg-[#1e2433] text-gray-600 dark:text-slate-300 border-gray-200 dark:border-[#4a6fa5]/60"
                        }`}
                      >
                        {option === "Bullish" && <TrendingUp className="w-3 h-3" />}
                        {option === "Bearish" && <TrendingDown className="w-3 h-3" />}
                        {option}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Key Levels (Compact) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={supportLevels}
                    onChange={(e) => setSupportLevels(e.target.value)}
                    placeholder="Support levels (e.g. 24,150 / 24,020)"
                    className="w-full px-3.5 py-2 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={resistanceLevels}
                    onChange={(e) => setResistanceLevels(e.target.value)}
                    placeholder="Resistance levels (e.g. 24,480 / 24,600)"
                    className="w-full px-3.5 py-2 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 dark:text-white"
                  />
                </div>

                {/* Main Notes Textarea */}
                <textarea
                  rows={7}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Write your graph analysis for this date: trend, breakout/reversal zones, FII flow, and key takeaways..."
                  className="w-full px-4 py-3 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 dark:text-white leading-relaxed"
                />
              </div>

              {/* Save Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  {saveMessage && (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{saveMessage}</span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleSaveNote()}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Save className="w-4 h-4" />
                  {saving ? "Saving..." : "Save Note"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
