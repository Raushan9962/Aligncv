export default function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 left-1/2 z-[100] max-w-[calc(100vw-32px)] -translate-x-1/2 rounded-xl px-4 py-3 text-center text-[11px] font-semibold text-white shadow-xl transition ${
        toast.type === 'error' ? 'bg-rose-700' : 'bg-slate-800'
      }`}
    >
      {toast.message}
    </div>
  );
}
