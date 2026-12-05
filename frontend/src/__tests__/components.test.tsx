import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DemoBanner } from "../components/DemoBanner";
import { EmptyState } from "../components/EmptyState";
import { PermissionDenied } from "../components/PermissionDenied";
import { StatusBadge } from "../components/StatusBadge";
import { AuthProvider } from "../context/AuthContext";
import { computeNormalizedPercentages } from "../pages/DashboardPage";
import { LoginPage } from "../pages/LoginPage";

describe("RAMS UI Components", () => {
  it("renders DemoBanner with non-official record-keeping disclaimer", () => {
    render(<DemoBanner />);
    expect(screen.getByText(/Synthetic Demonstration Environment/i)).toBeInTheDocument();
    expect(screen.getByText(/does not control or configure railway equipment/i)).toBeInTheDocument();
  });

  it("renders StatusBadge with readable label", () => {
    render(<StatusBadge value="PENDING_APPROVAL" />);
    expect(screen.getByText("PENDING APPROVAL")).toBeInTheDocument();
  });

  it("renders EmptyState and PermissionDenied cleanly", () => {
    render(
      <>
        <EmptyState title="No records" description="Try another filter." />
        <PermissionDenied />
      </>,
    );
    expect(screen.getByText("No records")).toBeInTheDocument();
    expect(screen.getByText("Permission Denied")).toBeInTheDocument();
  });

  it("renders LoginPage with quick-fill demo accounts", () => {
    render(
      <AuthProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(screen.getByText("Railway Asset Management System")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByText(/Quick-Fill Demo Role Accounts/i)).toBeInTheDocument();
  });

  it("allocates condition percentages summing to exactly 100%", () => {
    const pcts = computeNormalizedPercentages([1, 2, 2, 2, 1], 8);
    expect(pcts).toEqual([13, 25, 25, 25, 12]);
    expect(pcts.reduce((a, b) => a + b, 0)).toBe(100);
  });
});
