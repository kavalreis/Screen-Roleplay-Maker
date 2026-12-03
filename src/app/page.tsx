"use client";

import dynamic from "next/dynamic";

// The editor depends on browser-only APIs (canvas, IndexedDB, clipboard), so it renders on the client only.
const Editor = dynamic(() => import("@/components/Editor"), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-bg text-sm text-muted">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Redmont MC logo" className="h-24 w-auto object-contain" />
      <span className="font-bold uppercase tracking-wide text-neutral-200">SSRP Creator by Redmont MC</span>
      <span>Loading editor…</span>
    </div>
  ),
});

export default function Page() {
  return <Editor />;
}
