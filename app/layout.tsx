import type { Metadata } from "next";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AuthProvider } from "./components/providers/AuthProvider";
import { MotionProvider } from "./components/providers/MotionProvider";
import { IdentityProvider } from "./components/providers/identity-provider";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { Analytics } from "@vercel/analytics/react";
import "@fontsource-variable/instrument-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Loopin — Have you been Loopin?",
    template: "%s · Loopin",
  },
  description:
    "Start a conversation without your name. If it resonates, claim it—or leave it anonymous.",
  icons: {
    icon: "/logo.svg",
    shortcut: "/logo.svg",
    apple: "/logo.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createServerSupabaseClient();

  // Validate user on server for security
  await supabase.auth.getUser();

  return (
    <html lang="en">
      <body className="antialiased">
        <AuthProvider initialSession={null}>
          <MotionProvider>
            <IdentityProvider>
              <div className="app-shell">
                <Header />
                <main>{children}</main>
                <Footer />
              </div>
            </IdentityProvider>
          </MotionProvider>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
