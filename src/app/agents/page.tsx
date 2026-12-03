"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import TradesAnalyticsView from "./TradesAnalyticsView";
import ModelTrainingHub from "./ModelTrainingHub";
import { 
  RefreshCw, Activity, MessageSquare, Terminal, Play, StopCircle, 
  Zap, BarChart3, LayoutDashboard, Trash2, Filter, ShieldCheck, 
  TrendingUp, IndianRupee, Cpu, Sparkles, CheckCircle2, AlertTriangle, ArrowUpRight,
  Sliders, Layers, Crosshair, Send, Brain, Database, Target
} from "lucide-react";

interface AgentLog {
  timestamp: string;
  agent: string;
  action: string;
  message: string;
  data: Record<string, any>;
  state?: string;
}

interface MultiChartAnalysis {
  index_key: string;
  expiry: string;
  spot_price: number;
  atm_strike: number;
  strike_step: number;
  charts: Record<string, any>;
  combined_insights: string[];
}

interface ExecutedTrade {
  trade_id: string;
  timestamp: string;
  mode: string;
  broker: string;
  symbol: string;
  trading_symbol: string;
  action: string;
  lots: number;
  quantity: number;
  entry_price: number;
  target: number;
  stop_loss: number;
  capital_used: number;
  status: string;
  summary: string;
}

interface RLStatus {
  symbol: string;
  is_trained: boolean;
  total_trades: number;
  successes: number;
  failures: number;
  win_rate: number;
  lessons: string[];
}

export default function AgentLogsPage() {
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [agentStates, setAgentStates] = useState<Record<string, string>>({
    RLAgent: "Idle",
    AnalysisAgent: "Idle",
    TradingAgent: "Idle",
    CriticAgent: "Idle",
    Coordinator: "Idle"
  });
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [analysisStatus, setAnalysisStatus] = useState<'idle' | 'running' | 'completed' | 'error' | 'stopped'>('idle');
  const [multiChartResults, setMultiChartResults] = useState<MultiChartAnalysis | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState<string>('');
  const [agentFilter, setAgentFilter] = useState<string>("ALL");
  const [activeTab, setActiveTabState] = useState<'trades' | 'agents' | 'training'>('agents');
  
  const setActiveTab = (tab: 'trades' | 'agents' | 'training') => {
    setActiveTabState(tab);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("ai_agents_active_tab", tab);
      } catch (e) {}
    }
  };
  
  // User Autonomous Trading Inputs
  const [selectedIndex, setSelectedIndex] = useState("NSE_INDEX|Nifty 50");
  const [aiIndexMode, setAiIndexMode] = useState<"NIFTY" | "SENSEX">("NIFTY");
  const [amount, setAmount] = useState<number>(20000);
  const [selectedBroker, setSelectedBroker] = useState("upstox");
  const [tradingMode, setTradingMode] = useState<"mock" | "real">("mock");
  
  // RL & Trade Data
  const [recentTrades, setRecentTrades] = useState<ExecutedTrade[]>([]);
  const [rlStatus, setRlStatus] = useState<RLStatus | null>(null);
  const [isTrainingRL, setIsTrainingRL] = useState(false);

  const getBaseUrl = () => {
    if (typeof window !== 'undefined') {
      return `http://${window.location.hostname}:8001`;
    }
    return "http://localhost:8001";
  };

  const updateAiIndexConfig = async (mode: "NIFTY" | "SENSEX") => {
    setAiIndexMode(mode);
    const key = mode === "SENSEX" ? "BSE_INDEX|SENSEX" : "NSE_INDEX|Nifty 50";
    setSelectedIndex(key);
    if (typeof window !== "undefined") {
      localStorage.setItem("robotrader_ai_index_mode", mode);
    }
    try {
      await fetch(`${getBaseUrl()}/api/trading/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index_mode: mode })
      });
    } catch (e) {
      console.error("Failed to update index config on backend:", e);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("robotrader_ai_index_mode");
      if (saved === "SENSEX" || saved === "NIFTY") {
        setAiIndexMode(saved);
        setSelectedIndex(saved === "SENSEX" ? "BSE_INDEX|SENSEX" : "NSE_INDEX|Nifty 50");
      }
      const savedTab = localStorage.getItem("ai_agents_active_tab");
      if (savedTab === "agents" || savedTab === "trades") {
        setActiveTabState(savedTab);
      }
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      if (tabParam === "agents" || tabParam === "trades") {
        setActiveTabState(tabParam);
      }
    }
  }, []);

  const fetchRLStatus = async () => {
    try {
      const sym = selectedIndex.replace("NSE_INDEX|", "").trim();
      const res = await fetch(`${getBaseUrl()}/api/rl/status?symbol=${sym}`);
      if (res.ok) {
        const data = await res.json();
        if (data.rl_status) {
          setRlStatus(data.rl_status);
        }
      }
    } catch (e) {}
  };

  const fetchActiveTrades = async () => {
    try {
      const res = await fetch(`${getBaseUrl()}/api/trades/active`);
      if (res.ok) {
        const data = await res.json();
        if (data.trades) {
          setRecentTrades(data.trades);
        }
      }
    } catch (e) {}
  };

  const handleTrainRL = async () => {
    setIsTrainingRL(true);
    setAnalysisProgress('Running RL mock trade simulation on live broker candles...');
    try {
      const sym = selectedIndex.replace("NSE_INDEX|", "").trim();
      const res = await fetch(`${getBaseUrl()}/api/rl/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: sym, broker: selectedBroker })
      });
      if (res.ok) {
        const data = await res.json();
        fetchRLStatus();
        fetchLogs();
        setAnalysisProgress(`RL self-training complete! Policy cache updated with ${data.training?.simulated_trades || 5} mock trades.`);
      }
    } catch (e) {
      console.error("Error training RL:", e);
    } finally {
      setIsTrainingRL(false);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch(`${getBaseUrl()}/api/logs`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.logs) {
          setLogs([...data.logs].reverse());
        }
        if (data && data.agent_states) {
          setAgentStates(data.agent_states);
        }
        if (data && data.recent_trades) {
          setRecentTrades(data.recent_trades);
        }
        if (data && data.is_running !== undefined) {
          if (data.is_running && analysisStatus !== 'running') {
            setAnalysisStatus('running');
            setAnalysisProgress('Autonomous Agentic Trading cycle in progress...');
          } else if (!data.is_running && analysisStatus === 'running') {
            setAnalysisStatus('idle');
            setAnalysisProgress('Trade execution & analysis cycle finished.');
            fetchActiveTrades();
            fetchRLStatus();
          }
        }
      }
    } catch (error) {
      // Silence network failure
    } finally {
      setLoading(false);
    }
  };

  const clearLogs = async () => {
    try {
      await fetch(`${getBaseUrl()}/api/logs`, { method: "DELETE" });
      setLogs([]);
    } catch (err) {
      console.error("Error clearing logs:", err);
    }
  };

  const handleStartAutonomousTrading = async () => {
    setAnalysisStatus('running');
    setAnalysisProgress(`Starting Autonomous AI Trading (${tradingMode.toUpperCase()}) for ${selectedIndex}...`);
    try {
      const startRes = await fetch(`${getBaseUrl()}/api/analysis/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          index_key: selectedIndex,
          amount: Number(amount) || 20000,
          broker: selectedBroker,
          mode: tradingMode,
          interval: "5minute",
          strike_step: (selectedIndex.includes("BANKNIFTY") || selectedIndex.includes("SENSEX")) ? 100 : 50
        }),
      });

      // Also trigger chart visual output
      const chartRes = await fetch(`${getBaseUrl()}/api/chart/analyze-multi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          index_key: selectedIndex,
          interval: "5minute",
          strike_step: (selectedIndex.includes("BANKNIFTY") || selectedIndex.includes("SENSEX")) ? 100 : 50,
          broker: selectedBroker
        }),
      });

      if (chartRes.ok) {
        const result = await chartRes.json();
        if (!("error" in result)) {
          setMultiChartResults(result);
        }
      }
    } catch (err: any) {
      setAnalysisStatus('error');
      setAnalysisProgress(`Exception: ${err.message || err}`);
      console.error("Error starting autonomous trading:", err);
    }
  };

  const handleStopAnalysis = async () => {
    setAnalysisStatus('stopped');
    setAnalysisProgress('Stopping analysis...');
    try {
      await fetch(`${getBaseUrl()}/api/analysis/stop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      setAnalysisProgress('Trading cycle stopped.');
    } catch (err) {
      console.error("Error stopping analysis:", err);
    }
  };

  useEffect(() => {
    fetchLogs();
    fetchRLStatus();
    fetchActiveTrades();
    let timer: NodeJS.Timeout;
    if (autoRefresh) {
      timer = setInterval(() => {
        fetchLogs();
        fetchActiveTrades();
      }, 2500);
    }
    return () => clearInterval(timer);
  }, [autoRefresh, analysisStatus, selectedIndex]);

  const getAgentColor = (agent: string) => {
    if (agent.includes("Analysis")) return "bg-blue-500/10 text-blue-500 dark:text-blue-400 border-blue-500/20";
    if (agent.includes("Trading")) return "bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/20";
    if (agent.includes("Critic")) return "bg-rose-500/10 text-rose-500 dark:text-rose-400 border-rose-500/20";
    if (agent.includes("RL")) return "bg-amber-500/10 text-amber-500 dark:text-amber-400 border-amber-500/20";
    if (agent.includes("Execution")) return "bg-teal-500/10 text-teal-500 dark:text-teal-400 border-teal-500/20";
    return "bg-purple-500/10 text-purple-500 dark:text-purple-400 border-purple-500/20";
  };

  const getAgentBadgeState = (stateName?: string) => {
    switch (stateName) {
      case 'Working':
        return <span className="px-2 py-0.5 text-xs rounded border bg-amber-500/10 text-amber-600 dark:text-amber-400 font-medium border-amber-500/30 animate-pulse">Working</span>;
      case 'Error':
        return <span className="px-2 py-0.5 text-xs rounded border bg-rose-500/10 text-rose-600 dark:text-rose-400 font-medium border-rose-500/30">Error</span>;
      case 'Complete':
        return <span className="px-2 py-0.5 text-xs rounded border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium border-emerald-500/30">Complete</span>;
      default:
        return <span className="px-2 py-0.5 text-xs rounded border bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700">Idle</span>;
    }
  };

  const filteredLogs = logs.filter(log => {
    if (agentFilter === "ALL") return true;
    return log.agent.toLowerCase().includes(agentFilter.toLowerCase());
  });

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-blue-500" />
              Autonomous AI Agentic Trading
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              Live Broker Data
            </span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
            AI Trading Agent Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Provide your Index, Amount, and Broker. The AI agent team autonomously analyzes, selects strikes, sizes lots, and executes trades.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={clearLogs}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Stream
          </button>
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              autoRefresh 
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' 
                : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoRefresh ? 'animate-spin' : ''}`} />
            {autoRefresh ? "Live Sync ON" : "Live Sync OFF"}
          </button>
        </div>
      </div>

      {/* ── 3-Screen Primary Navigation Bar ── */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        {/* Screen 1: Command Cockpit */}
        <button
          id="tab-autonomous-agent"
          type="button"
          onClick={() => setActiveTab("agents")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === "agents"
              ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25 ring-1 ring-blue-400"
              : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <Zap className="w-4 h-4 text-amber-300" />
          <span>1. AI Command Cockpit</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
            analysisStatus === "running" 
              ? "bg-emerald-500 text-white animate-pulse" 
              : (activeTab === "agents" ? "bg-white/20 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300")
          }`}>
            {analysisStatus === "running" ? "Autopilot Live" : "Ready"}
          </span>
        </button>

        {/* Screen 2: Strategy & Models */}
        <button
          id="tab-training-hub"
          type="button"
          onClick={() => setActiveTab("training")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === "training"
              ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25 ring-1 ring-indigo-400"
              : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <Brain className="w-4 h-4 text-indigo-300" />
          <span>2. AI Strategy & Models</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
            activeTab === "training" 
              ? "bg-white/20 text-white" 
              : "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-800"
          }`}>
            1:2 Scalp & 1:5 Sniper
          </span>
        </button>

        {/* Screen 3: Capital Growth & Analytics */}
        <button
          id="tab-trades-analytics"
          type="button"
          onClick={() => setActiveTab("trades")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === "trades"
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/25 ring-1 ring-emerald-400"
              : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <TrendingUp className="w-4 h-4 text-emerald-300" />
          <span>3. Capital Growth & Analytics</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
            activeTab === "trades" 
              ? "bg-white/20 text-white" 
              : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800"
          }`}>
            ₹1L ➔ ₹10L Goal
          </span>
        </button>

        {/* Screen 4: NVIDIA API Logs */}
        <Link
          id="tab-nvidia-logs"
          href="/nvidia-logs"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-emerald-500 border border-transparent hover:border-emerald-500/40"
        >
          <Terminal className="w-4 h-4 text-emerald-500" />
          <span>4. ⚡ NVIDIA API Logs</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800">
            Prompts & Outputs
          </span>
        </Link>
      </div>

      {activeTab === "trades" ? (
        <TradesAnalyticsView 
          initialStartingCapital={amount || 50000} 
          onNavigateToAgents={() => setActiveTab("agents")} 
        />
      ) : activeTab === "training" ? (
        <ModelTrainingHub 
          getBaseUrl={getBaseUrl}
          defaultSymbol={selectedIndex}
          defaultBroker={selectedBroker}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Column: Autonomous Controls & Agent Status */}  
            <div className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Autonomous User Inputs Panel */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm bg-white dark:bg-slate-900 transition-colors">
            <div className="mb-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                <Cpu className="w-4 h-4 text-blue-500" />
                Autonomous Trading Setup
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only define your capital, index, and mode. AI agents do the rest.
              </p>
            </div>
            
            <div className="space-y-4">
              {/* Configurable AI Index Trading Policy */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-blue-500" />
                    <span>1. AI Index Trading Policy (Configurable)</span>
                  </label>
                  <span className={`text-[10px] font-bold font-mono px-2.5 py-0.5 rounded-full border ${
                    aiIndexMode === "SENSEX"
                      ? "bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800"
                      : "bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800"
                  }`}>
                    POLICY: STRICT {aiIndexMode} ONLY
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <button
                    id="btn-index-policy-nifty"
                    type="button"
                    onClick={() => updateAiIndexConfig("NIFTY")}
                    className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-lg text-xs font-bold transition-all ${
                      aiIndexMode === "NIFTY"
                        ? "bg-blue-600 text-white shadow-md shadow-blue-500/30 ring-2 ring-blue-400"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700/60"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                      <Layers className="w-4 h-4" />
                      <span>NIFTY ONLY</span>
                    </div>
                    <span className="text-[10px] font-normal opacity-80 mt-0.5">NSE Index · 50pt Steps · Thursday Expiry</span>
                  </button>

                  <button
                    id="btn-index-policy-sensex"
                    type="button"
                    onClick={() => updateAiIndexConfig("SENSEX")}
                    className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-lg text-xs font-bold transition-all ${
                      aiIndexMode === "SENSEX"
                        ? "bg-purple-600 text-white shadow-md shadow-purple-500/30 ring-2 ring-purple-400"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700/60"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                      <Zap className="w-4 h-4" />
                      <span>SENSEX ONLY</span>
                    </div>
                    <span className="text-[10px] font-normal opacity-80 mt-0.5">BSE Index · 100pt Steps · Friday Expiry</span>
                  </button>
                </div>

                {/* Policy Specs Display */}
                <div className="mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 text-[11px] font-mono text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>
                      <strong>Feed:</strong> {aiIndexMode === "NIFTY" ? "NSE_INDEX|Nifty 50" : "BSE_INDEX|SENSEX"}
                    </span>
                  </div>
                  <div>
                    <strong>Expiry:</strong> {aiIndexMode === "NIFTY" ? "Thursday 15:30 IST" : "Friday 15:30 IST"}
                  </div>
                  <div>
                    <strong>Strikes:</strong> {aiIndexMode === "NIFTY" ? "50 pt steps" : "100 pt steps"}
                  </div>
                  <div>
                    <strong>Lot:</strong> {aiIndexMode === "NIFTY" ? "25 Qty" : "10 Qty"}
                  </div>
                </div>
              </div>

              {/* Capital / Amount */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  2. Allocated Capital (₹ Amount)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <IndianRupee className="w-4 h-4" />
                  </div>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    step="1000"
                    min="5000"
                    className="w-full pl-9 pr-3 py-2 text-sm font-semibold border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    placeholder="Enter trading capital..."
                  />
                </div>
                <div className="flex gap-1.5 mt-2">
                  {[10000, 20000, 50000, 100000].map(amtPreset => (
                    <button
                      key={amtPreset}
                      type="button"
                      onClick={() => setAmount(amtPreset)}
                      className="px-2 py-0.5 text-[11px] rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 font-mono"
                    >
                      ₹{amtPreset >= 100000 ? `${amtPreset/100000}L` : `${amtPreset/1000}k`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Broker Selection & Execution Mode */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    3. Broker API
                  </label>
                  <select
                    value={selectedBroker}
                    onChange={(e) => setSelectedBroker(e.target.value)}
                    className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                  >
                    <option value="upstox">Upstox API</option>
                    <option value="mirae">Mirae Asset</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    4. Trading Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setTradingMode("mock")}
                      className={`py-1 text-[11px] font-bold rounded ${
                        tradingMode === "mock"
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Mock
                    </button>
                    <button
                      type="button"
                      onClick={() => setTradingMode("real")}
                      className={`py-1 text-[11px] font-bold rounded ${
                        tradingMode === "real"
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Real
                    </button>
                  </div>
                </div>
              </div>

              {/* Mode Info Badge */}
              <div className={`p-2.5 rounded-lg border text-xs leading-relaxed ${
                tradingMode === "mock"
                  ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300'
              }`}>
                {tradingMode === "mock" ? (
                  <div className="flex items-start gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                    <span><b>Mock Mode:</b> Uses 100% real live broker option data & quotes without risking real money.</span>
                  </div>
                ) : (
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    <span><b>Real Mode:</b> Live orders will be sent to your {selectedBroker.toUpperCase()} account with real funds.</span>
                  </div>
                )}
              </div>

              {/* Pro Option Buyer Active Execution Policy & Telegram Alerts */}
              <div className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 text-xs">
                <div className="flex items-center justify-between font-mono text-[11px] mb-1">
                  <span className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                    <Crosshair className="w-3.5 h-3.5 text-amber-600" />
                    Pro Risk-Reward: 2.0 : 1
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-extrabold">
                    Target +20% | SL -10%
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>Trailing BE at +11.0% · 8-Bar Theta Stop</span>
                  <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold">
                    <Send className="w-3 h-3" /> Telegram Alerts Live
                  </span>
                </div>
              </div>

              {/* Primary Action Button */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  onClick={handleStartAutonomousTrading}
                  disabled={analysisStatus === 'running'}
                  className={`flex items-center justify-center gap-2 py-3 px-4 font-bold rounded-lg text-xs transition-all shadow-md ${
                    analysisStatus === 'running'
                      ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed shadow-none'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-blue-500/25'
                  }`}
                >
                  <Play className="w-4 h-4" />
                  {analysisStatus === 'running' ? 'Agents Running...' : 'Start AI Trading'}
                </button>

                <button
                  onClick={handleStopAnalysis}
                  disabled={analysisStatus !== 'running'}
                  className={`flex items-center justify-center gap-2 py-3 px-4 font-bold rounded-lg text-xs transition-all ${
                    analysisStatus !== 'running'
                      ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed'
                      : 'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20'
                  }`}
                >
                  <StopCircle className="w-4 h-4" />
                  Stop
                </button>
              </div>

              {analysisProgress && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`w-2 h-2 rounded-full ${analysisStatus === 'running' ? 'bg-amber-500 animate-ping' : analysisStatus === 'error' ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">{analysisStatus}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">{analysisProgress}</p>
                </div>
              )}
            </div>
          </div>

          {/* RL Reinforcement Learning Status & Self-Training Panel */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm bg-white dark:bg-slate-900 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  RL Model Self-Training
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Policy cache & experience memory</p>
              </div>
              <span className={`px-2 py-0.5 text-[11px] rounded-full font-bold border ${
                rlStatus?.is_trained 
                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
              }`}>
                {rlStatus?.is_trained ? "Trained" : "Untrained"}
              </span>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 font-mono text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Mock Trades</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{rlStatus?.total_trades || 0}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Win Rate</span>
                  <span className="font-bold text-emerald-600 text-sm">{rlStatus?.win_rate || 0}%</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Wins / Losses</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">{rlStatus?.successes || 0}/{rlStatus?.failures || 0}</span>
                </div>
              </div>

              {rlStatus?.lessons && rlStatus.lessons.length > 0 && (
                <div className="text-[11px] p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/15 text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-amber-600 dark:text-amber-400 block mb-1">Top Cached RL Lesson:</span>
                  <p className="italic leading-relaxed">&quot;{rlStatus.lessons[rlStatus.lessons.length - 1]}&quot;</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleTrainRL}
                disabled={isTrainingRL}
                className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Sparkles className={`w-3.5 h-3.5 ${isTrainingRL ? 'animate-spin' : ''}`} />
                {isTrainingRL ? "Simulating Mock Trades..." : "Run RL Self-Training on Real Candles"}
              </button>
            </div>
          </div>

          {/* Active Agents Status Board */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm bg-white dark:bg-slate-900 transition-colors">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                  <Activity className="w-4 h-4 text-blue-500" />
                  Agent State Board
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Live multi-agent pool status</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                { name: "Coordinator", key: "Coordinator", desc: "Autonomous Loop & Execution", color: "bg-purple-500" },
                { name: "RLAgent", key: "RLAgent", desc: "Reinforcement Learning & Memory", color: "bg-amber-500" },
                { name: "AnalysisAgent", key: "AnalysisAgent", desc: "Technical & Options Chain", color: "bg-blue-500" },
                { name: "TradingAgent", key: "TradingAgent", desc: "Strike Selection & Lot Sizing", color: "bg-emerald-500" },
                { name: "CriticAgent", key: "CriticAgent", desc: "Capital Safety & Risk Guard", color: "bg-rose-500" },
              ].map(agent => (
                <div key={agent.key} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-2.5 h-2.5 rounded-full ${agent.color} ${agentStates[agent.key] === 'Working' ? 'animate-ping' : ''}`} />
                    <div>
                      <span className="font-medium text-xs text-slate-800 dark:text-slate-200 block leading-none">{agent.name}</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">{agent.desc}</span>
                    </div>
                  </div>
                  {getAgentBadgeState(agentStates[agent.key])}
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right Column: Executed Trades & Live Communication Stream */}
        <div className="lg:col-span-8 flex flex-col gap-6">

          {/* Executed Trades Card */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm bg-white dark:bg-slate-900 transition-colors">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                  Agent Executed Trades ({recentTrades.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Autonomous orders placed with real broker data in Mock & Real modes
                </p>
              </div>
              <button
                onClick={() => setActiveTab("trades")}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800 transition-colors"
              >
                <span>Full Analytics & Equity Curve</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentTrades.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-slate-400">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-30 text-emerald-500" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No autonomous trades placed yet</p>
                <p className="text-[11px] text-slate-400 mt-1">Select your index and click &quot;Start AI Trading&quot; to execute your first setup.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentTrades.slice(0, 3).map((trade, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <div className="flex items-start gap-3">
                      <span className={`px-2 py-1 text-[10px] font-bold rounded uppercase tracking-wider ${
                        trade.mode === "REAL" 
                          ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                          : 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
                      }`}>
                        {trade.mode}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{trade.trading_symbol || trade.symbol}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600">{trade.action}</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          {trade.lots} Lots ({trade.quantity} Qty) @ ₹{trade.entry_price?.toFixed(2)} | Capital: ₹{trade.capital_used?.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Target (+25%)</span>
                        <span className="font-bold text-emerald-600">₹{trade.target?.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">StopLoss (-12%)</span>
                        <span className="font-bold text-rose-500">₹{trade.stop_loss?.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Status</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">{trade.status}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Agent Communication Stream */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm bg-white dark:bg-slate-900 flex flex-col h-[650px] transition-colors">
            
            {/* Communication Header & Agent Filter */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50/50 dark:bg-slate-900/50 rounded-t-xl">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                <Terminal className="w-4 h-4 text-blue-500" />
                Live Agent Decision Stream
              </h2>

              <div className="flex items-center gap-1.5 flex-wrap">
                <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
                {["ALL", "Coordinator", "Analysis", "Trading", "Critic", "RL", "Execution"].map(filterName => (
                  <button
                    key={filterName}
                    onClick={() => setAgentFilter(filterName)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                      agentFilter === filterName
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {filterName}
                  </button>
                ))}
              </div>
            </div>

            {/* Stream Logs List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {filteredLogs.length === 0 && !loading && (
                <div className="flex flex-col items-center justify-center h-64 text-slate-400 dark:text-slate-500">
                  <MessageSquare className="w-10 h-10 mb-3 opacity-20" />
                  <p className="text-sm font-medium">No agent logs recorded yet.</p>
                  <p className="text-xs text-slate-400 mt-1">Click &quot;Start AI Trading&quot; to begin autonomous execution.</p>
                </div>
              )}  

              {filteredLogs.map((log, index) => (
                <div
                  key={index}
                  className="relative pl-6 before:absolute before:left-2 before:top-3 before:bottom-[-24px] before:w-[2px] before:bg-slate-200 dark:before:bg-slate-800 last:before:hidden transition-all"
                >
                  <div className="absolute left-[3px] top-3 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-white dark:ring-slate-900 z-10" />
                  <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl p-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-600 transition-all">
                    <div className="flex justify-between items-start mb-2 gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold border ${getAgentColor(log.agent)}`}>
                          {log.agent}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{log.action}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">{log.message}</p>

                    {log.data && Object.keys(log.data).length > 0 && (
                      <details className="mt-2.5 text-[11px]">
                        <summary className="cursor-pointer text-blue-600 dark:text-blue-400 hover:underline font-medium">
                          View details / payload
                        </summary>
                        <div className="mt-2 p-3 bg-slate-900 text-slate-200 rounded-lg font-mono overflow-x-auto text-[11px] border border-slate-800">
                          <pre>{JSON.stringify(log.data, null, 2)}</pre>
                        </div>
                      </details>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* Multi-Chart Visualization Section */}
      {multiChartResults && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm bg-white dark:bg-slate-900 transition-colors">
          <div className="mb-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <LayoutDashboard className="w-4 h-4 text-indigo-500" />
              Live Multi-Chart Option Metrics ({selectedIndex})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Spot Price: ₹{multiChartResults.spot_price?.toLocaleString()} | ATM Strike: {multiChartResults.atm_strike} | Expiry: {multiChartResults.expiry}
            </p>
          </div>

          {multiChartResults.combined_insights && multiChartResults.combined_insights.length > 0 && (
            <div className="mb-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Agent Combined Market Insights:</h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                {multiChartResults.combined_insights.map((insight, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Zap className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {Object.keys(multiChartResults.charts || {}).map((chartName, idx) => (
              <div key={idx} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50 dark:bg-slate-800/50">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">{chartName.replace('_', ' ').toUpperCase()}</h4>
                  <span className="text-[10px] text-emerald-500 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">Analyzed</span>
                </div>
                
                {multiChartResults.charts[chartName]?.chart_image_base64 && (
                  <div className="mb-3 rounded overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
                    <img 
                      src={`data:image/png;base64,${multiChartResults.charts[chartName].chart_image_base64}`} 
                      alt={`${chartName} chart`}
                      className="w-full h-auto object-contain"
                    />
                  </div>
                )}

                <div className="space-y-1 text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  <div className="flex justify-between">
                    <span>LTP:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      ₹{multiChartResults.charts[chartName]?.option_data?.ltp?.toFixed(2) ?? 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>OI:</span>
                    <span>{multiChartResults.charts[chartName]?.option_data?.oi?.toLocaleString() ?? 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IV:</span>
                    <span>{(multiChartResults.charts[chartName]?.option_data?.iv ?? 0).toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
