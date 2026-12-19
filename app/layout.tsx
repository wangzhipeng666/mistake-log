import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "行测错题本",
  description: "拍照收录行测错题，按模块整理原题，随时重做和复盘。",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
