import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { articlePanel } from "@/components/journalist/article-ui";

export const dashboardAction = "inline-flex min-h-11 items-center justify-center rounded-lg border border-[#DCE6F1] px-3 py-2 text-sm font-semibold hover:bg-[#F4F8FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8B] disabled:opacity-50";
export const dashboardActionFocus = "min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8B]";
export const dashboardCardList = "divide-y divide-[#E8EEF5]";
export const dashboardCard = "min-w-0 space-y-2 p-3 [overflow-wrap:anywhere] sm:p-4";
export const dashboardCardMeta = "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-[#536782]";
export const dashboardFilters = "@container border-b border-[#E0E8F2] p-3 sm:p-5";
export const dashboardFilterFields = "grid min-w-0 grid-cols-2 items-end gap-2 [&_input]:min-h-11 [&_select]:min-h-11 @min-[44rem]:flex @min-[44rem]:flex-wrap @min-[44rem]:gap-3";
export const dashboardSearch = "col-span-2 flex min-w-0 items-end gap-2 @min-[44rem]:flex-1";

export function DashboardStatistics({ metrics, valueFor }) {
  return <section aria-label="Article statistics" className="@container mb-4 sm:mb-8">
    <div className="grid grid-cols-1 gap-2 @min-[16rem]:grid-cols-2 @min-[32rem]:gap-4 @min-[54rem]:grid-cols-4">
      {metrics.map(([label, key, icon, color], index) => (
        <div key={key} className={`${articlePanel} flex items-start justify-between gap-1.5 p-2.5 @min-[32rem]:gap-2 @min-[32rem]:p-5`}>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-xs font-medium leading-4 text-[#536782] @min-[32rem]:text-sm @min-[32rem]:leading-5">{label}</h2>
            <p className="mt-1 text-lg font-bold tabular-nums tracking-tight @min-[32rem]:mt-3 @min-[32rem]:text-3xl">{valueFor(key, index) ?? "—"}</p>
          </div>
          <span className={`grid size-6 shrink-0 place-items-center rounded-lg text-xs @min-[32rem]:size-11 @min-[32rem]:text-base ${color}`}>
            <FontAwesomeIcon icon={icon} aria-hidden="true" />
          </span>
        </div>
      ))}
    </div>
  </section>;
}
