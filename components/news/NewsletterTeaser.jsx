import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEnvelope } from "@fortawesome/free-solid-svg-icons";
import SubscribeForm from "@/components/newsletter/SubscribeForm";

export default function NewsletterTeaser() {
  return <div className="mt-3 rounded-md border border-[#D8E5F3] bg-[#E2EAF4] p-3 text-[#071B3B]">
    <h3 className="flex items-center gap-2 text-sm font-bold"><FontAwesomeIcon icon={faEnvelope} className="text-lg" /> Get the Latest Updates</h3>
    <p className="ml-7 mt-2 text-xs leading-relaxed text-[#456080]">Subscribe to our newsletter for daily news and exclusive insights.</p>
    <SubscribeForm formClassName="mt-3 flex gap-2"
      inputClassName="w-full min-w-0 flex-1 rounded border border-[#CAD9EA] bg-white px-2 py-2 text-xs outline-none focus:border-[#071B3B]"
      buttonClassName="rounded bg-[#E7192D] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#C81025]">
      Subscribe
    </SubscribeForm>
  </div>;
}
