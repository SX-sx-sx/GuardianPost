"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import { FamilyCalendar } from "@/components/FamilyCalendar";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { isOwner, me, User } from "@/lib/api";

export default function CalendarPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    me().then((u) => {
      if (!u) router.replace("/");
      else setUser(u);
    });
  }, [router]);

  const owner = user ? isOwner(user) : false;

  if (!user) return null;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user?.name}
      activePath="/calendar"
      shellClass="calendar-page"
      header={
        <WarmPageHeader
          eyebrow="Family calendar"
          title="Household schedule"
          subtitle={
            owner
              ? "See bill due dates from scans and events for everyone. Filter calendars like Outlook — or add a household-wide reminder."
              : "Your due dates and events in one place. Keep items private or share them with the whole household."
          }
        />
      }
    >
      {user && <FamilyCalendar isOwner={owner} />}
    </AuthenticatedLayout>
  );
}
