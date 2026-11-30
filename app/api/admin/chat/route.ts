import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentAdmin } from "@/lib/auth";
import { can } from "@/lib/perms";

export const dynamic = "force-dynamic";

/** Everything said in one conversation, plus whether the visitor is still there. */
export async function GET(req: NextRequest) {
  const me = await currentAdmin();
  if (!me || !can(me, "chat")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const id = req.nextUrl.searchParams.get("conversationId") || "";
  if (!id) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const c = await prisma.chatConversation.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Opening it counts as reading it.
  await prisma.chatConversation.update({
    where: { id }, data: { hotelReadAt: new Date() },
  }).catch(() => {});

  return NextResponse.json({
    id: c.id,
    visitorName: c.visitorName,
    visitorEmail: c.visitorEmail,
    visitorPhone: c.visitorPhone,
    topic: c.topic,
    humanJoined: c.humanJoined,
    live: Date.now() - c.lastSeenAt.getTime() < 60000,
    messages: c.messages.map((m) => ({
      role: m.role, text: m.text, createdAt: m.createdAt,
    })),
  });
}

/** The hotel replies. From here on the assistant stays out of it. */
export async function POST(req: NextRequest) {
  const me = await currentAdmin();
  if (!me || !can(me, "chat")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const id = (body.conversationId || "").toString();
  const text = (body.message || "").toString().trim().slice(0, 2000);
  if (!id || !text) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const exists = await prisma.chatConversation.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.chatMessage.create({ data: { conversationId: id, role: "hotel", text } });
  await prisma.chatConversation.update({
    where: { id },
    data: { humanJoined: true, handedOver: true, hotelReadAt: new Date(), updatedAt: new Date() },
  });

  // If they have closed the page, the reply would sit in a window nobody is
  // looking at. Email it instead, which is why we asked for an address.
  const convo = await prisma.chatConversation.findUnique({
    where: { id },
    select: { lastSeenAt: true, visitorEmail: true },
  });
  let emailed = false;
  if (convo?.visitorEmail && Date.now() - convo.lastSeenAt.getTime() > 90000) {
    const { sendChatReplyByEmail } = await import("@/lib/email");
    emailed = await sendChatReplyByEmail(id, text).catch(() => false);
  }

  return NextResponse.json({ ok: true, emailed });
}
