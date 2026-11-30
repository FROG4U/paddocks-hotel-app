import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { markMessageAction, emptySpamAction, readAllMessagesAction } from "@/lib/actions";
import { sweepUnscored } from "@/lib/spam-sweep";
import { replyToMessageAction } from "@/lib/actions";

export const dynamic = "force-dynamic";

/**
 * The inbox.
 *
 * Every message used to be fully open on the page, so twenty enquiries meant
 * a long scroll and no way to see what was waiting. Now each one is a single
 * line, newest first, grouped by when it came in, and opens where it sits
 * when you want to read it.
 */

const LONDON = "Europe/London";

function time(d: Date) {
  return d.toLocaleTimeString("en-GB", { timeZone: LONDON, hour: "2-digit", minute: "2-digit" });
}
function date(d: Date) {
  return d.toLocaleDateString("en-GB", { timeZone: LONDON, day: "numeric", month: "short", year: "numeric" });
}
function dayKey(d: Date) {
  return d.toLocaleDateString("en-GB", { timeZone: LONDON, day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "22 Nov" - the year is already on the heading above it. */
function dayMonth(d: Date) {
  return d.toLocaleDateString("en-GB", { timeZone: LONDON, day: "numeric", month: "short" });
}

/**
 * "Today", "Yesterday", then whole months.
 *
 * It used to be one heading per day, so an inbox that gets a couple of
 * enquiries a week was mostly headings: nine of them to show nine messages.
 * Today and tomorrow's work still deserve their own line; everything older
 * is easier to scan gathered under the month it came in.
 */
function groupName(d: Date) {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  if (dayKey(d) === dayKey(now)) return "Today";
  if (dayKey(d) === dayKey(yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-GB", { timeZone: LONDON, month: "long", year: "numeric" });
}

function preview(body: string) {
  const one = body.replace(/\s+/g, " ").trim();
  return one.length > 95 ? one.slice(0, 95).replace(/\s\S*$/, "") + "..." : one;
}

export default async function MessagesPage({ searchParams }:
  { searchParams: Promise<{ show?: string; emptied?: string; ok?: string; error?: string }> }) {
  const { show, emptied, ok, error } = await searchParams;
  const view = show === "archived" ? "archived" : show === "spam" ? "spam" : "inbox";

  const where =
    view === "archived" ? { archived: true, spam: false }
    : view === "spam" ? { spam: true }
    : { archived: false, spam: false };

  // Anything that arrived before the spam check existed gets looked at once.
  const justFiled = await sweepUnscored();

  const [messages, unread, archivedCount, spamCount] = await Promise.all([
    prisma.message.findMany({
      where, orderBy: { createdAt: "desc" }, take: 300,
      include: { replies: { orderBy: { createdAt: "asc" } } },
    }),
    prisma.message.count({ where: { read: false, archived: false, spam: false } }),
    prisma.message.count({ where: { archived: true, spam: false } }),
    prisma.message.count({ where: { spam: true } }),
  ]);

  // Newest first, gathered under the month they arrived (see groupName).
  const groups: { label: string; items: typeof messages }[] = [];
  for (const m of messages) {
    const label = groupName(m.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(m);
    else groups.push({ label, items: [m] });
  }

  const back = `/admin/messages${view === "inbox" ? "" : `?show=${view}`}`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h1 className="font-display text-[26px] sm:text-3xl text-navy">Messages</h1>
        <nav className="text-sm flex gap-1">
          <Tab href="/admin/messages" on={view === "inbox"} label="Inbox" count={unread} highlight />
          <Tab href="/admin/messages?show=spam" on={view === "spam"} label="Spam" count={spamCount} />
          <Tab href="/admin/messages?show=archived" on={view === "archived"} label="Archived" count={archivedCount} />
        </nav>
      </div>

      <p className="text-ink/60 mb-5">
        {view === "spam"
          ? "Marketing and scam messages, kept out of your way. Nothing here was emailed to you."
          : view === "archived"
          ? "Enquiries you have dealt with."
          : "Enquiries from the contact form and the chat window. Click one to read it."}
      </p>

      {justFiled > 0 && (
        <p className="mb-4 rounded-md bg-cream border border-gold/40 text-sm px-4 py-3 text-ink/80">
          Moved {justFiled} older message{justFiled === 1 ? "" : "s"} to Spam. Have a look through
          the Spam tab before emptying it, in case anything genuine is in there.
        </p>
      )}

      {ok && (
        <p className="mb-4 rounded-md bg-green-600 text-white text-sm px-4 py-3">✓ {ok}</p>
      )}
      {error && (
        <p className="mb-4 rounded-md bg-red-600 text-white text-sm px-4 py-3">{error}</p>
      )}
      {emptied === "1" && (
        <p className="mb-4 rounded-md bg-green-600 text-white text-sm px-4 py-3">Spam emptied.</p>
      )}

      {view === "inbox" && unread > 0 && (
        <form action={readAllMessagesAction} className="mb-4">
          <button className="text-xs text-ink/60 hover:text-navy hover:underline">
            Mark all {unread} as read
          </button>
        </form>
      )}

      {view === "spam" && spamCount > 0 && (
        <form action={emptySpamAction} className="mb-4 bg-white border border-black/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink/70">
            Have a quick look down the list first. Anything genuine, press <strong>Not spam</strong> and
            it goes back to your inbox.
          </p>
          <button className="bg-accent text-white text-sm font-semibold rounded-md px-4 py-2 hover:opacity-90">
            Delete all {spamCount} spam
          </button>
        </form>
      )}

      {messages.length === 0 && (
        <p className="text-sm text-ink/50 bg-white rounded-xl border border-black/10 p-6">
          {view === "spam" ? "No spam. "
            : view === "archived" ? "Nothing archived yet."
            : "No messages yet. They will appear here as soon as someone uses the contact form."}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.label} className="mb-5">
          <h2 className="sticky top-14 md:top-0 z-10 -mx-4 px-4 sm:mx-0 sm:px-0 py-1.5 bg-[#faf7f2]
                         text-xs uppercase tracking-wider text-ink/40 flex items-baseline gap-2">
            <span>{g.label}</span>
            <span className="normal-case tracking-normal text-ink/30">
              {g.items.length}
              {view === "inbox" && g.items.some((m) => !m.read) &&
                ` · ${g.items.filter((m) => !m.read).length} unread`}
              {view === "inbox" && g.items.some((m) => !m.repliedAt && m.email) &&
                ` · ${g.items.filter((m) => !m.repliedAt && m.email).length} not answered`}
            </span>
          </h2>
          <ul className="bg-white rounded-xl border border-black/10 divide-y divide-black/5 overflow-hidden">
            {g.items.map((m) => (
              <li key={m.id}>
                <details className="group">
                  <summary className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-cream/60 list-none">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.read || view !== "inbox" ? "bg-transparent" : "bg-gold"}`} />
                    <span className={`shrink-0 w-32 truncate text-sm ${m.read ? "text-ink/70" : "text-navy font-semibold"}`}>
                      {m.name}
                    </span>
                    {m.repliedAt && (
                      <span title={`Replied ${date(m.repliedAt)}`}
                        className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold uppercase
                                   tracking-wide text-green-700 bg-green-100 rounded-full pl-1 pr-1.5 py-0.5">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
                          strokeLinecap="round" strokeLinejoin="round" className="w-2.5 h-2.5">
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                        Replied
                      </span>
                    )}
                    <span className="shrink-0 hidden sm:inline text-xs text-ink/50 w-28 truncate">
                      {m.subject || "Enquiry"}
                    </span>
                    <span className="flex-1 min-w-0 truncate text-sm text-ink/50">{preview(m.body)}</span>
                    {m.source === "chat" && (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-ink/40 border border-black/10 rounded px-1.5 py-0.5">chat</span>
                    )}
                    <span className="shrink-0 text-xs text-ink/40 tabular-nums">
                      {g.label === "Today" || g.label === "Yesterday" ? time(m.createdAt) : dayMonth(m.createdAt)}
                    </span>
                  </summary>

                  <div className="px-4 pb-4 pt-1 border-t border-black/5 bg-cream/30">
                    <p className="text-xs text-ink/50 mb-3">
                      {date(m.createdAt)} at {time(m.createdAt)}
                      {m.email ? <> · <a href={`mailto:${m.email}`} className="underline">{m.email}</a></> : null}
                      {m.phone ? <> · <a href={`tel:${m.phone.replace(/\s/g, "")}`} className="underline">{m.phone}</a></> : null}
                    </p>

                    {m.spam && m.spamReason && (
                      <p className="text-xs text-amber-900 bg-amber-100 rounded px-3 py-2 mb-3">
                        Filed as spam: {m.spamReason}.
                      </p>
                    )}

                    <p className="text-sm text-ink/80 whitespace-pre-line leading-relaxed mb-4">{m.body}</p>

                    {m.replies.length > 0 && (
                      <div className="mb-4 space-y-2">
                        {m.replies.map((r) => (
                          <div key={r.id} className="rounded-lg border border-green-300 bg-green-50 px-3 py-2.5">
                            <p className="text-[11px] uppercase tracking-wide text-green-800 font-semibold mb-1">
                              {r.delivered ? "You replied" : "Reply saved but not sent"}
                              {r.sentBy && ` · ${r.sentBy}`} · {date(r.createdAt)} at {time(r.createdAt)}
                            </p>
                            <p className="text-sm text-ink/80 whitespace-pre-line">{r.body}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {!m.spam && (
                      m.email ? (
                        <form action={replyToMessageAction} className="mb-4">
                          <input type="hidden" name="id" value={m.id} />
                          <label className="block text-xs font-semibold uppercase tracking-wide text-ink/45 mb-1.5">
                            {m.replies.length ? "Send another reply" : `Reply to ${m.name.split(" ")[0]}`}
                          </label>
                          <textarea name="body" rows={3} required
                            placeholder={`Write your reply. It goes to ${m.email} from reception@, and a copy is kept here.`}
                            className="w-full border border-black/15 rounded-lg px-3 py-2.5 text-sm bg-white
                                       focus:outline-none focus:ring-2 focus:ring-navy" />
                          <button className="mt-2 bg-navy text-white text-sm font-semibold rounded-md px-5 py-2 hover:bg-navy/90">
                            Send reply
                          </button>
                        </form>
                      ) : (
                        <p className="mb-4 text-xs text-ink/55 bg-cream/60 border border-black/10 rounded px-3 py-2">
                          {m.name} left no email address{m.phone ? `, so give them a ring on ${m.phone}` : ""}.
                        </p>
                      )
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {m.spam
                        ? <Act id={m.id} act="notspam" label="Not spam" back={back} />
                        : <>
                            <Act id={m.id} act={m.read ? "unread" : "read"} label={m.read ? "Mark unread" : "Mark read"} back={back} />
                            {m.archived
                              ? <Act id={m.id} act="restore" label="Back to inbox" back={back} />
                              : <Act id={m.id} act="archive" label="Archive" back={back} />}
                            <Act id={m.id} act="spam" label="This is spam" back={back} />
                          </>}
                      <Act id={m.id} act="delete" label="Delete" back={back} danger />
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {messages.length >= 300 && (
        <p className="text-xs text-ink/40">Showing the most recent 300.</p>
      )}
    </div>
  );
}

function Tab({ href, on, label, count, highlight }:
  { href: string; on: boolean; label: string; count: number; highlight?: boolean }) {
  return (
    <Link href={href}
      className={`px-3 py-1.5 rounded-md ${on ? "bg-navy text-white" : "text-ink/60 hover:text-navy"}`}>
      {label}
      {count > 0 && (
        <span className={`ml-1.5 text-xs rounded-full px-1.5 py-0.5 ${
          on ? "bg-white/20" : highlight ? "bg-gold text-navy font-semibold" : "bg-black/10"}`}>
          {count}
        </span>
      )}
    </Link>
  );
}

function Act({ id, act, label, back, danger }:
  { id: string; act: string; label: string; back: string; danger?: boolean }) {
  return (
    <form action={markMessageAction} className="inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="do" value={act} />
      <input type="hidden" name="back" value={back} />
      <button className={`text-xs ${danger ? "text-accent" : "text-ink/50"} hover:underline`}>{label}</button>
    </form>
  );
}
