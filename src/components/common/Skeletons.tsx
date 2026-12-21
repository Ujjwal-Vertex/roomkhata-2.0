import React from 'react';
import { useTheme } from '../../context/ThemeContext';

/**
 * Shimmering skeleton matching the exact layout of the Expense List items.
 */
export const ExpenseListSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => {
  const { isDark } = useTheme();

  return (
    <div className="space-y-3" aria-label="Loading expenses..." role="status">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={`rounded-2xl p-4 sm:p-5 border transition-all animate-shimmer ${
            isDark
              ? 'bg-slate-900/80 border-slate-800'
              : 'bg-white border-blue-100 shadow-[0_4px_16px_rgba(37,99,235,0.04)]'
          }`}
          style={{ animationDelay: `${index * 150}ms` }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Left: Category Icon & Details Skeleton */}
            <div className="flex items-start gap-3.5 min-w-0">
              {/* Category Icon Placeholder */}
              <div
                className={`w-11 h-11 rounded-2xl shrink-0 ${
                  isDark ? 'bg-slate-800/80' : 'bg-blue-100/70'
                }`}
              />

              <div className="space-y-2 flex-1 min-w-0">
                {/* Title and Category pill */}
                <div className="flex items-center gap-2">
                  <div
                    className={`h-4.5 rounded-lg w-36 sm:w-48 ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    className={`h-4 rounded-full w-16 ${
                      isDark ? 'bg-slate-800/60' : 'bg-blue-100/60'
                    }`}
                  />
                </div>

                {/* Subtitle / Payer & Date */}
                <div className="flex items-center gap-2">
                  <div
                    className={`h-3.5 rounded w-24 ${
                      isDark ? 'bg-slate-800/60' : 'bg-slate-200/80'
                    }`}
                  />
                  <div
                    className={`w-1.5 h-1.5 rounded-full ${
                      isDark ? 'bg-slate-800' : 'bg-slate-300'
                    }`}
                  />
                  <div
                    className={`h-3.5 rounded w-20 ${
                      isDark ? 'bg-slate-800/60' : 'bg-slate-200/80'
                    }`}
                  />
                </div>

                {/* Notes or Split placeholder */}
                <div
                  className={`h-3 rounded w-28 ${
                    isDark ? 'bg-slate-800/40' : 'bg-slate-100'
                  }`}
                />
              </div>
            </div>

            {/* Right: Amount & Action Buttons Skeleton */}
            <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-800/50">
              <div className="text-left sm:text-right space-y-1">
                <div
                  className={`h-6 rounded-lg w-24 ml-auto ${
                    isDark ? 'bg-slate-800' : 'bg-blue-200/70'
                  }`}
                />
                <div
                  className={`h-3 rounded w-28 ml-auto ${
                    isDark ? 'bg-slate-800/60' : 'bg-slate-200/70'
                  }`}
                />
              </div>

              {/* Action buttons placeholder */}
              <div className="flex items-center gap-1">
                <div
                  className={`w-8 h-8 rounded-xl ${
                    isDark ? 'bg-slate-800/60' : 'bg-slate-100'
                  }`}
                />
                <div
                  className={`w-8 h-8 rounded-xl ${
                    isDark ? 'bg-slate-800/60' : 'bg-slate-100'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Shimmering skeleton matching the exact layout of the Job Attendance and Salary sheets.
 */
export const JobAttendanceSkeleton: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <div className="space-y-6" aria-label="Loading attendance records..." role="status">
      {/* 1. Month Selector & Member Switcher Skeleton */}
      <div
        className={`rounded-2xl p-4 border animate-shimmer ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-blue-100 shadow-sm'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className={`w-9 h-9 rounded-xl ${isDark ? 'bg-slate-800' : 'bg-blue-100'}`} />
            <div className={`h-6 rounded-lg w-40 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
            <div className={`w-9 h-9 rounded-xl ${isDark ? 'bg-slate-800' : 'bg-blue-100'}`} />
          </div>

          <div className="flex items-center gap-2">
            <div className={`h-8 rounded-xl w-24 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`} />
            <div className={`h-8 rounded-xl w-24 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`} />
          </div>
        </div>
      </div>

      {/* 2. Top Metric Cards (Present, Weekly Off, Hours, Salary) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={`rounded-2xl p-4 border animate-shimmer ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-blue-100 shadow-sm'
            }`}
            style={{ animationDelay: `${i * 120}ms` }}
          >
            <div className="flex items-center justify-between mb-2">
              <div
                className={`h-3 rounded w-16 ${
                  isDark ? 'bg-slate-800/80' : 'bg-slate-200'
                }`}
              />
              <div
                className={`w-6 h-6 rounded-lg ${
                  isDark ? 'bg-slate-800' : 'bg-blue-100'
                }`}
              />
            </div>
            <div
              className={`h-7 rounded-lg w-20 mb-1.5 ${
                isDark ? 'bg-slate-800' : 'bg-slate-300'
              }`}
            />
            <div
              className={`h-3 rounded w-24 ${
                isDark ? 'bg-slate-800/60' : 'bg-slate-100'
              }`}
            />
          </div>
        ))}
      </div>

      {/* 3. Attendance Table / List Rows Skeleton */}
      <div
        className={`rounded-3xl border overflow-hidden p-4 sm:p-5 animate-shimmer ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-blue-100 shadow-sm'
        }`}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/60">
          <div className={`h-4.5 rounded w-36 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
          <div className={`h-4 rounded w-20 ${isDark ? 'bg-slate-800/60' : 'bg-blue-100'}`} />
        </div>

        <div className="space-y-2.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className={`p-3 rounded-2xl flex items-center justify-between gap-3 border ${
                isDark
                  ? 'bg-slate-800/40 border-slate-800/60'
                  : 'bg-slate-50 border-blue-50'
              }`}
              style={{ animationDelay: `${i * 100}ms` }}
            >
              {/* Date & Day */}
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    isDark ? 'bg-slate-800' : 'bg-blue-100'
                  }`}
                />
                <div className="space-y-1">
                  <div
                    className={`h-3.5 rounded w-24 ${
                      isDark ? 'bg-slate-700' : 'bg-slate-300'
                    }`}
                  />
                  <div
                    className={`h-3 rounded w-16 ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  />
                </div>
              </div>

              {/* Status Badge */}
              <div
                className={`h-6 rounded-full w-20 ${
                  isDark ? 'bg-slate-800' : 'bg-blue-100'
                }`}
              />

              {/* Hours */}
              <div
                className={`hidden sm:block h-4 rounded w-14 ${
                  isDark ? 'bg-slate-800' : 'bg-slate-200'
                }`}
              />

              {/* Pay amount */}
              <div
                className={`h-5 rounded-lg w-20 text-right ${
                  isDark ? 'bg-slate-800' : 'bg-emerald-100'
                }`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Shimmering skeleton for Room Initial Data Sync.
 */
export const RoomSyncSkeleton: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <div
      className={`min-h-screen p-4 sm:p-8 flex flex-col justify-start max-w-7xl mx-auto space-y-6 ${
        isDark ? 'bg-[#090D14] text-white' : 'bg-[#EEF2F7] text-slate-900'
      }`}
      aria-label="Synchronizing Room Khata..."
      role="status"
    >
      {/* Top Banner Skeleton */}
      <div className="ios-glass-card rounded-3xl p-6 animate-shimmer">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className={`h-7 rounded-xl w-48 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
            <div className={`h-4 rounded-lg w-64 ${isDark ? 'bg-slate-800/60' : 'bg-slate-100'}`} />
          </div>
          <div className="flex gap-2">
            <div className={`h-9 rounded-xl w-28 ${isDark ? 'bg-slate-800' : 'bg-emerald-100'}`} />
            <div className={`h-9 rounded-xl w-28 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`} />
          </div>
        </div>
      </div>

      {/* 4 Bento Summary Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="ios-glass-card rounded-3xl p-5 animate-shimmer space-y-4"
            style={{ animationDelay: `${i * 120}ms` }}
          >
            <div className="flex justify-between items-center">
              <div className={`w-9 h-9 rounded-2xl ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`} />
              <div className={`h-4 rounded-full w-14 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`} />
            </div>
            <div className={`h-8 rounded-xl w-32 ${isDark ? 'bg-slate-800' : 'bg-slate-300'}`} />
            <div className={`h-4 rounded w-44 ${isDark ? 'bg-slate-800/60' : 'bg-slate-100'}`} />
          </div>
        ))}
      </div>

      {/* Expense List Items Skeleton */}
      <div className="space-y-3">
        <div className={`h-5 rounded-lg w-36 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
        <ExpenseListSkeleton count={3} />
      </div>
    </div>
  );
};
