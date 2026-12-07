import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import en from "@/shared/config/messages/en.json";
import ko from "@/shared/config/messages/ko.json";
import { AssetStudio } from "@/widgets/piano-world/asset-studio";
import catModelUrl from "../../../public/world/models/piano-tabby.glb?url";
import "./style.css";

const params = new URLSearchParams(window.location.search);
const locale = params.get("lang") === "en" ? "en" : "ko";
const { character, neonFishing, tailor, home } = locale === "en" ? en : ko;
const fishPlates = import.meta.glob<string>("../../../public/world/fish/*.webp", { query: "?url", import: "default", eager: true });
document.documentElement.lang = locale;
document.title = locale === "en" ? "Kordi 3D Asset Studio" : "Kordi 3D 검수실";

createRoot(document.getElementById("root")!).render(
  <NextIntlClientProvider locale={locale} messages={{ character, neonFishing, tailor, home: { world: { regions: home.world.regions } } }} timeZone="Asia/Seoul">
    <AssetStudio startWorkshop={params.get("workshop") === "lamp"}
      catModelUrl={catModelUrl} fishPlateSource={(fish) => fishPlates[`../../../public/world/fish/${fish}.webp`]} />
  </NextIntlClientProvider>,
);
