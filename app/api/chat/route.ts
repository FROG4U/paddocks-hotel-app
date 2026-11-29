import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { aiConfigured, buildHotelBrief, chatReply, type ChatTurn } from "@/lib/ai";

export const dynamic = "force-dynamic";

// A visitor cannot send more than this in one conversation. Stops a single
// tab running up a bill, and no genuine enquiry needs more.
const MAX_TURNS = 30;

// And no more than this from one address per hour, so nobody can open a
// hundred conversations and run up the API bill.
const PER_IP_PER_HOUR = 60;
const seen = new Map<string, number[]>();

function overLimit(ip: string) {
  const now = Date.now();
  const cutoff = now - 60 * 60 * 1000;
  const hits = (seen.get(ip) || []).filter((t) => t > cutoff);
  hits.push(now);
  seen.set(ip, hits);
  if (seen.size > 5000) seen.clear(); // keep the map from growing forever
  return hits.length > PER_IP_PER_HOUR;
}

export async function POST(req: NextRequest) {
  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  if (!s?.chatEnabled) {
    return NextResponse.json({ error: "Chat is switched off." }, { status: 404 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim()
    || req.headers.get("x-real-ip") || "unknown";
  if (overLimit(ip)) {
    return NextResponse.json({
      reply: `We have chatted a lot today. Please call us on ${s.phone} or email ${s.email} and the team will help.`,
      conversationId: null,
    });
  }

  let payload: {
    action?: string;
    conversationId?: string;
    message?: string;
    name?: string;
    email?: string;
    phone?: string;
    topic?: string;
  };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const clean = (v: unknown, max = 120) => (v || "").toString().trim().slice(0, max);

  // ── Starting a chat: the visitor has said who they are and what it is about ──
  if (payload.action === "start") {
    const name = clean(payload.name, 80);
    const email = clean(payload.email, 160);
    const phone = clean(payload.phone, 40);
    const topic = clean(payload.topic, 60);

    if (!name) return NextResponse.json({ error: "Please tell us your name." }, { status: 400 });
    if (!email && !phone) {
      return NextResponse.json({ error: "Please leave an email address or a phone number." }, { status: 400 });
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: "That email address does not look right." }, { status: 400 });
    }

    const conversation = await prisma.chatConversation.create({
      data: { visitorName: name, visitorEmail: email, visitorPhone: phone, topic, lastSeenAt: new Date() },
    });

    // Tell the hotel straight away: someone is waiting, with their details.
    const { pushNewChat } = await import("@/lib/push");
    pushNewChat(conversation.id).catch(() => {});

    const opener = topic
      ? `Hello ${name.split(" ")[0]}, happy to help with ${topic.toLowerCase()}. What would you like to know?`
      : `Hello ${name.split(" ")[0]}, how can we help?`;
    await prisma.chatMessage.create({
      data: { conversationId: conversation.id, role: "assistant", text: opener },
    });

    return NextResponse.json({ conversationId: conversation.id, reply: opener });
  }

  const text = (payload.message || "").toString().trim().slice(0, 2000);
  if (!text) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const conversation = payload.conversationId
    ? await prisma.chatConversation.findUnique({
        where: { id: payload.conversationId },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      })
    : null;
  if (!conversation) {
    return NextResponse.json({ error: "That chat has expired. Please start a new one." }, { status: 410 });
  }

  if (conversation.messages.filter((m) => m.role === "user").length >= MAX_TURNS) {
    return NextResponse.json({
      reply: `We have covered a lot here. Please call us on ${s.phone} or email ${s.email} and a member of the team will pick it up.`,
      conversationId: conversation.id,
    });
  }

  await prisma.chatMessage.create({
    data: { conversationId: conversation.id, role: "user", text },
  });
  await prisma.chatConversation.update({
    where: { id: conversation.id },
    data: { lastSeenAt: new Date(), updatedAt: new Date() },
  });

  const { pushNewChat } = await import("@/lib/push");
  pushNewChat(conversation.id, text).catch(() => {});

  // Once a person from the hotel has joined, the assistant keeps quiet. Two
  // voices answering the same guest reads as a mess, and the person is better.
  if (conversation.humanJoined) {
    return NextResponse.json({
      conversationId: conversation.id, reply: null, waiting: true, humanJoined: true,
    });
  }

  if (!aiConfigured()) {
    // Say "we will get back to you" once. Repeating it after every line is
    // worse than silence: it reads like talking to a broken machine, and it
    // buries what the guest actually said under the same paragraph.
    if (conversation.handedOver) {
      return NextResponse.json({
        conversationId: conversation.id, reply: null, waiting: true, humanJoined: false,
      });
    }
    await prisma.chatConversation.update({
      where: { id: conversation.id }, data: { handedOver: true },
    });
    const reply =
      `Thanks ${(conversation.visitorName || "").split(" ")[0] || "very much"}, I have passed that to the team ` +
      `and someone will reply right here. Keep this window open and you will see it. ` +
      `If it is urgent, please call ${s.phone}.`;
    await prisma.chatMessage.create({
      data: { conversationId: conversation.id, role: "assistant", text: reply },
    });
    return NextResponse.json({ conversationId: conversation.id, reply, waiting: true });
  }

  const history: ChatTurn[] = [
    ...conversation.messages
      .filter((m) => m.role !== "hotel")
      .map((m) => ({ role: m.role as "user" | "assistant", text: m.text })),
    { role: "user", text },
  ];

  let reply: string;
  try {
    const brief = await buildHotelBrief();
    reply = await chatReply(history, brief, s.chatName);
  } catch {
    reply = `Sorry, I am having trouble just now. Please call us on ${s.phone} or email ${s.email}.`;
  }

  await prisma.chatMessage.create({
    data: { conversationId: conversation.id, role: "assistant", text: reply },
  });
  await prisma.chatConversation.update({
    where: { id: conversation.id }, data: { updatedAt: new Date() },
  });

  return NextResponse.json({ conversationId: conversation.id, reply });
}

/**
 * The visitor's end of the line.
 *
 * Polled while the chat window is open: it hands back anything said since
 * the visitor last looked, and marks them as still being on the page so the
 * hotel can see a green light against a live conversation.
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("conversationId") || "";
  const after = req.nextUrl.searchParams.get("after") || "";
  if (!id) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const since = after ? new Date(after) : new Date(0);
  const conversation = await prisma.chatConversation.findUnique({
    where: { id },
    select: { id: true, humanJoined: true },
  });
  if (!conversation) return NextResponse.json({ messages: [], gone: true });

  const messages = await prisma.chatMessage.findMany({
    where: { conversationId: id, createdAt: { gt: since }, role: { in: ["assistant", "hotel"] } },
    orderBy: { createdAt: "asc" },
    select: { role: true, text: true, createdAt: true },
  });

  // Touch presence without churning updatedAt, which orders the hotel's list.
  await prisma.chatConversation.update({
    where: { id }, data: { lastSeenAt: new Date() },
  }).catch(() => {});

  return NextResponse.json({ messages, humanJoined: conversation.humanJoined });
}
