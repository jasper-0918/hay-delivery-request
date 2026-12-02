import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Request hay delivery",
  description: "Request hay delivery and see your delivery fee.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
