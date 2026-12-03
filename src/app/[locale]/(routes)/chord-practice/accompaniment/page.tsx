import { findMe } from "@/entities/user/server";
import { localizedMetadata } from "@/shared/config/i18n/metadata";
import { AccompanimentPage } from "@/views/accompaniment";

export const generateMetadata = localizedMetadata("accompaniment");

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string | string[] }>;
}) {
  const [{ lesson }, user] = await Promise.all([searchParams, findMe()]);
  const initialLesson = typeof lesson === "string" ? lesson : undefined;
  return <AccompanimentPage key={initialLesson} userId={user?.id} initialLesson={initialLesson} />;
}
