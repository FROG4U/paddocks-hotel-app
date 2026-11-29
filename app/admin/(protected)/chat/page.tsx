import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { aiConfigured } from "@/lib/ai";
import { Card } from "@/components/admin/fields";

export const dynamic = "force-dynamic";

function when(d: Date) {
  const today = new Date().toLocaleDateString("en-GB", { timeZone: "Europe/London" });
  const his = d.toLocaleDateString("en-GB", { timeZone: "Europe/London" });
  return his === today
    ? d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });
}

export default async function ChatAdminPage() {
  const [s, conversations] = await Promise.all([
    prisma.siteSettings.findUnique({ where: { id: 1 } }),
    prisma.chatConversation.findMany({
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
    }),
  ]);

  const ai = aiConfigured();
  const now = Date.now();
  const live = conversations.filter((c) => now - c.lastSeenAt.getTime() < 60000);

  return (
    <div>
      <h1 className="font-display text-[26px] sm:text-3xl text-navy mb-1">Chat</h1>
      <p className="text-ink/60 mb-6">
        People talking to you through the website. Open one to reply; they see it straight away.
      </p>

      {live.length > 0 && (
        <div className="mb-5 rounded-xl border border-green-300 bg-green-50 px-4 py-3">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-green-800">
            <span className="w-2 h-2 rounded-full bg-green-600 animate-pulse" />
            {live.length} {live.length === 1 ? "person is" : "people are"} on the site right now
          </p>
        </div>
      )}

      {conversations.length === 0 ? (
        <p className="text-sm text-ink/50 bg-white rounded-xl border border-black/10 p-6">
          Nobody has used the chat yet.
        </p>
      ) : (
        <ul className="bg-white rounded-xl border border-black/10 divide-y divide-black/5 overflow-hidden mb-8">
          {conversations.map((c) => {
            const isLive = now - c.lastSeenAt.getTime() < 60000;
            const last = c.messages[0];
            const unread = !c.hotelReadAt || c.updatedAt > c.hotelReadAt;
            return (
              <li key={c.id}>
                <Link href={`/admin/chat/${c.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-cream/60">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${
                    isLive ? "bg-green-500 animate-pulse" : unread ? "bg-gold" : "bg-transparent"
                  }`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={`truncate ${unread ? "text-navy font-semibold" : "text-ink/75"}`}>
                        {c.visitorName || "Website visitor"}
                      </span>
                      {c.topic && <span className="text-xs text-ink/45 shrink-0 hidden sm:inline">{c.topic}</span>}
                      {isLive && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-green-700 shrink-0">
                          live
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-sm text-ink/50">
                      {last ? (last.role === "user" ? "" : last.role === "hotel" ? "You: " : "Assistant: ") + last.text : "No messages yet"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-ink/40 tabular-nums">{when(c.updatedAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2 mb-6">
        <div className="bg-white rounded-xl border border-black/10 p-5">
          <p className="text-sm font-medium text-navy mb-1">Widget</p>
          <p className="text-xs text-ink/60">{s?.chatEnabled ? "Showing on the website" : "Hidden"}</p>
          <Link href="/admin/settings" className="text-xs underline text-ink/50">Change in Settings</Link>
        </div>
        <div className="bg-white rounded-xl border border-black/10 p-5">
          <p className="text-sm font-medium text-navy mb-1">Assistant</p>
          <p className="text-xs text-ink/60">
            {ai
              ? "Answering until you join a conversation"
              : "No API key, so every chat waits for you"}
          </p>
        </div>
      </div>

      {!ai && (
        <Card title="Let the assistant answer first">
          <p className="text-sm text-ink/70">
            Without an API key every chat waits for a person. Add{" "}
            <code className="bg-cream px-1 rounded">ANTHROPIC_API_KEY</code> in Plesk under Node.js,
            Custom environment variables, then restart the app. The same key powers the SEO writer.
          </p>
        </Card>
      )}
    </div>
  );
}
