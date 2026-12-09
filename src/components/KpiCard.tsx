import React from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  subtext: string;
  accent?: 'slate' | 'green' | 'amber' | 'neutral';
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtext,
  accent = 'neutral',
  onClick,
}) => {
  const topBorderClass =
    accent === 'green'
      ? 'border-t-2 border-t-[#248A5A] dark:border-t-emerald-500'
      : accent === 'amber'
        ? 'border-t-2 border-t-[#D98A22] dark:border-t-amber-500'
        : accent === 'slate'
          ? 'border-t-2 border-t-slate-400 dark:border-t-slate-600'
          : '';

  const content = (
    <>
      <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
        {label}
      </div>
      <div className="mt-1.5 text-[24px] sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums leading-none">
        {value}
      </div>
      <div className="mt-2 text-[12px] text-slate-600 dark:text-slate-400 leading-snug">
        {subtext}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`group w-full text-left bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ${topBorderClass} rounded-xl px-4 py-3.5 transition-all duration-150 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 cursor-pointer`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`w-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ${topBorderClass} rounded-xl px-4 py-3.5`}
    >
      {content}
    </div>
  );
};
