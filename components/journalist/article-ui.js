export const articleStatusLabels = {
  draft: "Draft",
  pending_review: "Pending Review",
  changes_requested: "Changes Requested",
  approved: "Approved",
  published: "Published",
  rejected: "Rejected",
};

export const articlePanel = "min-w-0 rounded-xl border border-[#E0E8F2] bg-white shadow-sm";
export const articleField = "w-full rounded-lg border border-[#B8C7DB] bg-white px-3 py-2 text-sm text-[#071B3B] disabled:bg-[#F4F8FC] focus-visible:outline-2 focus-visible:outline-[#174A8B]";
export const articleButton = "rounded-lg border border-[#DCE6F1] px-3 py-2 text-sm font-semibold hover:bg-[#F4F8FC] disabled:opacity-50";
export const primaryArticleButton = "rounded-lg bg-[#E7192D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#C91427] disabled:opacity-50";

export const articleDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo",
});
