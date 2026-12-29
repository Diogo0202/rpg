import { notFound } from "next/navigation";

import { MorkBorgFixture } from "../../../components/mork-borg-fixture";

// Mesa de conferência das regras do MÖRK BORG; nunca é servida em produção.
export default function MorkBorgDevPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <MorkBorgFixture />;
}
