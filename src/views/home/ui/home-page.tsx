import { getTranslations } from "next-intl/server";
import { findMe } from "@/entities/user/server";
import { PianoWorld, type PianoWorldCopy } from "@/widgets/piano-world";

import { HomePracticeLinks } from "./home-practice-links";

/** The multiplayer channel shows account nicknames and gives guests a musical name. */
async function resolvePlayer(adjectives: string[], nouns: string[]) {
  // no session cookie: no API call; API down: a guest after ~3s rather than a stalled page
  const me = await findMe();
  if (me) return { name: me.nickname, isGuest: false, userId: me.id };
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
  return { name: `${pick(adjectives)} ${pick(nouns)}`, isGuest: true };
}

/** Home is the walkable keyboard, filling everything below the app header. */
export async function HomePage() {
  const t = await getTranslations("home.world");
  const accessoryName = await getTranslations("character.accessory");
  const nameAdjectives = t.raw("nameAdjectives") as string[];
  const nameNouns = t.raw("nameNouns") as string[];
  const player = await resolvePlayer(nameAdjectives, nameNouns);

  return (
    <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden overscroll-none">
      <HomePracticeLinks userId={player.userId} />
      <div className="min-h-0 flex-1">
        <PianoWorld
          owner={player.userId === undefined ? "guest" : `member:${player.userId}`}
          playerName={player.name}
          isGuest={player.isGuest}
          copy={{
            emotes: t.raw("emotes") as PianoWorldCopy["emotes"],
            interact: t.raw("interact") as PianoWorldCopy["interact"],
            catReactions: t.raw("catReactions") as string[],
            catLeads: t("catLeads"),
            teacherTips: t.raw("teacherTips") as string[],
            cards: t.raw("cards") as PianoWorldCopy["cards"],
            cardTitle: t("cardTitle"),
            cardPlay: t("cardPlay"),
            close: t("close"),
            wishTitle: t("wishTitle"),
            wishSend: t("wishSend"),
            wishSent: t("wishSent"),
            jukeboxStyle: t.raw("jukeboxStyle") as string,
            jukeboxStyleQuiet: t.raw("jukeboxStyleQuiet") as string,
            loungeStyles: t.raw("loungeStyles") as PianoWorldCopy["loungeStyles"],
            warpStones: t.raw("warpStones") as PianoWorldCopy["warpStones"],
            warpTitle: t("warpTitle"),
            warpUse: t("warpUse"),
            warpHere: t("warpHere"),
            skyFound: t("skyFound"),
            warpAsleep: t("warpAsleep"),
            melodies: {
              twinkle: t("melodies.twinkle"),
              odeToJoy: t("melodies.odeToJoy"),
              maryLamb: t("melodies.maryLamb"),
            },
            melodyNext: t("melodyNext"),
            melodyHint: t.raw("melodyHint") as string,
            melodyDone: t("melodyDone"),
            melodyNextSong: t("melodyNextSong"),
            courseTitle: t("courseTitle"),
            courseHint: t.raw("courseHint") as string,
            nightTitle: t("nightTitle"),
            nightHint: t("nightHint"),
            lagoonTitle: t("lagoonTitle"),
            clockworkTitle: t("clockworkTitle"),
            symphonyTitle: t("symphonyTitle"),
            ruinsTitle: t("ruinsTitle"),
            lagoonHint: t("lagoonHint"),
            clockworkHint: t("clockworkHint"),
            symphonyHint: t("symphonyHint"),
            ruinsHint: t("ruinsHint"),
            dreamTitle: t("dreamTitle"),
            dreamHint: t("dreamHint"),
            dreamReady: t("dreamReady"),
            dreamNote: t.raw("dreamNote") as string,
            whaleSings: t("whaleSings"),
            whalePending: t("whalePending"),
            whaleOffline: t("whaleOffline"),
            whaleUnconfirmed: t("whaleUnconfirmed"),
            whaleOwned: t("whaleOwned"),
            caveDark: t("caveDark"),
            caveLit: t("caveLit"),
            caveRest: t("caveRest"),
            necklaceTitle: t("necklaceTitle"),
            necklaceFound: t("necklaceFound"),
            necklaceGuestNote: t("necklaceGuestNote"),
            necklaceRefused: t("necklaceRefused"),
            statueWakes: t("statueWakes"),
            musicBoxArrive: t("musicBoxArrive"),
            musicBoxDone: t("musicBoxDone"),
            broochTitle: accessoryName("musicbox-brooch"),
            broochFound: t("broochFound"),
            broochUnconfirmed: t("broochUnconfirmed"),
            broochUpdate: t("broochUpdate"),
            courseDone: t("courseDone"),
            nightDone: t("nightDone"),
            regions: {
              hall: t("regions.hall"),
              neon: t("regions.neon"),
              cathedral: t("regions.cathedral"),
              lounge: t("regions.lounge"),
              clouds: t("regions.clouds"),
              night: t("regions.night"),
              lagoon: t("regions.lagoon"),
              clockwork: t("regions.clockwork"),
              symphony: t("regions.symphony"),
              ruins: t("regions.ruins"),
              whale: t("regions.whale"),
              cave: t("regions.cave"),
              musicbox: t("regions.musicbox"),
              salon: t("regions.salon"),
              citadel: t("regions.citadel"),
            },
            regionArrive: {
              hall: t("regionArrive.hall"),
              neon: t("regionArrive.neon"),
              cathedral: t("regionArrive.cathedral"),
              lounge: t("regionArrive.lounge"),
              clouds: t("regionArrive.clouds"),
              night: t("regionArrive.night"),
              lagoon: t("regionArrive.lagoon"),
              clockwork: t("regionArrive.clockwork"),
              symphony: t("regionArrive.symphony"),
              ruins: t("regionArrive.ruins"),
              whale: t("regionArrive.whale"),
              citadel: t("regionArrive.citadel"),
            },
            soundOff: t("soundOff"),
            soundLoading: t("soundLoading"),
            soundOn: t("soundOn"),
            worldDrawing: t("worldDrawing"),
            // Raw templates: "{channel}"/"{count}" are filled in on the client
            channel: t.raw("channel") as string,
            online: t.raw("online") as string,
            connecting: t("connecting"),
            full: t("full"),
            offline: t("offline"),
          }}
        />
      </div>
    </main>
  );
}
