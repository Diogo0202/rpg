import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ConditionPicker } from "./ConditionPicker";
import type { SheetField } from "../../../../../shared/rules/sheet-template.ts";

const field: SheetField = { id: "condicoes", label: "Condições", kind: "collection", required: false, options: [], expression: null };

let saved: string[] = [];
function Form({ initial }: { initial: string[] }) {
  const [items, setItems] = useState(initial);
  saved = items;
  return <ConditionPicker id="c" field={field} value={items} onChange={(_, next) => setItems(next)} />;
}

describe("ConditionPicker", () => {
  it("toggles markers and keeps unknown text removable", () => {
    render(<Form initial={["tonto", "Envenenado"]} />);
    const dazed = screen.getByRole("button", { name: "Tonto" });
    expect(dazed).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Cego" }));
    expect(saved).toEqual(["tonto", "Envenenado", "Cego"]);
    fireEvent.click(dazed);
    fireEvent.click(screen.getByRole("button", { name: "Remover Envenenado" }));
    expect(saved).toEqual(["Cego"]);
    expect(dazed).toHaveAttribute("aria-pressed", "false");
  });
});
