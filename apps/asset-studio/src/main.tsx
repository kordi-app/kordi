import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import en from "@/shared/config/messages/en.json";
import ko from "@/shared/config/messages/ko.json";
import { AssetStudio, StudioSessionPreview, StudioLibrary, WorldModelUrls, localPropAiClient, parseStudioWorkshop } from "@/widgets/piano-world/asset-studio";
import "./style.css";

const params = new URLSearchParams(window.location.search);
const locale = params.get("lang") === "en" ? "en" : "ko";
const previewHref = import.meta.env.DEV ? `?preview=session${locale === "en" ? "&lang=en" : ""}` : undefined;
const { character, neonFishing, tailor, home } = locale === "en" ? en : ko;
document.documentElement.lang = locale;
document.title = locale === "en" ? "Kordi 3D Asset Studio" : "Kordi 3D 검수실";

createRoot(document.getElementById("root")!).render(
  <NextIntlClientProvider locale={locale} messages={{ character, neonFishing, tailor, home: { world: { regions: home.world.regions } } }} timeZone="Asia/Seoul">
    <WorldModelUrls source={file => "./world/models/" + file}>
      {params.get("preview") === "library" ?
        <main className="mx-auto min-h-dvh max-w-[1480px] bg-background text-foreground">
          <StudioLibrary locale={locale} standalone={import.meta.env.DEV ? "dev" : "static"} />
        </main> :
        previewHref && params.get("preview") === "session" ? <StudioSessionPreview locale={locale} /> :
        <AssetStudio initialWorkshop={parseStudioWorkshop(params.get("workshop"))} sessionPreviewHref={previewHref}
          aiClient={import.meta.env.DEV ? localPropAiClient : undefined} fishPlateSource={id => "./world/fish/" + id + ".webp"} />}
    </WorldModelUrls>
  </NextIntlClientProvider>,
);
