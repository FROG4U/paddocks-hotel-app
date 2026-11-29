// The sign-in page is where someone lands the first time they add the admin
// panel to their phone, and what the installed app shows when the session has
// run out, so it has to carry the manifest and the phone chrome too.
export const viewport = {
  themeColor: "#0a416c",
  viewportFit: "cover" as const,
  initialScale: 1,
};

export const metadata = {
  title: "Sign in - The Paddocks Hotel",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Paddocks", statusBarStyle: "black-translucent" as const },
  icons: {
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
