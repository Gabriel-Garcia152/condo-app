"use client";

import { RequestForm } from "@/components/requests/request-form";

export default function NewRequestPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 p-4 sm:p-6 lg:p-8">
      <RequestForm />
    </div>
  );
}
