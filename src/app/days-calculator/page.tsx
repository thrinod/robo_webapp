"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  CalendarDays,
  Briefcase,
  Clock,
  CalendarCheck,
  BookmarkPlus,
  Trash2,
  Plus,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  CalendarX2,
} from "lucide-react";
import {
  DEFAULT_WEEKEND_DAYS,
  HolidayItem,
  SavedCountdown,
  WEEKDAY_NAMES,
  addDaysToDateString,
  calculatePendingDays,
  formatDisplayDate,
  getMonthCalendarCells,
  getPresetEndDate,
  getTodayDateString,
  parseDateParts,
} from "@/lib/date-countdown";

const STORAGE_CONFIG_KEY = "robotrader_days_calc_config";
const STORAGE_SAVED_KEY = "robotrader_days_calc_saved";

interface StoredConfig {
  endDate: string;
  includeToday: boolean;
  weekendDays: number[];
  holidays: HolidayItem[];
}

export default function DaysCalculatorPage() {
  const [mounted, setMounted] = useState(false);
  const [todayDate, setTodayDate] = useState<string>("");

  // Core inputs (persisted to localStorage)
  const [endDate, setEndDate] = useState<string>("");
  const [includeToday, setIncludeToday] = useState<boolean>(false);
  const [weekendDays, setWeekendDays] = useState<number[]>(DEFAULT_WEEKEND_DAYS);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);

  // Saved target dates list
  const [savedCountdowns, setSavedCountdowns] = useState<SavedCountdown[]>([]);
  const [targetLabel, setTargetLabel] = useState<string>("");
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Holiday input form
  const [newHolidayDate, setNewHolidayDate] = useState<string>("");
  const [newHolidayLabel, setNewHolidayLabel] = useState<string>("");

  // Interactive calendar month view
  const [calendarYear, setCalendarYear] = useState<number>(2026);
  const [calendarMonth, setCalendarMonth] = useState<number>(1);

  // Load persisted state on mount and keep today's date synced
  useEffect(() => {
    const liveToday = getTodayDateString();
    setTodayDate(liveToday);
    let initialEndDate = addDaysToDateString(liveToday, 30);

    try {
      const rawConfig = localStorage.getItem(STORAGE_CONFIG_KEY);
      if (rawConfig) {
        const parsed = JSON.parse(rawConfig) as Partial<StoredConfig>;
        if (typeof parsed.endDate === "string" && parseDateParts(parsed.endDate)) {
          initialEndDate = parsed.endDate;
        }
        if (typeof parsed.includeToday === "boolean") {
          setIncludeToday(parsed.includeToday);
        }
        if (Array.isArray(parsed.weekendDays)) {
          setWeekendDays(
            parsed.weekendDays.filter((d): d is number => typeof d === "number" && d >= 0 && d <= 6)
          );
        }
        if (Array.isArray(parsed.holidays)) {
          setHolidays(
            parsed.holidays.filter(
              (h): h is HolidayItem =>
                Boolean(h) &&
                typeof h.date === "string" &&
                parseDateParts(h.date) !== null &&
                typeof h.label === "string"
            )
          );
        }
      }

      const rawSaved = localStorage.getItem(STORAGE_SAVED_KEY);
      if (rawSaved) {
        const parsedSaved = JSON.parse(rawSaved);
        if (Array.isArray(parsedSaved)) {
          setSavedCountdowns(
            parsedSaved.filter(
              (item): item is SavedCountdown =>
                Boolean(item) &&
                typeof item.id === "string" &&
                typeof item.label === "string" &&
                typeof item.endDate === "string" &&
                parseDateParts(item.endDate) !== null
            )
          );
        }
      }
    } catch (err) {
      console.error("Failed to load saved days calculator state:", err);
    }

    setEndDate(initialEndDate);
    const todayParts = parseDateParts(liveToday);
    if (todayParts) {
      setCalendarYear(todayParts.year);
      setCalendarMonth(todayParts.month);
    }

    setMounted(true);

    // Keep current date accurate across midnight or tab focus
    const syncToday = () => {
      const latest = getTodayDateString();
      setTodayDate((prev) => (prev === latest ? prev : latest));
    };
    const interval = setInterval(syncToday, 60_000);
    window.addEventListener("focus", syncToday);
    document.addEventListener("visibilitychange", syncToday);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", syncToday);
      document.removeEventListener("visibilitychange", syncToday);
    };
  }, []);

  // Persist active config whenever it changes (after initial load)
  useEffect(() => {
    if (!mounted) return;
    try {
      const config: StoredConfig = {
        endDate,
        includeToday,
        weekendDays,
        holidays,
      };
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
    } catch (err) {
      console.error("Failed to save days calculator config:", err);
    }
  }, [mounted, endDate, includeToday, weekendDays, holidays]);

  // Persist saved countdowns whenever the list changes (after initial load)
  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedCountdowns));
    } catch (err) {
      console.error("Failed to save countdowns list:", err);
    }
  }, [mounted, savedCountdowns]);

  const holidayDateSet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);
  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidays) {
      map.set(h.date, h.label);
    }
    return map;
  }, [holidays]);
  const holidayDatesList = useMemo(() => holidays.map((h) => h.date), [holidays]);

  const result = useMemo(
    () =>
      calculatePendingDays({
        startDate: todayDate,
        endDate,
        includeToday,
        weekendDays,
        holidayDates: holidayDatesList,
      }),
    [todayDate, endDate, includeToday, weekendDays, holidayDatesList]
  );

  // Compute live countdowns for all saved target dates from todayDate
  const savedCountdownResults = useMemo(() => {
    return savedCountdowns
      .map((item) => ({
        item,
        stats: calculatePendingDays({
          startDate: todayDate,
          endDate: item.endDate,
          includeToday,
          weekendDays,
          holidayDates: holidayDatesList,
        }),
      }))
      .sort((a, b) => a.item.endDate.localeCompare(b.item.endDate));
  }, [savedCountdowns, todayDate, includeToday, weekendDays, holidayDatesList]);

  const calendarCells = useMemo(
    () => getMonthCalendarCells(calendarYear, calendarMonth),
    [calendarYear, calendarMonth]
  );

  const calendarMonthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(calendarYear, calendarMonth - 1, 1));
    return new Intl.DateTimeFormat("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(dt);
  }, [calendarYear, calendarMonth]);

  const toggleWeekendDay = (dayIndex: number) => {
    setWeekendDays((prev) =>
      prev.includes(dayIndex) ? prev.filter((d) => d !== dayIndex) : [...prev, dayIndex].sort()
    );
  };

  const handleSelectEndDate = (nextDate: string) => {
    setEndDate(nextDate);
    const parts = parseDateParts(nextDate);
    if (parts) {
      setCalendarYear(parts.year);
      setCalendarMonth(parts.month);
    }
  };

  const handleSaveTargetDate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!parseDateParts(endDate)) return;

    const cleanLabel = targetLabel.trim() || `Target: ${formatDisplayDate(endDate)}`;

    // Avoid exact duplicate of same label & date; update existing if same date + label
    const existingIndex = savedCountdowns.findIndex(
      (c) => c.endDate === endDate && c.label.toLowerCase() === cleanLabel.toLowerCase()
    );

    if (existingIndex >= 0) {
      setSaveFeedback("Already saved in your countdown list.");
      setTimeout(() => setSaveFeedback(null), 2500);
      return;
    }

    const newEntry: SavedCountdown = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: cleanLabel,
      endDate,
      createdAt: new Date().toISOString(),
    };

    setSavedCountdowns((prev) => [...prev, newEntry]);
    setTargetLabel("");
    setSaveFeedback("Saved! Countdown will auto-update every day you open this page.");
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedCountdowns((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parseDateParts(newHolidayDate)) return;

    const cleanLabel = newHolidayLabel.trim() || "Holiday";
    setHolidays((prev) => {
      const filtered = prev.filter((h) => h.date !== newHolidayDate);
      return [...filtered, { date: newHolidayDate, label: cleanLabel }].sort((a, b) =>
        a.date.localeCompare(b.date)
      );
    });
    setNewHolidayDate("");
    setNewHolidayLabel("");
  };

  const handleRemoveHoliday = (date: string) => {
    setHolidays((prev) => prev.filter((h) => h.date !== date));
  };

  const handlePrevMonth = () => {
    if (calendarMonth === 1) {
      setCalendarMonth(12);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 12) {
      setCalendarMonth(1);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const jumpCalendarToToday = () => {
    const parts = parseDateParts(todayDate);
    if (parts) {
      setCalendarYear(parts.year);
      setCalendarMonth(parts.month);
    }
  };

  const weekendSet = useMemo(() => new Set(weekendDays), [weekendDays]);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#1e2433] p-4 sm:p-6 lg:p-8 rounded-2xl">
        <div className="max-w-7xl mx-auto animate-pulse space-y-6">
          <div className="h-10 w-80 bg-gray-200 dark:bg-[#252d3d] rounded-lg" />
          <div className="h-36 bg-gray-200 dark:bg-[#252d3d] rounded-2xl" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="h-96 bg-gray-200 dark:bg-[#252d3d] rounded-2xl" />
            <div className="lg:col-span-2 h-96 bg-gray-200 dark:bg-[#252d3d] rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#1e2433] p-4 sm:p-6 lg:p-8 transition-colors duration-200 rounded-2xl">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <CalendarDays className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              Working Days &amp; Countdown Calculator
            </h1>
            <p className="mt-2 text-gray-600 dark:text-slate-400">
              Calculate working days and total calendar days pending from today to any end date. Your entered and saved dates persist automatically.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#252d3d] border border-gray-200 dark:border-[#4a6fa5] shadow-sm self-start sm:self-auto">
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="text-xs font-medium text-gray-500 dark:text-slate-400">Current Date:</span>
            <span className="text-sm font-semibold text-gray-900 dark:text-white">
              {formatDisplayDate(todayDate)}
            </span>
          </div>
        </div>

        {/* Saved Countdowns Banner / Tracker */}
        <div className="bg-white dark:bg-[#252d3d] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <BookmarkPlus className="w-5 h-5 text-blue-500" />
              Saved Target Dates ({savedCountdownResults.length})
            </h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Automatically counts down from today every time you open this page.
            </p>
          </div>

          {savedCountdownResults.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 dark:border-[#4a6fa5]/70 p-5 text-center text-sm text-gray-500 dark:text-slate-400">
              No saved target dates yet. Pick an end date below and click{" "}
              <span className="font-semibold text-gray-700 dark:text-slate-200">Save to Countdown</span>{" "}
              to track multiple deadlines here. (Your active end date is also auto-saved.)
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {savedCountdownResults.map(({ item, stats }) => {
                const isActive = item.endDate === endDate;
                return (
                  <div
                    key={item.id}
                    onClick={() => handleSelectEndDate(item.endDate)}
                    className={`group cursor-pointer rounded-xl p-4 border transition-all ${
                      isActive
                        ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-400"
                        : "border-gray-200 dark:border-[#4a6fa5] bg-gray-50/70 dark:bg-[#1e2433] hover:border-blue-400"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 dark:text-white truncate">
                          {item.label}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                          End Date: {formatDisplayDate(item.endDate)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSaved(item.id);
                        }}
                        title="Remove saved countdown"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-3 pt-3 border-t border-gray-200 dark:border-[#4a6fa5]/50 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Working Days</p>
                        <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                          {stats.workingDaysPending}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Total Days</p>
                        <p className="text-xl font-bold text-blue-600 dark:text-blue-400">
                          {stats.totalDaysPending}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Weeks</p>
                        <p className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                          {stats.weeks}w {stats.remainingDays}d
                        </p>
                      </div>
                      <div className="text-right">
                        {stats.isPast ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
                            {stats.daysOverdue}d ago
                          </span>
                        ) : stats.isToday ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                            Due Today
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                            Active
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Main Grid: Controls on Left, Results & Breakdown on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel: Inputs & Configuration */}
          <div className="lg:col-span-1 space-y-6">
            {/* Target End Date Card */}
            <div className="bg-white dark:bg-[#252d3d] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] space-y-5">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-blue-500" />
                Target End Date
              </h2>

              {/* End Date Picker */}
              <div>
                <label
                  htmlFor="end-date-input"
                  className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2"
                >
                  End Date (Auto-saved)
                </label>
                <input
                  id="end-date-input"
                  type="date"
                  value={endDate}
                  onChange={(e) => handleSelectEndDate(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none text-gray-900 dark:text-white font-medium"
                />
                {result.isValid && (
                  <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
                    Selected: <span className="font-medium text-gray-700 dark:text-slate-200">{formatDisplayDate(endDate)}</span>
                  </p>
                )}
              </div>

              {/* Quick Presets */}
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">
                  Quick Presets
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { key: "7d", label: "+7 Days" },
                      { key: "14d", label: "+14 Days" },
                      { key: "30d", label: "+30 Days" },
                      { key: "90d", label: "+90 Days" },
                      { key: "eom", label: "End of Month" },
                      { key: "eoq", label: "End of Quarter" },
                      { key: "eoy", label: "End of Year" },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => handleSelectEndDate(getPresetEndDate(preset.key, todayDate))}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-gray-100 hover:bg-blue-100 text-gray-700 hover:text-blue-700 dark:bg-[#1e2433] dark:hover:bg-blue-900/40 dark:text-slate-300 dark:hover:text-blue-300 border border-gray-200 dark:border-[#4a6fa5] transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Save to Countdowns Form */}
              <form onSubmit={handleSaveTargetDate} className="pt-4 border-t border-gray-200 dark:border-[#4a6fa5]/60 space-y-3">
                <label
                  htmlFor="target-label-input"
                  className="block text-sm font-medium text-gray-700 dark:text-slate-300"
                >
                  Save to Countdown List
                </label>
                <div className="flex gap-2">
                  <input
                    id="target-label-input"
                    type="text"
                    value={targetLabel}
                    onChange={(e) => setTargetLabel(e.target.value)}
                    placeholder="Label (e.g. Monthly Expiry)"
                    className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-gray-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={!parseDateParts(endDate)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors shrink-0"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    Save
                  </button>
                </div>
                {saveFeedback && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {saveFeedback}
                  </p>
                )}
              </form>

              {/* Include Today Toggle */}
              <div className="pt-4 border-t border-gray-200 dark:border-[#4a6fa5]/60">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeToday}
                    onChange={(e) => setIncludeToday(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <span className="block text-sm font-medium text-gray-900 dark:text-white">
                      Include today in pending count
                    </span>
                    <span className="block text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                      {includeToday
                        ? "Counts from today through the end date (inclusive)."
                        : "Counts days starting tomorrow through the end date."}
                    </span>
                  </div>
                </label>
              </div>

              {/* Weekend Days Selector */}
              <div className="pt-4 border-t border-gray-200 dark:border-[#4a6fa5]/60">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700 dark:text-slate-300">
                    Weekend / Non-Working Days
                  </span>
                  <button
                    type="button"
                    onClick={() => setWeekendDays(DEFAULT_WEEKEND_DAYS)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Sat-Sun
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_NAMES.map((day) => {
                    const isWeekend = weekendSet.has(day.dayIndex);
                    return (
                      <button
                        key={day.dayIndex}
                        type="button"
                        onClick={() => toggleWeekendDay(day.dayIndex)}
                        className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          isWeekend
                            ? "bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-900/40 dark:border-amber-600 dark:text-amber-300"
                            : "bg-gray-50 border-gray-200 text-gray-700 dark:bg-[#1e2433] dark:border-[#4a6fa5] dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-[#2d3748]"
                        }`}
                        title={isWeekend ? `${day.fullName} (Non-working)` : `${day.fullName} (Working)`}
                      >
                        {day.shortName}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
                  Highlighted days are excluded from working days.
                </p>
              </div>
            </div>

            {/* Holidays Exclusion Card */}
            <div className="bg-white dark:bg-[#252d3d] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <CalendarX2 className="w-5 h-5 text-rose-500" />
                  Custom Holidays ({holidays.length})
                </h2>
                {holidays.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHolidays([])}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <form onSubmit={handleAddHoliday} className="space-y-2.5">
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHolidayLabel}
                    onChange={(e) => setNewHolidayLabel(e.target.value)}
                    placeholder="Holiday name (e.g. Christmas)"
                    className="flex-1 min-w-0 px-3 py-2 text-sm bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5] rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={!parseDateParts(newHolidayDate)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
              </form>

              {holidays.length > 0 && (
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {holidays.map((h) => (
                    <div
                      key={h.date}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#1e2433] border border-gray-200 dark:border-[#4a6fa5]/60 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 dark:text-white truncate">{h.label}</p>
                        <p className="text-xs text-gray-500 dark:text-slate-400">{formatDisplayDate(h.date)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveHoliday(h.date)}
                        className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                        title="Remove holiday"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: KPIs, Calendar Preview, Weekday Breakdown */}
          <div className="lg:col-span-2 space-y-6">
            {/* Status Banner if Past or Today */}
            {result.isValid && result.isPast && (
              <div className="flex items-center gap-3 p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <div className="text-sm">
                  The selected end date (<span className="font-semibold">{formatDisplayDate(endDate)}</span>) was{" "}
                  <span className="font-bold">{result.daysOverdue}</span> calendar{" "}
                  {result.daysOverdue === 1 ? "day" : "days"} ago. Pending days are 0.
                </div>
              </div>
            )}

            {result.isValid && result.isToday && !includeToday && (
              <div className="flex items-center gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-200">
                <Sparkles className="w-5 h-5 shrink-0" />
                <div className="text-sm">
                  The selected end date is <span className="font-semibold">Today</span>. Pending days after today are 0 (enable{" "}
                  <span className="font-semibold">&ldquo;Include today in pending count&rdquo;</span> to count today).
                </div>
              </div>
            )}

            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] flex flex-col justify-center">
                <p className="text-sm text-gray-500 dark:text-slate-400 font-medium mb-1 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-emerald-500" />
                  Working Days Pending
                </p>
                <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {result.workingDaysPending}
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                  {result.workingPercent}% of pending &bull;{" "}
                  {(result.workingDaysPending / Math.max(1, 7 - weekendDays.length)).toFixed(1)} work wks
                </p>
              </div>

              <div className="bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] flex flex-col justify-center">
                <p className="text-sm text-gray-500 dark:text-slate-400 font-medium mb-1 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-blue-500" />
                  Total Days Pending
                </p>
                <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {result.totalDaysPending}
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                  {result.weeks} {result.weeks === 1 ? "week" : "weeks"}, {result.remainingDays}{" "}
                  {result.remainingDays === 1 ? "day" : "days"} ({(result.totalDaysPending / 7).toFixed(1)} wks)
                </p>
              </div>

              <div className="bg-white dark:bg-[#252d3d] p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5] flex flex-col justify-center">
                <p className="text-sm text-gray-500 dark:text-slate-400 font-medium mb-1">
                  Non-Working Days
                </p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">
                  {result.nonWorkingDaysCount}
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                  {result.weekendDaysCount} weekends &bull; {result.holidayWeekdayCount} holidays
                </p>
              </div>

              <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-5 rounded-2xl shadow-sm flex flex-col justify-center text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 p-3 opacity-20">
                  <Clock className="w-14 h-14" />
                </div>
                <p className="text-sm text-blue-100 font-medium mb-1 relative z-10">Counted Range</p>
                <p className="text-sm font-bold relative z-10 leading-snug">
                  {result.countedFromDate
                    ? `${formatDisplayDate(result.countedFromDate)}`
                    : "No pending range"}
                </p>
                <p className="text-xs text-blue-100 mt-1 relative z-10">
                  {result.countedFromDate ? `to ${formatDisplayDate(result.endDate)}` : "End date reached or passed"}
                </p>
              </div>
            </div>

            {/* Interactive Monthly Calendar Preview */}
            <div className="bg-white dark:bg-[#252d3d] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5]">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Calendar Preview
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Click any date to set it as your End Date.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={jumpCalendarToToday}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-200 dark:border-[#4a6fa5] text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-[#1e2433]"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-[#4a6fa5] text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-[#1e2433]"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="min-w-[140px] text-center text-sm font-semibold text-gray-900 dark:text-white">
                    {calendarMonthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-[#4a6fa5] text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-[#1e2433]"
                    aria-label="Next month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-gray-500 dark:text-slate-400 mb-2">
                {WEEKDAY_NAMES.map((w) => (
                  <div key={w.dayIndex} className="py-1">
                    {w.shortName}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell.date || cell.dayNumber === null) {
                    return <div key={`empty-${idx}`} className="h-11 rounded-lg" />;
                  }

                  const isTodayCell = cell.date === todayDate;
                  const isEndCell = cell.date === endDate;
                  const isHoliday = holidayDateSet.has(cell.date);
                  const isWeekend = weekendSet.has(cell.dow);
                  const inCountedRange =
                    result.countedFromDate !== null &&
                    cell.date >= result.countedFromDate &&
                    cell.date <= result.endDate;

                  let cellClasses =
                    "h-11 rounded-xl flex flex-col items-center justify-center text-sm font-medium border transition-all relative cursor-pointer ";

                  if (isEndCell) {
                    cellClasses +=
                      "bg-blue-600 text-white border-blue-600 shadow-sm font-bold";
                  } else if (isTodayCell) {
                    cellClasses +=
                      "bg-indigo-100 text-indigo-800 border-indigo-400 dark:bg-indigo-900/50 dark:text-indigo-200 dark:border-indigo-400 font-bold";
                  } else if (inCountedRange && isHoliday) {
                    cellClasses +=
                      "bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700";
                  } else if (inCountedRange && isWeekend) {
                    cellClasses +=
                      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/25 dark:text-amber-300 dark:border-amber-700/60";
                  } else if (inCountedRange) {
                    cellClasses +=
                      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700/60";
                  } else if (isHoliday) {
                    cellClasses +=
                      "bg-rose-50/60 text-rose-500 border-gray-200 dark:bg-[#1e2433] dark:text-rose-400 dark:border-[#4a6fa5]/40";
                  } else if (isWeekend) {
                    cellClasses +=
                      "bg-gray-100/80 text-gray-400 border-gray-200 dark:bg-[#1e2433]/60 dark:text-slate-500 dark:border-[#4a6fa5]/40";
                  } else {
                    cellClasses +=
                      "bg-white text-gray-700 border-gray-200 hover:border-blue-400 dark:bg-[#1e2433] dark:text-slate-300 dark:border-[#4a6fa5]/60";
                  }

                  const titleParts: string[] = [formatDisplayDate(cell.date)];
                  if (isTodayCell) titleParts.push("Today");
                  if (isEndCell) titleParts.push("End Date");
                  if (isHoliday) titleParts.push(`Holiday: ${holidayMap.get(cell.date)}`);
                  else if (isWeekend) titleParts.push("Weekend");
                  else if (inCountedRange) titleParts.push("Working Day (Pending)");

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => handleSelectEndDate(cell.date!)}
                      title={titleParts.join(" • ")}
                      className={cellClasses}
                    >
                      <span>{cell.dayNumber}</span>
                      {(isTodayCell || isEndCell || isHoliday) && (
                        <span className="text-[9px] leading-none uppercase tracking-tight">
                          {isEndCell ? "End" : isTodayCell ? "Today" : "Hol"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-[#4a6fa5]/50 flex flex-wrap gap-4 text-xs text-gray-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-indigo-400 inline-block" /> Today
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-blue-600 inline-block" /> End Date
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-400 inline-block" /> Working Day (Pending)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-300 inline-block" /> Weekend
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-rose-400 inline-block" /> Holiday
                </span>
              </div>
            </div>

            {/* Day-of-Week Breakdown Table */}
            <div className="bg-white dark:bg-[#252d3d] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-[#4a6fa5]">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Day-of-Week Breakdown
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-gray-600 dark:text-slate-400">
                  <thead className="text-xs uppercase bg-gray-50 dark:bg-[#2d3748] text-gray-700 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 rounded-tl-lg">Day</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Total Days</th>
                      <th className="px-4 py-3 text-right">Holidays</th>
                      <th className="px-4 py-3 text-right rounded-tr-lg">Working Days</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.dayOfWeekBreakdown.map((row) => (
                      <tr
                        key={row.dayIndex}
                        className="border-b dark:border-[#4a6fa5]/60 last:border-0 hover:bg-gray-50 dark:hover:bg-[#2d3748]/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-white">
                          {row.fullName}
                        </td>
                        <td className="px-4 py-3">
                          {row.isWeekend ? (
                            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                              Weekend
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                              Workday
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-gray-900 dark:text-white">
                          {row.totalCount}
                        </td>
                        <td className="px-4 py-3 text-right text-rose-600 dark:text-rose-400">
                          {row.holidayCount > 0 ? row.holidayCount : "–"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {row.workingCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-50 dark:bg-[#2d3748]/40 font-semibold text-gray-900 dark:text-white">
                      <td className="px-4 py-3 rounded-bl-lg" colSpan={2}>
                        Total Pending
                      </td>
                      <td className="px-4 py-3 text-right text-blue-600 dark:text-blue-400">
                        {result.totalDaysPending} ({result.weeks}w {result.remainingDays}d)
                      </td>
                      <td className="px-4 py-3 text-right text-rose-600 dark:text-rose-400">
                        {result.holidaysInRangeCount}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-600 dark:text-emerald-400 rounded-br-lg">
                        {result.workingDaysPending}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
