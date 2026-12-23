import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import InboxPage from "../features/inbox/InboxPage";

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => ({
    data:
      queryKey[0] === "conversations"
        ? [
            {
              id: "conversation-1",
              customer_display_name: "Alex Morgan",
              last_message_preview: "Hello",
              unread_count: 1,
            },
          ]
        : [],
  }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

describe("InboxPage", () => {
  it("switches between the conversation list and selected chat", () => {
    render(<InboxPage />);

    const conversationList = screen.getByText("Conversations").closest("aside")!;
    expect(conversationList).toHaveClass("flex");

    fireEvent.click(screen.getByRole("button", { name: /Alex Morgan/ }));

    const backButton = screen.getByRole("button", {
      name: "Back to conversations",
    });
    const chat = backButton.closest("section")!;
    expect(conversationList).toHaveClass("hidden");
    expect(chat).toHaveClass("flex");

    fireEvent.click(backButton);

    expect(conversationList).toHaveClass("flex");
    expect(chat).toHaveClass("hidden");
  });
});
