import { notFound } from "next/navigation";

import { StateFxFixture } from "../../../components/state-fx-fixture";

// Gallery of every state effect for visual checks; never served in production builds.
export default function StateFxDevPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <StateFxFixture />;
}
