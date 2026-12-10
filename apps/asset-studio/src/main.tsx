import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import en from "@/shared/config/messages/en.json";
import ko from "@/shared/config/messages/ko.json";
import { AssetStudio, StudioSessionPreview, WorldModelUrls, localPropAiClient, parseStudioWorkshop } from "@/widgets/piano-world/asset-studio";
import "./style.css";

const params = new URLSearchParams(window.location.search);
const locale = params.get("lang") === "en" ? "en" : "ko";
const previewHref = import.meta.env.DEV ? `?preview=session${locale === "en" ? "&lang=en" : ""}` : undefined;
const { character, neonFishing, tailor, home } = locale === "en" ? en : ko;
const fishImages = import.meta.glob<string>([
  "../../../public/world/fish/*.webp",
  "../../../public/world/fish/*.svg",
], { query: "?url", import: "default", eager: true });
const worldModelFiles = import.meta.glob<string>("../../../public/world/models/*.glb", {
  query: "?url", import: "default", eager: true,
});
const worldModels = new Map(Object.entries(worldModelFiles).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1), url]));
const resolveWorldModel = (file: string) => worldModels.get(file);
const fishPlates = new Map(Object.entries(fishImages).map(([path, url]) => [
  path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf(".")), url,
]));
document.documentElement.lang = locale;
document.title = locale === "en" ? "Kordi 3D Asset Studio" : "Kordi 3D 검수실";

createRoot(document.getElementById("root")!).render(
  <NextIntlClientProvider locale={locale} messages={{ character, neonFishing, tailor, home: { world: { regions: home.world.regions } } }} timeZone="Asia/Seoul">
    <WorldModelUrls source={resolveWorldModel}>
      {previewHref && params.get("preview") === "session" ? <StudioSessionPreview locale={locale} /> :
      <AssetStudio initialWorkshop={parseStudioWorkshop(params.get("workshop"))} sessionPreviewHref={previewHref}
        aiClient={import.meta.env.DEV ? localPropAiClient : undefined}
        fishPlateSource={(fish) => fishPlates.get(fish)} />}
    </WorldModelUrls>
  </NextIntlClientProvider>,
);
