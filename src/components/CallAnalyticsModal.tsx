import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  BarChart3,
  Clock,
  Calendar,
  Video,
  Phone,
  PhoneCall,
  CheckCircle2,
  XCircle,
  Activity,
  Users,
  RefreshCw,
  X,
  TrendingUp,
  Award,
  ShieldCheck,
  Flame,
} from 'lucide-react';
import { CallAnalyticsReport } from '../db/callRecords';
import { formatCallDuration } from '../utils/formatTime';

interface CallAnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLogs?: () => void;
}

const PIE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444'];
const TYPE_COLORS = { video: '#8b5cf6', voice: '#06b6d4' };

export const CallAnalyticsModal: React.FC<CallAnalyticsModalProps> = ({
  isOpen,
  onClose,
  onOpenLogs,
}) => {
  const [data, setData] = useState<CallAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'timing' | 'team'>('overview');
  const [filterType, setFilterType] = useState<'all' | 'video' | 'voice'>('all');

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/calls/analytics');
      if (!res.ok) throw new Error('Failed to load call analytics data');
      const json: CallAnalyticsReport = await res.json();
      setData(json);
    } catch (err: any) {
      console.warn('Error fetching analytics:', err);
      setError(err.message || 'Could not connect to Call Analytics service');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchAnalytics();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const summary = data?.summary || {
    totalCalls: 0,
    completedCalls: 0,
    missedCalls: 0,
    rejectedCalls: 0,
    totalDurationSeconds: 0,
    avgDurationSeconds: 0,
    videoCallsCount: 0,
    voiceCallsCount: 0,
    completionRate: 100,
  };

  // Find peak hour and day
  const peakHourItem = data?.peakActivityByHour
    ? [...data.peakActivityByHour].sort((a, b) => b.callCount - a.callCount)[0]
    : null;

  const peakDayItem = data?.activityByDayOfWeek
    ? [...data.activityByDayOfWeek].sort((a, b) => b.callCount - a.callCount)[0]
    : null;

  // Filter daily trends if needed
  const displayDailyTrends = (data?.dailyTrends || []).map((t) => ({
    ...t,
    calls: filterType === 'video' ? t.videoCalls : filterType === 'voice' ? t.voiceCalls : t.calls,
  }));

  // Call status pie data
  const statusPieData = [
    { name: 'Completed', value: summary.completedCalls, color: '#10b981' },
    { name: 'Missed', value: summary.missedCalls, color: '#f59e0b' },
    { name: 'Rejected', value: summary.rejectedCalls, color: '#ef4444' },
  ].filter((item) => item.value > 0);

  // Call type pie data
  const typePieData = [
    { name: 'Video Calls', value: summary.videoCallsCount, color: '#8b5cf6' },
    { name: 'Voice Calls', value: summary.voiceCallsCount, color: '#06b6d4' },
  ].filter((item) => item.value > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden text-slate-800 flex flex-col h-[92vh] max-h-[920px]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                  Team Call Analytics
                </h3>
                <span className="text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-indigo-600" />
                  Cloud SQL Powered
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Call duration, volume frequency & peak team activity dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenLogs && (
              <button
                type="button"
                onClick={onOpenLogs}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors shadow-2xs"
              >
                <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
                View Call Logs
              </button>
            )}
            <button
              type="button"
              onClick={fetchAnalytics}
              disabled={loading}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
              title="Refresh Analytics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs & Controls */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'overview'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Duration & Volume
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'timing'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Peak Activity Times
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'team'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Team Leaderboard
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Filter Type:</span>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setFilterType('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                  filterType === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Calls
              </button>
              <button
                type="button"
                onClick={() => setFilterType('video')}
                className={`px-2 py-1 rounded-md font-medium transition-all flex items-center gap-1 ${
                  filterType === 'video'
                    ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Video className="w-3 h-3 text-purple-600" />
                Video
              </button>
              <button
                type="button"
                onClick={() => setFilterType('voice')}
                className={`px-2 py-1 rounded-md font-medium transition-all flex items-center gap-1 ${
                  filterType === 'voice'
                    ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Phone className="w-3 h-3 text-cyan-600" />
                Voice
              </button>
            </div>
          </div>
        </div>

        {/* Modal Body / Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-slate-50/50">
          {error && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-amber-800 text-xs flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={fetchAnalytics}
                className="px-2 py-1 bg-white border border-amber-300 rounded-lg font-semibold hover:bg-amber-100 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Key KPI Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {/* Total Duration */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-indigo-200 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold">Total Duration</span>
                <Clock className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900">
                {formatCallDuration(summary.totalDurationSeconds)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-emerald-500" />
                <span>Across {summary.totalCalls} team calls</span>
              </div>
            </div>

            {/* Total Calls */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-indigo-200 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold">Call Frequency</span>
                <Activity className="w-4 h-4 text-sky-500" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900">
                {summary.totalCalls} <span className="text-sm font-normal text-slate-500">calls</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-purple-500" />
                <span>{summary.videoCallsCount} video</span>
                <span className="inline-block w-2 h-2 rounded-full bg-cyan-500 ml-1" />
                <span>{summary.voiceCallsCount} voice</span>
              </div>
            </div>

            {/* Average Duration */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-indigo-200 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold">Avg Call Length</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900">
                {summary.avgDurationSeconds > 0
                  ? formatCallDuration(summary.avgDurationSeconds)
                  : '00:00'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                For completed sessions
              </div>
            </div>

            {/* Completion Rate */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-indigo-200 transition-all">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-semibold">Completion Rate</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900">
                {summary.completionRate}%
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <span className="text-emerald-600 font-medium">{summary.completedCalls} answered</span>
                {summary.missedCalls > 0 && (
                  <span className="text-amber-600 font-medium">({summary.missedCalls} missed)</span>
                )}
              </div>
            </div>
          </div>

          {/* TAB 1: OVERVIEW (Duration & Volume) */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Daily Calls & Duration Trends Chart */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-indigo-600" />
                      Daily Call Volume & Duration Trends
                    </h4>
                    <p className="text-xs text-slate-500">
                      Tracking active communications and talk-time minutes across recent days
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-slate-600">
                      <span className="w-3 h-3 rounded-sm bg-indigo-600 inline-block" />
                      Calls Volume
                    </span>
                    <span className="flex items-center gap-1.5 font-medium text-slate-600">
                      <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
                      Duration (Mins)
                    </span>
                  </div>
                </div>

                <div className="h-64 sm:h-72 w-full">
                  {displayDailyTrends.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={displayDailyTrends}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="colorCalls" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                          </linearGradient>
                          <linearGradient id="colorDuration" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis
                          dataKey="date"
                          stroke="#94a3b8"
                          fontSize={11}
                          tickLine={false}
                          tickFormatter={(val) => {
                            try {
                              const d = new Date(val);
                              return `${d.getMonth() + 1}/${d.getDate()}`;
                            } catch {
                              return val;
                            }
                          }}
                        />
                        <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderRadius: '12px',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="calls"
                          name="Calls Count"
                          stroke="#6366f1"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#colorCalls)"
                        />
                        <Area
                          type="monotone"
                          dataKey="durationMinutes"
                          name="Total Minutes"
                          stroke="#10b981"
                          strokeWidth={2}
                          fillOpacity={1}
                          fill="url(#colorDuration)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                      No call history recorded yet. Start a team call to generate live data!
                    </div>
                  )}
                </div>
              </div>

              {/* 2-Column: Duration Bracket Distribution & Call Type Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Duration Bracket Distribution */}
                <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                  <h4 className="font-bold text-slate-900 text-sm mb-1 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    Call Length Distribution
                  </h4>
                  <p className="text-xs text-slate-500 mb-4">
                    Categorization by duration length
                  </p>

                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data?.durationDistribution || []}
                        margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="bracket" stroke="#94a3b8" fontSize={10} tickLine={false} />
                        <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderRadius: '12px',
                            border: '1px solid #e2e8f0',
                            fontSize: '12px',
                          }}
                        />
                        <Bar
                          dataKey="count"
                          name="Calls"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Call Status & Modality Breakdown */}
                <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col">
                  <h4 className="font-bold text-slate-900 text-sm mb-1 flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-indigo-600" />
                    Modality & Success Ratio
                  </h4>
                  <p className="text-xs text-slate-500 mb-4">
                    Video vs Audio and Completion breakdown
                  </p>

                  <div className="flex-1 flex flex-col sm:flex-row items-center justify-around gap-4 min-h-[200px]">
                    {/* Status Pie */}
                    <div className="flex flex-col items-center">
                      <div className="w-32 h-32 relative">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={statusPieData}
                              innerRadius={36}
                              outerRadius={56}
                              paddingAngle={4}
                              dataKey="value"
                            >
                              {statusPieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-xs font-bold text-slate-800">
                            {summary.completionRate}%
                          </span>
                          <span className="text-[9px] text-slate-400">Success</span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-700 mt-1">Status</span>
                    </div>

                    {/* Modality Pie */}
                    <div className="flex flex-col items-center">
                      <div className="w-32 h-32 relative">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={typePieData}
                              innerRadius={36}
                              outerRadius={56}
                              paddingAngle={4}
                              dataKey="value"
                            >
                              {typePieData.map((entry, index) => (
                                <Cell key={`cell-type-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-xs font-bold text-slate-800">
                            {summary.videoCallsCount + summary.voiceCallsCount}
                          </span>
                          <span className="text-[9px] text-slate-400">Total</span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-700 mt-1">Type</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PEAK ACTIVITY TIMES */}
          {activeTab === 'timing' && (
            <div className="space-y-6">
              {/* Highlight Cards for Peak Moments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 p-4 rounded-3xl border border-indigo-200">
                  <div className="flex items-center gap-2 text-indigo-700 mb-1">
                    <Flame className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-bold uppercase tracking-wider">Peak Hour of the Day</span>
                  </div>
                  <div className="text-2xl font-black text-indigo-950">
                    {peakHourItem && peakHourItem.callCount > 0
                      ? `${peakHourItem.hour} - ${String(Number(peakHourItem.hourNumber) + 1).padStart(2, '0')}:00`
                      : 'N/A'}
                  </div>
                  <p className="text-xs text-indigo-800/80 mt-1">
                    {peakHourItem?.callCount || 0} calls recorded during this prime collaborative window
                  </p>
                </div>

                <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 p-4 rounded-3xl border border-emerald-200">
                  <div className="flex items-center gap-2 text-emerald-700 mb-1">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold uppercase tracking-wider">Most Active Weekday</span>
                  </div>
                  <div className="text-2xl font-black text-emerald-950">
                    {peakDayItem && peakDayItem.callCount > 0
                      ? `${peakDayItem.day}days`
                      : 'N/A'}
                  </div>
                  <p className="text-xs text-emerald-800/80 mt-1">
                    Accounting for {peakDayItem?.callCount || 0} calls and {Math.round(peakDayItem?.totalDurationMinutes || 0)} minutes of talk time
                  </p>
                </div>
              </div>

              {/* 24-Hour Peak Activity Distribution */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                      <Clock className="w-4 h-4 text-indigo-600" />
                      24-Hour Team Activity Distribution
                    </h4>
                    <p className="text-xs text-slate-500">
                      Call frequency plotted by hour of day (00:00 to 23:00) to identify team collaboration peaks
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                    Local Timezone
                  </span>
                </div>

                <div className="h-64 sm:h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data?.peakActivityByHour || []}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="hour"
                        stroke="#94a3b8"
                        fontSize={10}
                        tickLine={false}
                        interval={2}
                      />
                      <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="callCount"
                        name="Calls"
                        fill="#6366f1"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Day of Week Activity Distribution */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                <h4 className="font-bold text-slate-900 text-sm mb-1 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  Weekly Distribution (Sunday - Saturday)
                </h4>
                <p className="text-xs text-slate-500 mb-4">
                  Identify busiest weekdays for standups, reviews, and sync calls
                </p>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data?.activityByDayOfWeek || []}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="callCount"
                        name="Calls"
                        fill="#06b6d4"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TEAM LEADERBOARD */}
          {activeTab === 'team' && (
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div>
                <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" />
                  Team Collaboration Leaderboard
                </h4>
                <p className="text-xs text-slate-500">
                  Top teammates by call count and total active voice & video talk time
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Rank</th>
                      <th className="py-2.5 px-3">Teammate</th>
                      <th className="py-2.5 px-3">Calls Initiated / Participated</th>
                      <th className="py-2.5 px-3">Total Minutes</th>
                      <th className="py-2.5 px-3">Engagement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {(data?.topParticipants || []).map((participant, index) => {
                      const maxMinutes = data?.topParticipants[0]?.totalDurationMinutes || 1;
                      const percentage = Math.round(
                        (participant.totalDurationMinutes / maxMinutes) * 100
                      );

                      return (
                        <tr key={participant.name} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3">
                            {index === 0 ? (
                              <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-700 font-bold inline-flex items-center justify-center text-[10px]">
                                1
                              </span>
                            ) : index === 1 ? (
                              <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold inline-flex items-center justify-center text-[10px]">
                                2
                              </span>
                            ) : index === 2 ? (
                              <span className="w-5 h-5 rounded-full bg-amber-800/10 text-amber-900 font-bold inline-flex items-center justify-center text-[10px]">
                                3
                              </span>
                            ) : (
                              <span className="text-slate-400 font-mono text-xs">{index + 1}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-900 flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs uppercase">
                              {participant.name.charAt(0)}
                            </div>
                            <span>{participant.name}</span>
                          </td>
                          <td className="py-3 px-3 font-medium">
                            {participant.callCount} calls
                          </td>
                          <td className="py-3 px-3 font-semibold text-indigo-700">
                            {participant.totalDurationMinutes} mins
                          </td>
                          <td className="py-3 px-3 w-40">
                            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className="bg-indigo-600 h-full rounded-full transition-all"
                                style={{ width: `${Math.max(8, percentage)}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {(!data?.topParticipants || data.topParticipants.length === 0) && (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    No team members logged yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Cloud SQL PostgreSQL Database synced in region asia-southeast1</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors shadow-2xs"
          >
            Close Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
