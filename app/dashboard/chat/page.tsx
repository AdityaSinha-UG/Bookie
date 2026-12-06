// app/dashboard/chat/page.tsx
// The old "Test chat" page was replaced by Chats. Old links land there.
import { redirect } from "next/navigation";

export default function OldTestChat() {
  redirect("/dashboard/chats");
}
