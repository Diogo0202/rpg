import type { Metadata } from "next";

import { SharedSheetView } from "../../components/shared-sheet-view";

// Sem índice, sem anúncios, sem analytics e sem referrer: o endereço carrega o token.
export const metadata: Metadata = {
  title: "Ficha compartilhada",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SharedSheetPage() {
  return <SharedSheetView />;
}
