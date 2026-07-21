import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import React from "react";
import { SyncIndicator } from "@/ui/components/SyncIndicator";

describe("SyncIndicator", () => {
  it("shows 'Sincronizado' when status is sincronizado", () => {
    render(<SyncIndicator status="sincronizado" />);
    expect(screen.getByText("Sincronizado")).toBeInTheDocument();
  });

  it("shows pending count when status is pendiente", () => {
    render(<SyncIndicator status="pendiente" pendingCount={3} />);
    expect(screen.getByText("3 pendientes")).toBeInTheDocument();
  });

  it("shows singular form for 1 pending", () => {
    render(<SyncIndicator status="pendiente" pendingCount={1} />);
    expect(screen.getByText("1 pendiente")).toBeInTheDocument();
  });

  it("shows 'Pendiente' when status is pendiente without count", () => {
    render(<SyncIndicator status="pendiente" />);
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
  });

  it("shows 'Sin conexión' when status is sin_conexion", () => {
    render(<SyncIndicator status="sin_conexion" />);
    expect(screen.getByText("Sin conexión")).toBeInTheDocument();
  });

  it("shows 'Error de sincronización' when status is error", () => {
    render(<SyncIndicator status="error" />);
    expect(screen.getByText("Error de sincronización")).toBeInTheDocument();
  });

  it("has accessible role status", () => {
    render(<SyncIndicator status="sincronizado" />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
