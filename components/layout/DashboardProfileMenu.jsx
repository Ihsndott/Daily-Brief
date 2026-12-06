"use client";

export default function DashboardProfileMenu({ initials, role, onLogout }) {
  return <details className="relative shrink-0" onKeyDown={event => {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  }}>
    <summary aria-label={`${role} profile menu`}
      className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full bg-[#DCE6F1] text-xs font-bold text-[#071B3B] [&::-webkit-details-marker]:hidden">
      {initials}
    </summary>
    <div className="absolute right-0 top-full mt-2 w-36 rounded-lg border border-[#E0E8F2] bg-white p-2 text-sm text-[#071B3B] shadow-lg">
      <p className="px-2 py-1 font-semibold">{role}</p>
      <button type="button" className="w-full rounded px-2 py-1 text-left hover:bg-[#F4F8FC]" onClick={onLogout}>Sign out</button>
    </div>
  </details>;
}
