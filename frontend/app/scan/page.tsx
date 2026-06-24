"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ScanRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/check");
  }, [router]);
  return null;
}
