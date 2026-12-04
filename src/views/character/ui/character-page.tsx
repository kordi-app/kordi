import { useTranslations } from "next-intl";
import { HarborInventory } from "@/widgets/piano-world";
import { SectionHeader } from "@/shared/ui/section-header";

export function CharacterPage({ userId }: { userId: number }) {
  const t = useTranslations("character");
  return (
    <main className="px-page-x py-page-y md:px-page-x-wide md:py-page-y-wide">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-5 md:mb-7">
          <SectionHeader as="h1" size="lg">{t("title")}</SectionHeader>
        </header>
        <HarborInventory owner={`member:${userId}`} />
      </div>
    </main>
  );
}
