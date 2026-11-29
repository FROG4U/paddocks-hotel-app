import Link from "next/link";
import { deleteConversationAction } from "@/lib/actions";
import ChatThread from "./ChatThread";

export const dynamic = "force-dynamic";

export default async function ChatThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div>
      <Link href="/admin/chat" className="hidden md:inline-block text-sm text-ink/55 hover:text-navy mb-3">
        ← All chats
      </Link>

      <ChatThread id={id} />

      <form action={deleteConversationAction} className="mt-4">
        <input type="hidden" name="id" value={id} />
        <button className="text-xs font-semibold border border-red-300 text-red-700 rounded px-3 py-1.5 hover:bg-red-50">
          Delete this chat
        </button>
      </form>
    </div>
  );
}
