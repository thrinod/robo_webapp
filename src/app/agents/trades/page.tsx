"use client";

import React from "react";
import TradesAnalyticsView from "../TradesAnalyticsView";
import Link from "next/link";
import { Terminal, ArrowLeft } from "lucide-react";

export default function AgentTradesPage() {
  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-7xl">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <Link
          href="/agents"
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Agent Command Center</span>
        </Link>
        <Link
          href="/agents"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800"
        >
          <Terminal className="w-3 h-3" />
          <span>Live AI Decision Stream</span>
        </Link>
      </div>

      <TradesAnalyticsView initialStartingCapital={50000} />
    </div>
  );
}
