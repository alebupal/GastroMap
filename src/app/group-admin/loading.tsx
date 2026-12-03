/** Esqueleto de carga para el panel de administración de grupo. */
export default function GroupAdminLoading() {
  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5 animate-pulse">
        <div className="h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
        <div className="h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
          <div className="lg:col-span-5 h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
        </div>
      </div>
    </div>
  );
}
