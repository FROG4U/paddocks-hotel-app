import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Hero from "@/components/Hero";
import { getRoom, getSettings } from "@/lib/data";
import Image from "next/image";
import { prisma } from "@/lib/prisma";
import { nightlyFrom } from "@/lib/booking";
import OfferPrice from "@/components/OfferPrice";
import { offerPrices } from "@/lib/offers";
import { breadcrumbJsonLd, JsonLd, pageMetadata, roomJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [room, s] = await Promise.all([getRoom(slug), getSettings()]);
  if (!room) return {};
  return pageMetadata({
    settings: s,
    title: room.metaTitle || `${room.name} - ${s.siteName}`,
    description: room.metaDescription || room.shortDesc || s.metaDescription,
    keywords: room.keywords,
    path: `/rooms/${slug}`,
    image: room.heroImage,
  });
}

export default async function RoomPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [room, s] = await Promise.all([getRoom(slug), getSettings()]);
  if (!room) notFound();

  // Rooms that can be booked online go straight to the booking page for that room.
  const [units, images, { prices }] = await Promise.all([
    prisma.roomUnit.count({ where: { roomId: room.id, active: true } }),
    prisma.roomImage.findMany({ where: { roomId: room.id }, orderBy: { order: "asc" } }),
    offerPrices([room]),
  ]);
  // Set only while an advertised discount really lowers this room's rate.
  const offer = prices.get(room.id) ?? null;
  const builtinReady = s.bookingMode === "builtin" && room.bookable && room.basePrice > 0 && units > 0;
  const viaInnRoad = s.bookingMode === "innroad" && !!s.innRoadUrl;
  const online = builtinReady || viaInnRoad;
  const bookHref = online ? (builtinReady ? `/book?room=${room.slug}` : "/book") : s.bookCtaHref;
  const bookLabel = online ? "Check availability" : s.bookCtaLabel;

  return (
    <>
      <JsonLd data={roomJsonLd(s, room)} />
      <JsonLd data={breadcrumbJsonLd(s, [{ name: "Our Rooms", path: `/rooms/${room.slug}` }, { name: room.name, path: `/rooms/${room.slug}` }])} />
      <Hero
        eyebrow={room.heroEyebrow}
        title={room.name}
        image={room.heroImage}
        ctaLabel={bookLabel}
        ctaHref={bookHref}
      />
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-6 text-center">
          {offer ? (
            <p className="text-lg text-ink/70 mb-6">
              <OfferPrice base={room.basePrice} offer={offer} size="large" suffix="per night" />
            </p>
          ) : nightlyFrom(room) ? (
            <p className="text-2xl font-display text-gold mb-6">{nightlyFrom(room)}</p>
          ) : null}
          <div className="prose-body text-lg text-ink/80 leading-relaxed">
            {(room.description || room.shortDesc)
              .split("\n")
              .filter(Boolean)
              .map((p, i) => <p key={i}>{p}</p>)}
          </div>
          {room.bedType && <p className="mt-6 text-ink/60">{room.bedType} · sleeps {room.maxGuests}</p>}
          {builtinReady && (
            <>
              <p className="mt-6 text-sm text-ink/50">Check in from {s.checkInTime} · check out by {s.checkOutTime}</p>
            </>
          )}
          <a href={bookHref}
            className="inline-block mt-6 bg-navy text-white nav-link px-10 py-4 rounded-sm hover:bg-navy/90 transition">
            {bookLabel}
          </a>
        </div>
      </section>

      {images.length > 0 && (
        <section className="bg-cream py-14">
          <div className="mx-auto max-w-[1140px] px-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {images.map((img) => (
                <figure key={img.id}>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg shadow-sm">
                    <Image src={img.url} alt={img.caption || room.name} fill className="object-cover"
                      sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 360px" />
                  </div>
                  {img.caption && <figcaption className="text-sm text-ink/60 mt-2">{img.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
