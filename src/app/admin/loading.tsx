/** Esqueleto de carga para el panel de administración global. */
export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5 animate-pulse">
        <div className="h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
            />
          ))}
        </div>
        <div className="h-80 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
      </div>
    </div>
  );
}
