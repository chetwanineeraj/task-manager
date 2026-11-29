import React, { useState } from 'react';
import { MultiHorizonView } from './MultiHorizonView';
import { CalendarBuildView } from './CalendarBuildView';
import { Layers, CalendarCheck } from 'lucide-react';

export const MonthViewContainer: React.FC = () => {
  const [subTab, setSubTab] = useState<'rollup' | 'build'>('rollup');

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Sub-tab navigation bar for Month Horizon */}
      <div className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2">
        <div className="max-w-7xl mx-auto flex items-center space-x-2">
          <span className="text-xs font-mono text-slate-500 mr-2">Month Sub-Modules:</span>
          <button
            onClick={() => setSubTab('rollup')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              subTab === 'rollup'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>FR-4.2 Operational Rollup (Clubbed Tasks & Routine Counts)</span>
          </button>
          <button
            onClick={() => setSubTab('build')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              subTab === 'build'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>FR-6 Month View (Build) — Define Day Types & Holidays</span>
          </button>
        </div>
      </div>

      {/* Render selected sub-module */}
      <div className="flex-1 overflow-y-auto">
        {subTab === 'rollup' ? <MultiHorizonView initialHorizon="month" /> : <CalendarBuildView />}
      </div>
    </div>
  );
};
