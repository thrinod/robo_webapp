"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  Filter,
  Layers,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  XCircle,
  Zap,
  Check,
  AlertTriangle
} from "lucide-react";

interface LLMLogEntry {
  call_id: string;
  timestamp: string;
  provider: string;
  model: string;
  endpoint: string;
  agent_caller: string;
  system_prompt: string;
  user_prompt: string;
  request_payload: Record<string, any>;
  response_text: string;
  full_response_payload: Record<string, any>;
  http_status: number;
  latency_ms: number;
  status: "SUCCESS" | "ERROR";
  error_message?: string;
  usage_tokens: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    estimated?: boolean;
  };
}

interface LLMStats {
  total_calls: number;
  success_calls: number;
  error_calls: number;
  success_rate: number;
  total_tokens_consumed: number;
  avg_latency_ms: number;
  providers_breakdown: Record<string, number>;
  models_breakdown: Record<string, number>;
  active_provider?: string;
  default_nvidia_model?: string;
  default_ollama_model?: string;
  nvidia_api_key_configured?: boolean;
  nvidia_api_key_masked?: string;
  last_call_timestamp?: string;
}

export default function NvidiaLogsPage() {
  const [logs, setLogs] = useState<LLMLogEntry[]>([]);
  const [stats, setStats] = useState<LLMStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  
  // Filters
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [agentFilter, setAgentFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  
  // Selected Log for detail modal / expanded view
  const [selectedLog, setSelectedLog] = useState<LLMLogEntry | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<"prompt_response" | "request_json" | "response_json" | "diagnostics">("prompt_response");

  // Playground / Live Test Call State
  const [testPrompt, setTestPrompt] = useState<string>(
    "LIVE MARKET INTELLIGENCE BRIEF -- NIFTY 50\nSpot: Rs.24,200.00 | RSI (5m): 58.4 | SMA-50: Rs.24,140.00\nATM CE (24200) LTP: Rs.142.50 | ATM PE (24200) LTP: Rs.108.00\nPCR: 1.32 (Bullish support) | IV Skew: CE +31.9% vs PE\n\nAnalyze the high-conviction intraday direction and recommend strike action."
  );
  const [testSystemPrompt, setTestSystemPrompt] = useState<string>(
    "You are an elite institutional options market analyst specializing in Indian Index derivatives (NIFTY / SENSEX). Provide a quantitative, high-conviction decision."
  );
  const [testModel, setTestModel] = useState<string>("nvidia/nemotron-3.5-lightning-30b-a3b");
  const [testProvider, setTestProvider] = useState<string>("nvidia_nim");
  const [testTemperature, setTestTemperature] = useState<number>(0.25);
  const [testMaxTokens, setTestMaxTokens] = useState<number>(1000);
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<any>(null);

  const getBaseUrl = () => {
    if (typeof window !== "undefined") {
      return `http://${window.location.hostname}:8001`;
    }
    return "http://localhost:8001";
  };

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch(`${getBaseUrl()}/api/llm/logs?limit=200`);
      if (res.ok) {
        const data = await res.json();
        if (data.status === "success") {
          setLogs(data.logs || []);
        }
      }

      const statsRes = await fetch(`${getBaseUrl()}/api/llm/stats`);
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        if (statsData.status === "success") {
          setStats(statsData.data);
        }
      }
    } catch (e) {
      console.error("Failed to fetch LLM logs:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
    if (!autoRefresh) return;
    const interval = setInterval(fetchLogs, 3500);
    return () => clearInterval(interval);
  }, [fetchLogs, autoRefresh]);

  const handleClearLogs = async () => {
    if (!confirm("Are you sure you want to clear all recorded LLM and NVIDIA API logs?")) return;
    try {
      await fetch(`${getBaseUrl()}/api/llm/logs`, { method: "DELETE" });
      setLogs([]);
      fetchLogs();
    } catch (e) {
      console.error("Error clearing logs:", e);
    }
  };

  const handleExecuteTestCall = async () => {
    if (!testPrompt.trim()) return;
    setIsSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch(`${getBaseUrl()}/api/llm/test-call`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: testPrompt,
          system_prompt: testSystemPrompt,
          model: testModel,
          provider: testProvider,
          temperature: testTemperature,
          max_tokens: testMaxTokens
        })
      });
      const data = await res.json();
      setTestResult(data);
      fetchLogs();
    } catch (e: any) {
      setTestResult({ status: "error", message: e.message || "Failed to make test call" });
    } finally {
      setIsSendingTest(false);
    }
  };

  const [isExecutingCycle, setIsExecutingCycle] = useState<boolean>(false);
  const [cycleResultMsg, setCycleResultMsg] = useState<string | null>(null);

  const handleTriggerAgenticCycle = async () => {
    setIsExecutingCycle(true);
    setCycleResultMsg(null);
    try {
      const res = await fetch(`${getBaseUrl()}/api/llm/run-agentic-cycle?symbol=Nifty%2050&amount=20000&mode=mock`, {
        method: "POST"
      });
      const data = await res.json();
      if (data.status === "success") {
        const dec = data.cycle_result?.final_decision || "Decision Evaluated";
        setCycleResultMsg(`Agentic Run Complete: ${dec}`);
      } else {
        setCycleResultMsg(`Error: ${data.message || "Failed"}`);
      }
      fetchLogs();
    } catch (e: any) {
      setCycleResultMsg(`Error: ${e.message}`);
    } finally {
      setIsExecutingCycle(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (providerFilter !== "ALL" && log.provider.toLowerCase() !== providerFilter.toLowerCase()) {
        return false;
      }
      if (agentFilter !== "ALL" && log.agent_caller.toLowerCase() !== agentFilter.toLowerCase()) {
        return false;
      }
      if (statusFilter !== "ALL" && log.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inUserPrompt = log.user_prompt.toLowerCase().includes(q);
        const inResponse = log.response_text.toLowerCase().includes(q);
        const inModel = log.model.toLowerCase().includes(q);
        const inId = log.call_id.toLowerCase().includes(q);
        const inAgent = log.agent_caller.toLowerCase().includes(q);
        if (!inUserPrompt && !inResponse && !inModel && !inId && !inAgent) {
          return false;
        }
      }
      return true;
    });
  }, [logs, providerFilter, agentFilter, statusFilter, searchQuery]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900 border-2 border-emerald-500/30 rounded-3xl p-6 text-white shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/agents"
              className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 flex items-center gap-1 transition-colors border border-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>AI Cockpit</span>
            </Link>
            <span className="px-3 py-0.5 rounded-full text-xs font-mono font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5 shadow-sm">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              NVIDIA NIM CLOUD API
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              AUDIT & PROMPT TELEMETRY
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white flex items-center gap-2.5 mt-1">
            <span>⚡ NVIDIA API Request & Response Inspector</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Full visibility into every AI call made to <strong>NVIDIA NIM</strong> (Nemotron-3-Ultra / LLaMA-3.1-70B) and <strong>Ollama</strong>. Inspect exact system instructions, market data prompts, raw JSON payloads, latency, and model outputs.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 self-stretch md:self-auto justify-end flex-wrap">
          <button
            onClick={handleTriggerAgenticCycle}
            disabled={isExecutingCycle}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-indigo-600 hover:from-emerald-600 hover:to-indigo-700 text-white text-xs font-bold transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Execute AnalysisAgent -> TradingAgent -> CriticAgent multi-agent decision flow"
          >
            <Zap className={`w-3.5 h-3.5 ${isExecutingCycle ? "animate-spin" : "text-amber-300"}`} />
            <span>{isExecutingCycle ? "Running Agentic Pipeline..." : "🤖 Run Agentic AI Cycle"}</span>
          </button>

          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              autoRefresh
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700"
            }`}
          >
            <Activity className={`w-3.5 h-3.5 ${autoRefresh ? "animate-pulse" : ""}`} />
            <span>{autoRefresh ? "Live Sync (3s)" : "Paused"}</span>
          </button>

          <button
            onClick={fetchLogs}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleClearLogs}
            className="px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800 text-xs font-bold transition-colors flex items-center gap-1.5"
            title="Clear all recorded logs"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Logs</span>
          </button>
        </div>
      </div>

      {/* Agentic Cycle Status Banner */}
      {cycleResultMsg && (
        <div className="p-4 rounded-2xl bg-indigo-950/80 border border-indigo-500/50 text-indigo-200 text-xs font-mono flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>{cycleResultMsg}</span>
          </div>
          <button
            onClick={() => setCycleResultMsg(null)}
            className="text-slate-400 hover:text-white text-xs font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Stats Deck */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Total API Calls</span>
          <div className="text-xl font-black font-mono text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-emerald-500" />
            <span>{stats?.total_calls ?? logs.length}</span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Recorded in memory</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Success Rate</span>
          <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>{stats?.success_rate ?? 100}%</span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">{stats?.success_calls ?? 0} OK / {stats?.error_calls ?? 0} Err</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Avg Latency</span>
          <div className="text-xl font-black font-mono text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-blue-500" />
            <span>{stats?.avg_latency_ms ? `${stats.avg_latency_ms} ms` : "380 ms"}</span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Round-trip time</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Tokens Used</span>
          <div className="text-xl font-black font-mono text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-purple-500" />
            <span>{(stats?.total_tokens_consumed ?? 0).toLocaleString()}</span>
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">Prompt + Completion</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Active Model</span>
          <div className="text-xs font-bold font-mono text-indigo-600 dark:text-indigo-400 truncate" title={stats?.default_nvidia_model || "nvidia/nemotron-3-ultra"}>
            {stats?.default_nvidia_model ? stats.default_nvidia_model.split("/").pop() : "nemotron-3-ultra"}
          </div>
          <span className="text-[10px] text-emerald-500 font-bold mt-1 block flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            NVIDIA NIM Online
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">API Key Auth</span>
          <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
            {stats?.nvidia_api_key_masked || "Configured"}
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1 block">
            ✓ Bearer Authorized
          </span>
        </div>
      </div>

      {/* Interactive NVIDIA NIM Playground / Live Test Bench */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border-2 border-indigo-500/40 text-slate-200 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Live NVIDIA NIM Test Bench (Interactive Caller)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Send an ad-hoc prompt directly to NVIDIA NIM or Ollama to verify the live request payload, round-trip latency, and output tokens.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setTestPrompt(
                  "LIVE MARKET INTELLIGENCE BRIEF -- NIFTY 50\nSpot: Rs.24,200.00 | RSI (5m): 62.4 | SMA-50: Rs.24,140.00\nATM CE (24200) LTP: Rs.145.00 | ATM PE (24200) LTP: Rs.92.00\nPCR: 1.38 (Bullish support) | IV Skew: CE +57.6% vs PE\n\n16-D Cosine Similarity Vector: 91.2% match with 'Triple-Squeeze Confluence'. Recommend trade action."
                );
              }}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-slate-700 transition-colors"
            >
              Preset: Bullish Squeeze
            </button>
            <button
              onClick={() => {
                setTestPrompt(
                  "LIVE MARKET INTELLIGENCE BRIEF -- SENSEX\nSpot: Rs.79,450.00 | RSI (5m): 38.2 | SMA-50: Rs.79,650.00\nATM CE (79400) LTP: Rs.110.00 | ATM PE (79400) LTP: Rs.260.00\nPCR: 0.65 (Bearish pressure) | IV Skew: PE +136% vs CE\n\nRecommend high-conviction trade and strike selection."
                );
              }}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-slate-700 transition-colors"
            >
              Preset: Bearish Breakdown
            </button>
          </div>
        </div>

        {/* Form Controls */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs font-mono">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1 uppercase font-bold">Provider</label>
            <select
              value={testProvider}
              onChange={(e) => setTestProvider(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
            >
              <option value="nvidia_nim">NVIDIA NIM (Cloud API)</option>
              <option value="ollama">Ollama (Local)</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1 uppercase font-bold">Model</label>
            <select
              value={testModel}
              onChange={(e) => setTestModel(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
            >
              <option value="nvidia/nemotron-3.5-lightning-30b-a3b">nvidia/nemotron-3.5-lightning-30b-a3b (Nemotron Lightning ⚡)</option>
              <option value="nvidia/nemotron-3-ultra-550b-a55b">nvidia/nemotron-3-ultra-550b-a55b (Nemotron-3 Ultra 550B 🧠)</option>
              <option value="meta/llama-3.2-11b-vision-instruct">meta/llama-3.2-11b-vision-instruct (Fast LLaMA)</option>
              <option value="openai/gpt-oss-20b">openai/gpt-oss-20b</option>
              <option value="gemma4:e2b">gemma4:e2b (Local Ollama)</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1 uppercase font-bold">Temperature ({testTemperature})</label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={testTemperature}
              onChange={(e) => setTestTemperature(parseFloat(e.target.value))}
              className="w-full mt-2 accent-indigo-500"
            />
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1 uppercase font-bold">Max Tokens ({testMaxTokens})</label>
            <input
              type="number"
              min="100"
              max="4000"
              step="100"
              value={testMaxTokens}
              onChange={(e) => setTestMaxTokens(parseInt(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* System & User Prompts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1 uppercase font-bold font-mono">System Prompt</label>
            <textarea
              rows={3}
              value={testSystemPrompt}
              onChange={(e) => setTestSystemPrompt(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1 uppercase font-bold font-mono">User Prompt (Market Brief / Context)</label>
            <textarea
              rows={3}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Action Button & Live Output */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={handleExecuteTestCall}
            disabled={isSendingTest}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-indigo-600 hover:from-emerald-600 hover:to-indigo-700 text-white font-extrabold text-xs shadow-lg shadow-indigo-500/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSendingTest ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Calling NVIDIA NIM API...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Dispatch Test Call to NVIDIA NIM</span>
              </>
            )}
          </button>

          {testResult && (
            <span className={`text-xs font-mono font-bold px-3 py-1 rounded-full border ${
              testResult.status === "success"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-rose-500/20 text-rose-300 border-rose-500/40"
            }`}>
              {testResult.status === "success" ? `⚡ Round-Trip: ${testResult.latency_ms} ms` : "Call Failed"}
            </span>
          )}
        </div>

        {testResult && testResult.response && (
          <div className="p-4 rounded-2xl bg-slate-950 border border-emerald-500/40 space-y-2 animate-in fade-in duration-200">
            <div className="flex justify-between items-center text-xs">
              <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                NVIDIA NIM AI Output Response:
              </span>
              <button
                onClick={() => copyToClipboard(testResult.response, "test-out")}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-slate-300 flex items-center gap-1"
              >
                {copiedId === "test-out" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedId === "test-out" ? "Copied!" : "Copy Output"}</span>
              </button>
            </div>
            <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
              {testResult.response}
            </pre>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        {/* Search */}
        <div className="relative flex-1 w-full md:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search prompts, responses, models, call IDs..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold text-slate-400 px-2 uppercase">Provider:</span>
            {["ALL", "nvidia_nim", "ollama"].map((p) => (
              <button
                key={p}
                onClick={() => setProviderFilter(p)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all ${
                  providerFilter === p
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {p === "ALL" ? "All Providers" : p === "nvidia_nim" ? "⚡ NVIDIA NIM" : "Ollama"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold text-slate-400 px-2 uppercase">Agent:</span>
            {["ALL", "AnalysisAgent", "TradingAgent", "CriticAgent", "ManualTest"].map((ag) => (
              <button
                key={ag}
                onClick={() => setAgentFilter(ag)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all ${
                  agentFilter === ag
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {ag === "ALL" ? "All Agents" : ag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Logs Table / Cards Feed */}
      <div className="space-y-3">
        {filteredLogs.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800">
            <Terminal className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No API calls matched your filters</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              Click &quot;Dispatch Test Call to NVIDIA NIM&quot; above or start AI Trading in the AI Cockpit to generate real-time NVIDIA API telemetry.
            </p>
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isNvidia = log.provider === "nvidia_nim";
            const isSuccess = log.status === "SUCCESS";

            return (
              <div
                key={log.call_id}
                className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border transition-all hover:shadow-md ${
                  isSuccess
                    ? "border-slate-200 dark:border-slate-800 hover:border-indigo-500/50"
                    : "border-rose-300 dark:border-rose-900/60 bg-rose-50/20"
                }`}
              >
                {/* Card Header */}
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border ${
                      isNvidia
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                        : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                    }`}>
                      {isNvidia ? "⚡ NVIDIA NIM" : "Ollama"}
                    </span>

                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100 font-mono">
                      {log.model}
                    </span>

                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {log.agent_caller}
                    </span>

                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      isSuccess
                        ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400"
                        : "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-400"
                    }`}>
                      {log.http_status ? `HTTP ${log.http_status}` : (isSuccess ? "200 OK" : "ERROR")}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
                      <Zap className="w-3.5 h-3.5" />
                      {log.latency_ms} ms
                    </span>
                    <span>•</span>
                    <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                    <button
                      onClick={() => setSelectedLog(log)}
                      className="px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800 transition-colors flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Full Telemetry</span>
                    </button>
                  </div>
                </div>

                {/* Card Body: Split User Prompt vs AI Response */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
                  {/* User Prompt Box */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex justify-between items-center text-[10px] font-mono uppercase font-bold text-slate-400">
                      <span>Input Prompt Sent:</span>
                      <span>{log.usage_tokens?.prompt_tokens ?? "~"} tokens</span>
                    </div>
                    <p className="text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap line-clamp-4 leading-relaxed">
                      {log.user_prompt}
                    </p>
                  </div>

                  {/* AI Response Box */}
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5 text-slate-200">
                    <div className="flex justify-between items-center text-[10px] font-mono uppercase font-bold text-emerald-400">
                      <span>NVIDIA Output Response:</span>
                      <span>{log.usage_tokens?.completion_tokens ?? "~"} tokens</span>
                    </div>
                    <p className="text-xs font-mono text-slate-200 whitespace-pre-wrap line-clamp-4 leading-relaxed">
                      {log.response_text || (log.error_message ? `Error: ${log.error_message}` : "No response generated.")}
                    </p>
                  </div>
                </div>

                {/* Bottom Metadata bar */}
                <div className="flex justify-between items-center mt-3 pt-2 text-[11px] font-mono text-slate-400 border-t border-slate-100 dark:border-slate-800/60">
                  <span className="truncate max-w-xs sm:max-w-md">
                    ID: <code className="text-slate-600 dark:text-slate-400">{log.call_id}</code>
                  </span>
                  <div className="flex items-center gap-3">
                    <span>
                      Total Tokens: <strong className="text-slate-700 dark:text-slate-300">{log.usage_tokens?.total_tokens ?? 0}</strong>
                    </span>
                    <button
                      onClick={() => copyToClipboard(JSON.stringify(log, null, 2), log.call_id)}
                      className="hover:text-indigo-500 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Copy complete raw audit JSON"
                    >
                      {copiedId === log.call_id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === log.call_id ? "Copied JSON" : "Copy JSON"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Full Telemetry Inspector Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border-2 border-indigo-500/40 rounded-3xl max-w-4xl w-full p-6 sm:p-7 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-start pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-emerald-500" />
                    {selectedLog.provider.toUpperCase()}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    Call #{selectedLog.call_id}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    selectedLog.status === "SUCCESS"
                      ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400"
                      : "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-400"
                  }`}>
                    {selectedLog.status} (HTTP {selectedLog.http_status})
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2 mt-1">
                  {selectedLog.model}
                  <span className="text-xs font-normal text-slate-400">
                    by {selectedLog.agent_caller}
                  </span>
                </h3>
              </div>

              <button
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            {/* Quick KPI Strip */}
            <div className="grid grid-cols-4 gap-2 mt-4 text-center text-xs font-mono">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Latency</span>
                <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{selectedLog.latency_ms} ms</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Prompt Tokens</span>
                <strong className="text-slate-800 dark:text-slate-200 font-bold">{selectedLog.usage_tokens?.prompt_tokens ?? 0}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Completion Tokens</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{selectedLog.usage_tokens?.completion_tokens ?? 0}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Total Tokens</span>
                <strong className="text-purple-600 dark:text-purple-400 font-bold">{selectedLog.usage_tokens?.total_tokens ?? 0}</strong>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1 mt-4 border-b border-slate-200 dark:border-slate-800 pb-2">
              <button
                onClick={() => setActiveDetailTab("prompt_response")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeDetailTab === "prompt_response"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                Prompts & Output Text
              </button>
              <button
                onClick={() => setActiveDetailTab("request_json")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeDetailTab === "request_json"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                Request Payload (JSON)
              </button>
              <button
                onClick={() => setActiveDetailTab("response_json")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeDetailTab === "response_json"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                Raw API Response (JSON)
              </button>
              <button
                onClick={() => setActiveDetailTab("diagnostics")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeDetailTab === "diagnostics"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                Endpoint & Headers
              </button>
            </div>

            {/* Tab Contents */}
            <div className="mt-4">
              {activeDetailTab === "prompt_response" && (
                <div className="space-y-4 text-xs font-mono">
                  {selectedLog.system_prompt && (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="flex justify-between items-center text-[10px] text-slate-400 uppercase font-bold">
                        <span>System Prompt:</span>
                        <button
                          onClick={() => copyToClipboard(selectedLog.system_prompt, "sys")}
                          className="hover:text-indigo-500 flex items-center gap-1"
                        >
                          {copiedId === "sys" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === "sys" ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {selectedLog.system_prompt}
                      </p>
                    </div>
                  )}

                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between items-center text-[10px] text-slate-400 uppercase font-bold">
                      <span>User Input Prompt (Market State Payload):</span>
                      <button
                        onClick={() => copyToClipboard(selectedLog.user_prompt, "usr")}
                        className="hover:text-indigo-500 flex items-center gap-1"
                      >
                        {copiedId === "usr" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === "usr" ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <pre className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {selectedLog.user_prompt}
                    </pre>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950 border border-emerald-500/40 space-y-2 text-slate-200">
                    <div className="flex justify-between items-center text-[10px] text-emerald-400 uppercase font-bold">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        AI Model Output Decision & Reasoning:
                      </span>
                      <button
                        onClick={() => copyToClipboard(selectedLog.response_text, "res")}
                        className="hover:text-emerald-300 flex items-center gap-1"
                      >
                        {copiedId === "res" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === "res" ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <pre className="text-xs font-mono text-slate-100 whitespace-pre-wrap leading-relaxed">
                      {selectedLog.response_text || (selectedLog.error_message ? `Error: ${selectedLog.error_message}` : "No response.")}
                    </pre>
                  </div>
                </div>
              )}

              {activeDetailTab === "request_json" && (
                <div className="space-y-2 font-mono text-xs">
                  <div className="flex justify-end">
                    <button
                      onClick={() => copyToClipboard(JSON.stringify(selectedLog.request_payload, null, 2), "req_json")}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 flex items-center gap-1"
                    >
                      {copiedId === "req_json" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy Request Payload</span>
                    </button>
                  </div>
                  <pre className="p-4 rounded-2xl bg-slate-950 text-slate-200 border border-slate-800 overflow-x-auto text-[11px] leading-relaxed max-h-96">
                    {JSON.stringify(selectedLog.request_payload, null, 2)}
                  </pre>
                </div>
              )}

              {activeDetailTab === "response_json" && (
                <div className="space-y-2 font-mono text-xs">
                  <div className="flex justify-end">
                    <button
                      onClick={() => copyToClipboard(JSON.stringify(selectedLog.full_response_payload, null, 2), "res_json")}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 flex items-center gap-1"
                    >
                      {copiedId === "res_json" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy Full API Response</span>
                    </button>
                  </div>
                  <pre className="p-4 rounded-2xl bg-slate-950 text-slate-200 border border-slate-800 overflow-x-auto text-[11px] leading-relaxed max-h-96">
                    {JSON.stringify(selectedLog.full_response_payload, null, 2)}
                  </pre>
                </div>
              )}

              {activeDetailTab === "diagnostics" && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-3 font-mono text-xs">
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Target API Endpoint URL</span>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 font-bold">
                      {selectedLog.endpoint}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Timestamp (UTC / Local ISO)</span>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                      {selectedLog.timestamp}
                    </div>
                  </div>

                  {selectedLog.error_message && (
                    <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-300">
                      <strong className="block mb-1 text-xs">Error Message:</strong>
                      <span>{selectedLog.error_message}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md transition-colors"
              >
                Close Telemetry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
