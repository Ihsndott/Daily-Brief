import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleInfo, faNewspaper, faSpinner } from "@fortawesome/free-solid-svg-icons";

export default function NewsState({ children, loading = false, empty = false }) {
  return <p role={loading ? "status" : undefined} className="flex items-start gap-3 rounded-lg border border-[#DCE6F1] bg-white p-4 text-sm leading-6 text-[#304867] sm:p-5">
    <FontAwesomeIcon icon={loading ? faSpinner : empty ? faNewspaper : faCircleInfo} aria-hidden="true"
      className={`mt-1 shrink-0 text-[#536782] ${loading ? "motion-safe:animate-spin" : ""}`} />
    <span>{children}</span>
  </p>;
}
