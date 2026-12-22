import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { CommandPalette, type PaletteAction } from "../components/CommandPalette";
import { ConfirmModal } from "../components/ConfirmModal";
import { ExecutiveSummaryBar } from "../components/ExecutiveSummaryBar";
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

  it("closes CommandPalette on Escape and returns null for Sparkline with < 2 points", () => {
    const onClose = vi.fn();
    render(
      <CommandPalette
        open={true}
        onClose={onClose}
        actions={[{ id: "sec", label: "Security Auditor", category: "Nav", onSelect: vi.fn() }]}
      />
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    const { container } = render(<Sparkline data={[42]} color="#38bdf8" height={26} />);
    expect(container.querySelector("polyline")).toBeNull();
  });

  it("renders ExecutiveSummaryBar KPIs and navigates on click", async () => {
    vi.spyOn(api, "getEndpoints").mockResolvedValue([
      { id: 1, name: "API", url: "https://api", method: "GET", expected_status: 200, region: "eu-north-1", last_status_code: 200, last_latency_ms: 25, is_up: true, uptime_pct: 99.9, last_checked_at: "" },
    ] as never);
    vi.spyOn(api, "getAwsInstances").mockResolvedValue({
      region: "eu-north-1",
      mock_mode: true,
      instances: [{ id: "i-1", name: "web-1", type: "t3.micro", state: "running", az: "eu-north-1a", cpu_percent: 20, monthly_cost_usd: 10 }],
    } as never);
    vi.spyOn(api, "getSecurityAudit").mockResolvedValue({ score: 92 } as never);
    vi.spyOn(api, "getDrift").mockResolvedValue({ total_drifts: 0 } as never);
    vi.spyOn(api, "getIncidents").mockResolvedValue([
      { id: 1, priority: "P1", status: "Open" },
      { id: 2, priority: "P2", status: "Resolved" },
    ] as never);
    vi.spyOn(api, "getFinOps").mockResolvedValue({ forecast_eom_usd: 1250, monthly_budget_usd: 1500 } as never);

    const onNavigate = vi.fn();
    render(
      <I18nProvider>
        <ExecutiveSummaryBar onNavigate={onNavigate} refreshSignal={0} />
      </I18nProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("1/1")).toBeInTheDocument();
      expect(screen.getByText("92%")).toBeInTheDocument();
      expect(screen.getByText("1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("92%"));
    expect(onNavigate).toHaveBeenCalledWith("security");
    vi.restoreAllMocks();
  });

  it("propagates API JSON detail errors on HTTP 401/403 responses", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Access denied (RBAC): role 'viewer' lacks permission." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(api.deleteIncident(1)).rejects.toThrow("Access denied (RBAC): role 'viewer' lacks permission.");
    fetchSpy.mockRestore();
  });

  it("handles RBAC viewer/sre/admin tokens on apiRequest headers", async () => {
    localStorage.setItem("cloudops_jwt_token", "test-jwt-token");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await api.getIncidents();
    const callInit = fetchSpy.mock.calls[0]?.[1];
    expect((callInit?.headers as Record<string, string>)?.Authorization).toBe("Bearer test-jwt-token");
    localStorage.removeItem("cloudops_jwt_token");
    fetchSpy.mockRestore();
  });
});
