import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "YearLens AI — Your Year, Understood",
  description:
    "Evidence-grounded GenAI Year-in-Review analyst with privacy-first story generation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
