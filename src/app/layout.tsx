import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "FlowForge Ops — Workflow Automation, Webhook Engine & CRM Hub",
  description:
    "Full-stack Next.js 15 workflow automation platform featuring HMAC-SHA256 webhook verification, idempotency deduplication, interactive DAG builder, execution traces, DLQ retries, and RBAC.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${mono.variable}`}>
      <body className="bg-slate-50 font-sans text-slate-900 antialiased dark:bg-[#090D14] dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
