import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { AboutDialog } from "@/ui/components/AboutDialog";

describe("AboutDialog", () => {
  it("renders nothing when closed", () => {
    render(<AboutDialog open={false} onClose={() => {}} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the version and developer link when open", () => {
    render(<AboutDialog open onClose={() => {}} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/versión/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /nathan redblur/i })).toHaveAttribute(
      "href",
      "https://nathanredblur.dev/projects/",
    );
  });

  it("links to the privacy policy when open", () => {
    render(<AboutDialog open onClose={() => {}} />);
    expect(screen.getByRole("link", { name: /política de privacidad/i })).toHaveAttribute(
      "href",
      "/privacidad",
    );
  });

  it("calls onClose when the close button is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<AboutDialog open onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: /cerrar/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when Escape is pressed", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<AboutDialog open onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
