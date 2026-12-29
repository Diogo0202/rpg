import { useEffect, useId, useState, type ReactNode } from "react";
import { preparePortrait } from "../../../../frontend/lib/portrait-prepare";
import { initials } from "../../../../frontend/lib/portraits";

/** Retrato redondo; as iniciais aparecem sem foto ou quando a imagem não carrega. */
export function PortraitImage({
  url,
  name,
  className = "size-[52px]",
}: {
  url?: string | null;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return url && url !== failed ? (
    <img
      src={url}
      alt={`Retrato de ${name || "personagem"}`}
      className={`${className} rounded-full object-cover`}
      onError={() => setFailed(url)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${className} grid place-items-center rounded-full bg-secondary text-xl font-semibold text-secondary-foreground`}
    >
      {initials(name)}
    </span>
  );
}

/** URL local de uma foto ainda em memória, liberada quando ela sai da tela. */
export function useObjectUrl(photo: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const next = photo ? (URL.createObjectURL?.(photo) ?? null) : null;
    setUrl(next);
    return () => {
      if (next) URL.revokeObjectURL?.(next);
    };
  }, [photo]);
  return url;
}

type Props = {
  /** Recebe a foto já recortada, reduzida e sem metadados. */
  onPick: (photo: Blob) => void | Promise<void>;
  disabled?: boolean;
  label?: string;
  children?: ReactNode;
};

export function PortraitField({ onPick, disabled, label = "Foto do personagem", children }: Props) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      await onPick(await preparePortrait(file));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Não foi possível preparar a foto.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {children}
      <div className="min-w-0 space-y-1">
        <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
          {label}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || busy}
          className="block w-full text-sm text-ink"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {busy && (
          <p role="status" className="text-sm text-ink-muted">
            Preparando a foto…
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
