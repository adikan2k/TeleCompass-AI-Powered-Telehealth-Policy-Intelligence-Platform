import type { Metadata } from "next";

import { ChangesApp } from "@/components/changes-app";
import { PageIntro } from "@/components/page-intro";
import { pageMetadata } from "@/lib/meta";

const description =
  "Pick the states you serve and your line of care. See what changed in the policy since the last " +
  "copy, which rule changes a person approved, and which rules start or end soon.";

export const metadata: Metadata = pageMetadata(
  "What changed for you",
  "TeleCompass: what changed for you",
  description,
);

export default function Page() {
  return (
    <div className="space-y-10">
      <PageIntro title="What changed for you">
        Each month the policy page is copied again and compared with the last copy. A change becomes a
        proposed rule, and it reaches the answers only once a person approves it. Rules with an end date are
        listed before they end.
      </PageIntro>
      <ChangesApp />
    </div>
  );
}
