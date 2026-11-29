import { useEffect, useState } from "react";
import { V20_BOOKS, readBooks, setBook, type BookChoice } from "../../../../shared/v20/sources";
import { getSupabaseAuth } from "@/lib/nexus/auth";

type Props = { campaignId?: string; canManage?: boolean };

export function V20SupplementsPanel(props: Props) {
  return <Library key={props.campaignId ?? "local"} {...props} />;
}

function Library({ campaignId, canManage }: Props) {
  const [choices, setChoices] = useState<BookChoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    async function load() {
      if (!campaignId) return;
      const client = getSupabaseAuth();
      if (!client) throw new Error("Conecte a campanha para consultar os livros.");
      const result = await readBooks(client.rpc.bind(client), campaignId);
      if (current) setChoices(result);
    }
    load().catch((reason) => { if (current) setError(String(reason.message ?? reason)); });
    return () => { current = false; };
  }, [campaignId]);

  async function toggle(sourceId: string, enabled: boolean) {
    if (!campaignId || busy) return;
    setBusy(true);
    setError("");
    try {
      const client = getSupabaseAuth();
      if (!client) throw new Error("Conecte a campanha para editar os livros.");
      await setBook(client.rpc.bind(client), campaignId, sourceId, enabled);
      setChoices((rows) => rows.map((row) => row.source_id === sourceId ? { ...row, enabled } : row));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao salvar o livro.");
    } finally {
      setBusy(false);
    }
  }

  return <details className="parchment p-4">
    <summary>Livros da campanha</summary>
    <p>O livro básico está ativo. Os suplementos listados aguardam conferência das regras.</p>
    {error && <p role="alert">{error}</p>}
    <ul>{V20_BOOKS.filter((book) => book.id !== "v20-core").map((book) => {
      const choice = choices.find((row) => row.source_id === book.id);
      return <li key={book.id}><label>
        <input type="checkbox" checked={choice?.enabled ?? false} disabled={busy || !choice?.can_manage || canManage === false}
          onChange={(event) => void toggle(book.id, event.target.checked)} /> {book.label}
      </label></li>;
    })}</ul>
  </details>;
}
