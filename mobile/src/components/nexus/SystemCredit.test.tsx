import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SHADOWLORDS_CREDIT } from "../../../../shared/rules/shadowlords-creation-data.ts";
import { SystemCredit } from "./SystemCredit";

describe("SystemCredit", () => {
  it("mostra autores e licença na ficha de Shadowlords", () => {
    render(<SystemCredit systemKey="shadowlords" />);
    const link = screen.getByRole("link", { name: SHADOWLORDS_CREDIT.license });
    expect(link).toHaveAttribute("href", SHADOWLORDS_CREDIT.licenseUrl);
    expect(screen.getByText(SHADOWLORDS_CREDIT.notice)).toBeInTheDocument();
    expect(link.closest("footer")).toHaveTextContent("Horos");
  });

  it("não mostra nada para outros sistemas", () => {
    for (const key of ["vampire-v5", "constructor", null, undefined]) {
      const { container, unmount } = render(<SystemCredit systemKey={key} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});
