import { notFound } from "next/navigation";
import { ConditionFxGallery } from "../../../components/condition-fx-gallery";

export default function ConditionFxPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ConditionFxGallery />;
}
