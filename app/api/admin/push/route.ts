import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentAdmin } from "@/lib/auth";
import { pushPublicKey, sendTestTo } from "@/lib/push";

export const dynamic = "force-dynamic";

/** What this person's devices look like right now. */
export async function GET() {
  const me = await currentAdmin();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const devices = await prisma.pushDevice.findMany({
    where: { adminId: me.id },
    select: { endpoint: true, label: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ publicKey: pushPublicKey(), devices });
}

/** Remember a device, or send it a test notification. */
export async function POST(req: Request) {
  const me = await currentAdmin();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const b = await req.json().catch(() => ({}));

  if (b.test) {
    const sent = await sendTestTo(me.id);
    return NextResponse.json(
      sent ? { ok: true } : { error: "No device is set up on this account yet." },
      { status: sent ? 200 : 400 }
    );
  }

  const sub = b.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return NextResponse.json({ error: "That device did not send a usable subscription." }, { status: 400 });
  }

  await prisma.pushDevice.upsert({
    where: { endpoint: sub.endpoint },
    update: { adminId: me.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, label: String(b.label || "") },
    create: {
      adminId: me.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      label: String(b.label || ""),
    },
  });
  return NextResponse.json({ ok: true });
}

/** Turn notifications off on this device. */
export async function DELETE(req: Request) {
  const me = await currentAdmin();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const endpoint = String(b.endpoint || "");
  if (endpoint) await prisma.pushDevice.deleteMany({ where: { endpoint, adminId: me.id } });
  return NextResponse.json({ ok: true });
}
