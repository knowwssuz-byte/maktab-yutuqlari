import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "./style.css";
export const metadata: Metadata = {
  title: "Maktab yutuqlari",
  description: "Maktab o‘quvchilarining yutuqlari va sertifikatlari portali.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz-Latn">
      <body>{children}</body>
    </html>
  );
}
