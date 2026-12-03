/** Esqueleto de carga inicial para la vista explorador principal. */
export default function HomeLoading() {
  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-5 animate-pulse">
        {/* Cabecera */}
        <div className="h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
        {/* Buscador y chips */}
        <div className="h-24 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800" />
        {/* Split-view Tarjetas + Mapa */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3 order-2 lg:order-1">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
              />
            ))}
          </div>
          <div className="lg:col-span-7 order-1 lg:order-2">
            <div className="h-[55vh] lg:h-[68vh] rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800" />
          </div>
        </div>
      </div>
    </div>
  );
}
