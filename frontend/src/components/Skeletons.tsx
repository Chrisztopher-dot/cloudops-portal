import React from "react";

export const ModuleSkeleton: React.FC = () => (
  <div className="space-y-6 animate-pulse">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="kpi-card p-5 space-y-3">
          <div className="flex justify-between">
            <div className="h-3 w-24 rounded bg-slate-800" />
            <div className="h-8 w-8 rounded-lg bg-slate-800" />
          </div>
          <div className="h-8 w-28 rounded bg-slate-800" />
          <div className="h-2 w-full rounded-full bg-slate-800" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="panel-card h-80 p-5 xl:col-span-2">
        <div className="h-4 w-48 rounded bg-slate-800" />
        <div className="mt-6 h-56 w-full rounded-xl bg-slate-900/80" />
      </div>
      <div className="panel-card h-80 p-5 space-y-3">
        <div className="h-4 w-36 rounded bg-slate-800" />
        <div className="h-12 w-full rounded-lg bg-slate-900/80" />
        <div className="h-12 w-full rounded-lg bg-slate-900/80" />
        <div className="h-12 w-full rounded-lg bg-slate-900/80" />
      </div>
    </div>
  </div>
);
