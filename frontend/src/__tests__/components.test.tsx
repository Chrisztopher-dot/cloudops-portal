import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette, type PaletteAction } from "../components/CommandPalette";
import { ConfirmModal } from "../components/ConfirmModal";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { Sparkline } from "../components/Sparkline";
import { I18nProvider } from "../i18n/I18nContext";

describe("CloudOps Portal UI Components", () => {
  it("renders ConfirmModal and fires confirm/cancel callbacks", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        open={true}
        title="Simulera HTTP 503?"
        message="Detta aktiverar Chaos-läge."
        confirmLabel="Aktivera"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText("Simulera HTTP 503?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Aktivera"));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("filters CommandPalette actions by search query and invokes selected action", () => {
    const onSelectFinOps = vi.fn();
    const onClose = vi.fn();
    const actions: PaletteAction[] = [
      { id: "obs", label: "Gå till Live Observability", category: "Navigering", onSelect: vi.fn() },
      { id: "fin", label: "Gå till Cloud FinOps & Costs", category: "Navigering", onSelect: onSelectFinOps },
    ];

    render(<CommandPalette open={true} onClose={onClose} actions={actions} />);

    const input = screen.getByPlaceholderText(/Search module/i);
    fireEvent.change(input, { target: { value: "FinOps" } });

    expect(screen.queryByText("Gå till Live Observability")).not.toBeInTheDocument();
    const match = screen.getByText("Gå till Cloud FinOps & Costs");
    expect(match).toBeInTheDocument();

    fireEvent.click(match);
    expect(onSelectFinOps).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders Sparkline SVG polyline when given >= 2 data points", () => {
    const { container } = render(<Sparkline data={[12, 24, 18, 42]} color="#38bdf8" height={26} />);
    const polyline = container.querySelector("polyline");
    expect(polyline).not.toBeNull();
    expect(polyline?.getAttribute("stroke")).toBe("#38bdf8");
  });

  it("defaults to English and switches to Swedish via flag LanguageSwitcher", () => {
    localStorage.clear();
    render(
      <I18nProvider>
        <LanguageSwitcher />
      </I18nProvider>
    );

    const trigger = screen.getByRole("button", { name: /Language/i });
    expect(trigger).toHaveTextContent("EN");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByText("Svenska"));
    expect(screen.getByRole("button", { name: /Språk/i })).toHaveTextContent("SV");
  });
});
