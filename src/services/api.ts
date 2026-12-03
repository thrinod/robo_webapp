import axios from 'axios';

// Prioritize Environment Variable for Cloud Deployment
let API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

// Fallback to hostname-based detection only if no env var is provided and we are in browser
if (!process.env.NEXT_PUBLIC_API_URL && typeof window !== 'undefined') {
    API_URL = `http://${window.location.hostname}:8000`;
}

const api = axios.create({
    baseURL: API_URL,
    timeout: 300000, // 5 minutes global default for bulk scanner operations
    headers: {
        'Content-Type': 'application/json',
    },
});

api.interceptors.request.use((config) => {
    if (typeof window !== 'undefined') {
        const token = localStorage.getItem('app_password');
        if (token) {
            config.headers.set('X-App-Token', token);
        }
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            if (typeof window !== 'undefined') {
                const hadToken = !!localStorage.getItem('app_password');
                localStorage.removeItem('app_password');
                
                // Do not reload if the failure was on the login check (/health)
                if (error.config && error.config.url === '/health') {
                    // Just let the Promise reject so LoginScreen can show the error
                } else if (hadToken) {
                    window.location.reload();
                }
            }
        }
        return Promise.reject(error);
    }
);

// Auth & Status
export const getUpstoxStatus = async () => {
    try {
        const response = await api.get('/auth/status');
        return response.data; // { access_token: ..., status: ... }
    } catch (error) {
        console.error("Auth Status Error", error);
        return { status: 'Error', access_token: null };
    }
};

export const getAuthUrl = async () => {
    try {
        const response = await api.get('/auth/login_url');
        return response.data.login_url;
    } catch (error) {
        console.error("Auth URL Error", error);
        return null;
    }
};

export const setManualToken = async (token: string, algo_name?: string) => {
    try {
        const response = await api.post('/auth/token', { token, algo_name });
        return response.data; // { message, status, upstox_status }
    } catch (error) {
        console.error("Set Token Error", error);
        return { status: 'error', message: 'Failed to set token' };
    }
};

// Portfolio
export const getUserFunds = async () => {
    try {
        const response = await api.get('/user/funds');
        // Handle wrapped data structure if needed
        const d = response.data.data;
        console.log("Funds API Response:", d);
        return d && d.equity ? d.equity : d;
    } catch (error) {
        console.error("Funds Error", error);
        return null;
    }
};

export const getPositions = async () => {
    try {
        const response = await api.get('/user/positions');
        return response.data.data || [];
    } catch (error) {
        console.error("Positions Error", error);
        return [];
    }
};

export const getHoldings = async () => {
    try {
        const response = await api.get('/user/holdings');
        return response.data.data || [];
    } catch (error) {
        console.error("Holdings Error", error);
        return [];
    }
};

export const exitPosition = async (instrument_key: string) => {
    try {
        const response = await api.post('/trade/exit', { instrument_key });
        return response.data;
    } catch (error) {
        throw error;
    }
};

// Option Chain
export const getExpiryDates = async (instrument_key: string) => {
    try {
        const response = await api.get('/market/options/expiry', { params: { instrument_key } });
        return response.data.data;
    } catch (error) {
        return [];
    }
};

export const getOptionChain = async (instrument_key: string, expiry_date: string) => {
    try {
        const response = await api.get('/market/options/chain', {
            params: { instrument_key, expiry_date }
        });
        return response.data; // { data: [], spot_price: ..., totals: ... }
    } catch (error) {
        return { data: [], spot_price: 0, totals: { ce: 0, pe: 0 } };
    }
};

// Snapshots
export const saveSnapshot = async (data: any) => {
    return api.post('/analysis/snapshot', data);
};

// Baskets
export const saveBasket = async (id: number, data: any) => {
    return api.post(`/analysis/basket/${id}`, data);
};

export const getBasket = async (id: number) => {
    try {
        const res = await api.get(`/analysis/basket/${id}`);
        return res.data;
    } catch (e) {
        return null;
    }
};

export const placeOrders = async (orders: any[]) => {
    return api.post('/trade/place_orders', { orders });
};

export const cancelAllOrders = async () => {
    return api.post('/trade/cancel_all');
};

export const squareOffAll = async () => {
    return api.post('/trade/square_off');
};

// Trade Charges
export const getUserCharges = async () => {
    try {
        const response = await api.get('/user/charges');
        return response.data.data || { total: { grand_total: 0, trade_count: 0 }, trades: [] };
    } catch (error) {
        console.error("Charges Error", error);
        return { total: { grand_total: 0, trade_count: 0 }, trades: [] };
    }
};



// Scanner Results Persistence
export const getScannerResults = async (type?: string) => {
    try {
        const res = await api.get('/scanner/results', { params: { type } });
        return res.data.data || [];
    } catch (error) {
        return [];
    }
};

// DB Viewer
export const getCollections = async () => {
    try {
        const response = await api.get('/db/collections');
        return response.data.collections || [];
    } catch (error) {
        return [];
    }
};

export const getCollectionData = async (collection: string, search = '') => {
    try {
        const response = await api.get(`/db/data/${collection}`, { params: { search } });
        return response.data.data || [];
    } catch (error) {
        return [];
    }
};

// Watchlist
export const getWatchlist = async (watchlist_id = 1) => {
    try {
        const response = await api.get('/watchlist', { params: { watchlist_id } });
        return response.data.data || [];
    } catch (error) {
        return [];
    }
};

export const getQuotes = async (instrument_keys: string[]) => {
    try {
        const response = await api.post('/watchlist/quote', { instrument_keys });
        return response.data.data || {};
    } catch (error) {
        return {};
    }
};

export const refreshWatchlist = async (watchlist_id = 1) => {
    try {
        const response = await api.post('/watchlist/refresh', null, { params: { watchlist_id } });
        return response.data.data || [];
    } catch (error) {
        console.error('Error refreshing watchlist:', error);
        return [];
    }
};

export const addToWatchlist = async (instrument_key: string, watchlist_id = 1) => {
    try {
        const response = await api.post('/watchlist', { instrument_key, watchlist_id });
        return response.data;
    } catch (error) {
        return { status: "error", message: "Error adding item" };
    }
};

export const removeFromWatchlist = async (instrument_key: string, watchlist_id = 1) => {
    try {
        const response = await api.delete(`/watchlist/${instrument_key}`, { params: { watchlist_id } });
        return response.data;
    } catch (error) {
        return { status: "error", message: "Error deleting item" };
    }
};

export default api;

export const placeMockOrder = async (order: any) => {
    const response = await api.post('/trade/mock/place', order);
    return response.data;
};

export const placeMockOrders = async (orders: any[]) => {
    const response = await api.post('/trade/mock/place_orders', { orders });
    return response.data;
};

export const getMockPositions = async () => {
    try {
        const response = await api.get('/trade/mock/positions');
        return response.data;
    } catch (error) {
        console.error("Mock Positions Error", error);
        return [];
    }
};

export const exitMockPosition = async (tradeId: string) => {
    try {
        const response = await api.get(`/trade/mock/exit/${tradeId}`);
        return response.data;
    } catch (error) {
        console.error("Mock Exit Error", error);
        throw error;
    }
};

export const getHistory = async (instrumentKey: string, interval: string) => {
    try {
        const response = await api.get(`/market/history`, { params: { instrument_key: instrumentKey, interval } });
        return response.data.data;
    } catch (error) {
        console.error("Error fetching history", error);
        return null;
    }
};

export const searchInstruments = async (query: string, filters?: { segment?: string, exchange?: string, instrument_type?: string, mtf_enabled?: boolean }) => {
    try {
        const params: any = { q: query };
        if (filters) {
            if (filters.segment) params.segment = filters.segment;
            if (filters.exchange) params.exchange = filters.exchange;
            if (filters.instrument_type) params.instrument_type = filters.instrument_type;
            if (filters.mtf_enabled) params.mtf_enabled = filters.mtf_enabled;
        }
        const response = await api.get(`/market/instruments/search`, { params });
        return response.data.data;
    } catch (error) {
        console.error("Error searching instruments", error);
        return [];
    }
};

export const getInstrumentTypes = async () => {
    try {
        const response = await api.get('/market/instruments/types');
        return response.data.data || [];
    } catch (error) {
        console.error("Error fetching instrument types", error);
        return [];
    }
};

export const getIntradayHistory = async (instrumentKey: string, interval: string) => {
    try {
        const response = await api.get('/market/intraday', {
            params: {
                instrument_key: instrumentKey,
                interval: interval,
                _t: Date.now()
            }
        });
        return response.data.data;
    } catch (error) {
        console.error("Error fetching intraday data:", error);
        return null;
    }
};

export const getMockHistory = async () => {
    try {
        const response = await api.get('/trade/mock/history');
        return response.data;
    } catch (error) {
        console.error("Mock History Error", error);
        return [];
    }
};
// Alice Blue
export const getAliceStatus = async () => {
    try {
        const response = await api.get('/alice/auth/status');
        return response.data;
    } catch (error) {
        return { status: 'DISCONNECTED' };
    }
};

export const getAliceOptionChain = async (instrument_key: string, expiry_date: string) => {
    try {
        const response = await api.get('/alice/market/options/chain', {
            params: { instrument_key, expiry_date }
        });
        return response.data;
    } catch (error) {
        return { chain: [], expiry_dates: [], spot_price: 0 };
    }
};
// Scanner Persistence
export const getScannerInstruments = async (type = "main") => {
    try {
        const response = await api.get('/scanner/instruments', { params: { type } });
        return response.data.data || [];
    } catch (error) {
        console.error("Error fetching scanner instruments", error);
        return [];
    }
};

export const addScannerInstruments = async (items: any[], type = "main") => {
    try {
        const response = await api.post('/scanner/instruments', items, { params: { type } });
        return response.data;
    } catch (error) {
        console.error("Error adding scanner instruments", error);
        return { status: "error" };
    }
};

export const removeScannerInstrument = async (instrument_key: string, type = "main") => {
    try {
        const response = await api.delete(`/scanner/instruments/${instrument_key}`, { params: { type } });
        return response.data;
    } catch (error) {
        console.error("Error removing scanner instrument", error);
        return { status: "error" };
    }
};

export const clearScannerInstruments = async (type = "main") => {
    try {
        const response = await api.delete('/scanner/instruments', { params: { type } });
        return response.data;
    } catch (error) {
        return { status: "error" };
    }
};

export const populateScannerInstruments = async (index: string) => {
    try {
        const response = await api.post('/scanner/populate', null, { params: { index } });
        return response.data;
    } catch (error) {
        console.error("Error populating scanner", error);
        return { status: "error" };
    }
};

export const populateScannerFno = async () => {
    try {
        const response = await api.post('/scanner/populate_fno');
        return response.data;
    } catch (error) {
        return { status: "error", message: "API Call Failed" };
    }
};

export const populateScannerAll = async () => {
    try {
        const response = await api.post('/scanner/populate_all');
        return response.data;
    } catch (error) {
        return { status: "error", message: "API Call Failed" };
    }
};

export const fetchFnoList = async () => {
    try {
        const response = await api.post('/scanner/fetch-fno');
        return response.data;
    } catch (error) {
        console.error("Error fetching FNO list from NSE", error);
        return { status: "error", message: "Network Error" };
    }
};

export const fetchMasterInstruments = async () => {
    try {
        const response = await api.post('/scanner/fetch-master');
        return response.data;
    } catch (error) {
        console.error("Error fetching Master Instruments", error);
        return { status: "error", message: "Network Error" };
    }
};

export const getScannerData = async (instrument_keys: string[] = [], interval = "1minute", mode = "combined", force_refresh = false) => {
    try {
        // If keys provided, use them. If empty, backend fetches all from DB.
        const response = await api.post('/scanner/process', {
            instrument_keys: instrument_keys.length > 0 ? instrument_keys : [],
            interval,
            mode,
            force_refresh
        }, { timeout: 0 }); // No timeout for batch scanner processing
        if (response.data.data && response.data.data.length > 0) {
            // console.log("Scanner Data Sample:", response.data.data[0]);
        }
        return response.data.data || [];
    } catch (error) {
        console.error("Error fetching scanner data", error);
        return [];
    }
};

export const runBacktest = async (payload: any) => {
    try {
        const response = await api.post('/backtest/run', payload);
        return response.data;
    } catch (error) {
        console.error("Backtest Error:", error);
        return { status: "error", message: "Failed to run backtest" };
    }
};

export const deployStrategy = async (payload: any) => {
    try {
        const response = await api.post('/deploy/strategy', payload);
        return response.data;
    } catch (error) {
        console.error('Deployment Error:', error);
        return { status: 'error', message: 'Failed to deploy strategy' };
    }
};

export const deployQuickOptionStrategy = async (index: string = "NIFTY", type: string = "bullish", mode: string = "MOCK") => {
    try {
        const response = await api.post('/deploy/quick-option-strategy', null, { params: { index, type, mode } });
        return response.data;
    } catch (error: any) {
        console.error('Quick Option Strategy Deployment Error:', error);
        return { status: 'error', message: error.response?.data?.detail || 'Failed to deploy quick option strategy' };
    }
};

export const deployQuickNiftyAtm = async (mode: string = "MOCK") => {
    return deployQuickOptionStrategy("NIFTY", "bullish", mode);
};

export const detectTelegramChat = async (token: string) => {
    try {
        const response = await api.post('/settings/telegram/detect', { bot_token: token });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const getMiraeSettings = async () => {
    try {
        const response = await api.get('/settings/mirae');
        return response.data;
    } catch (error) {
        return { user_id: '', password: '', api_key: '', enabled: false };
    }
};

export const saveMiraeSettings = async (settings: any) => {
    try {
        const response = await api.post('/settings/mirae', settings);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const getMiraePositions = async () => {
    try {
        const response = await api.get('/mirae/positions');
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const getMiraeFunds = async () => {
    try {
        const response = await api.get('/mirae/funds');
        return response.data;
    } catch (error) {
        console.error('Mirae Funds Error', error);
        return null;
    }
};

// Mirae F&O / Option Chain Speed APIs
export const getMiraeExpiryDates = async (instrument_key: string) => {
    try {
        const response = await api.get('/mirae/options/expiry', { params: { instrument_key } });
        return response.data.data;
    } catch (error) {
        return [];
    }
};

export const getMiraeOptionChain = async (instrument_key: string, expiry_date: string) => {
    try {
        const response = await api.get('/mirae/options/chain', {
            params: { instrument_key, expiry_date }
        });
        return response.data;
    } catch (error) {
        return { data: [], spot_price: 0, totals: { ce: 0, pe: 0 } };
    }
};

export const placeMiraeOrders = async (orders: any[]) => {
    return api.post('/mirae/trade/place_orders', { orders });
};

export const cancelMiraeAllOrders = async () => {
    return api.post('/mirae/trade/cancel_all');
};

export const squareOffMiraeAll = async () => {
    return api.post('/mirae/trade/square_off');
};

export const exitMiraePosition = async (instrument_key: string) => {
    try {
        const response = await api.post('/mirae/trade/exit', { instrument_key });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const getMiraeQuotes = async (instrument_keys: string[]) => {
    try {
        const response = await api.post('/mirae/market/quotes', { instrument_keys });
        return response.data.data || {};
    } catch (error) {
        return {};
    }
};

export const getMiraeUserCharges = async () => {
    try {
        const response = await api.get('/mirae/user/charges');
        return response.data.data || { total: { grand_total: 0, trade_count: 0 }, trades: [] };
    } catch (error) {
        console.error("Mirae Charges Error", error);
        return { total: { grand_total: 0, trade_count: 0 }, trades: [] };
    }
};


export const getGeneralSettings = async () => {
    try {
        const response = await api.get('/settings/general');
        return response.data;
    } catch (error) {
        return { enforce_market_hours: false };
    }
};

export const saveGeneralSettings = async (settings: any) => {
    try {
        const response = await api.post('/settings/general', settings);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const listDeployments = async () => {
    try {
        const response = await api.get('/deploy/list');
        return response.data.data || [];
    } catch (error) {
        return [];
    }
};

export const stopDeployment = async (id: string) => {
    try {
        const response = await api.post(`/deploy/stop/${id}`);
        return response.data;
    } catch (error) {
        return { status: 'error' };
    }
};

export const startDeployment = async (id: string) => {
    try {
        const response = await api.post(`/deploy/start/${id}`);
        return response.data;
    } catch (error) {
        return { status: 'error' };
    }
};

export const deleteDeployment = async (id: string) => {
    try {
        const response = await api.delete(`/deploy/delete/${id}`);
        return response.data;
    } catch (error) {
        return { status: 'error' };
    }
};

export const testDeployTrigger = async (id: string) => {
    try {
        const response = await api.post(`/deploy/test/${id}`);
        return response.data;
    } catch (error) {
        return { status: 'error' };
    }
};

export const getDeploymentLogs = async (id: string) => {
    try {
        const response = await api.get(`/deploy/logs/${id}`);
        return response.data.data || [];
    } catch (error) {
        return [];
    }
};

export const getTelegramSettings = async () => {
    try {
        const response = await api.get('/settings/telegram');
        return response.data;
    } catch (error) {
        return { bot_token: '', chat_id: '', enabled: false };
    }
};

export const saveTelegramSettings = async (settings: any) => {
    try {
        const response = await api.post('/settings/telegram', settings);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const testTelegramSettings = async (settings: any) => {
    try {
        const response = await api.post('/settings/telegram/test', settings);
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const togglePauseDeployments = async () => {
    try {
        const response = await api.post('/settings/general/toggle-pause');
        return response.data;
    } catch (error) {
        return { status: 'error' };
    }
};

// --- Checklist MongoDB Endpoints ---
export const getChecklistRules = async () => {
    try {
        const res = await api.get('/checklist/rules');
        return res.data.rules || [];
    } catch (e) {
        return null;
    }
};

export const saveChecklistRules = async (rules: any[]) => {
    return api.post('/checklist/rules', { rules });
};

export const getChecklistThreshold = async () => {
    try {
        const res = await api.get('/checklist/threshold');
        return res.data.threshold ?? 70;
    } catch (e) {
        return null;
    }
};

export const saveChecklistThreshold = async (threshold: number) => {
    return api.post('/checklist/threshold', { threshold });
};

export const getChecklistJournal = async () => {
    try {
        const res = await api.get('/checklist/journal');
        return res.data.data || [];
    } catch (e) {
        return [];
    }
};

export const addChecklistJournalEntry = async (entry: any) => {
    return api.post('/checklist/journal', entry);
};

export const clearChecklistJournal = async () => {
    return api.delete('/checklist/journal');
};

// --- Market & Graph Analysis Notes Endpoints ---
export interface NiftyDailySnapshot {
    available: boolean;
    source?: string | null;
    date: string;
    open?: number | null;
    high?: number | null;
    low?: number | null;
    close?: number | null;
    prev_close?: number | null;
    change?: number | null;
    change_pct?: number | null;
    range_points?: number | null;
    message?: string;
}

export interface FiiFaoSnapshot {
    available: boolean;
    source?: string | null;
    date: string;
    future_index_long?: number;
    future_index_short?: number;
    future_index_net?: number;
    future_index_net_amount?: number | null;
    future_stock_long?: number;
    future_stock_short?: number;
    future_stock_net?: number;
    future_stock_net_amount?: number | null;
    option_index_call_long?: number;
    option_index_put_long?: number;
    option_index_call_short?: number;
    option_index_put_short?: number;
    option_index_call_net?: number;
    option_index_put_net?: number;
    option_index_net?: number;
    option_index_net_amount?: number | null;
    option_stock_call_long?: number;
    option_stock_put_long?: number;
    option_stock_call_short?: number;
    option_stock_put_short?: number;
    option_stock_net?: number;
    option_stock_net_amount?: number | null;
    cash_buy?: number | null;
    cash_sell?: number | null;
    cash_net?: number | null;
    nifty_close?: number | null;
    nifty_change?: number | null;
    nifty_change_pct?: number | null;
    upstox_categories?: Record<string, {
        buy_amount?: number | null;
        sell_amount?: number | null;
        net_amount?: number | null;
        buy_contracts?: number;
        sell_contracts?: number;
        oi_contracts?: number;
        oi_amount?: number | null;
        total_long_contracts?: number;
        total_short_contracts?: number;
        net_contracts?: number;
        total_call_long_contracts?: number;
        total_put_long_contracts?: number;
        total_call_short_contracts?: number;
        total_put_short_contracts?: number;
    }>;
    message?: string;
}

export interface MarketAnalysisNotePayload {
    date: string;
    bias: string;
    timeframe: string;
    tags: string[];
    support_levels: string;
    resistance_levels: string;
    notes: string;
    nifty?: NiftyDailySnapshot | null;
    fii?: FiiFaoSnapshot | null;
    updated_at?: string;
}

export const getMarketDailySnapshot = async (date: string) => {
    const res = await api.get('/market/daily-snapshot', { params: { date } });
    return res.data as { status: string; date: string; nifty: NiftyDailySnapshot; fii: FiiFaoSnapshot };
};

export const getFiiHistory = async (days = 60, endDate?: string) => {
    const res = await api.get('/market/fii/history', { params: { days, ...(endDate ? { end_date: endDate } : {}) } });
    return res.data as { status: string; source?: string | null; rows: FiiFaoSnapshot[] };
};

export const getMarketAnalysisNotes = async () => {
    try {
        const res = await api.get('/notes/market');
        return (res.data?.data || []) as MarketAnalysisNotePayload[];
    } catch {
        return null;
    }
};

export const saveMarketAnalysisNote = async (note: MarketAnalysisNotePayload) => {
    const res = await api.post('/notes/market', note);
    return res.data;
};

export const deleteMarketAnalysisNote = async (date: string) => {
    const res = await api.delete(`/notes/market/${encodeURIComponent(date)}`);
    return res.data;
};


