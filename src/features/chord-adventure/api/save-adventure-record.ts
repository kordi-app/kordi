import { bffClient, type ApiSchema } from "@/shared/api";
import type { AdventureRecordResult } from "@/entities/chord-adventure";

/** Start a run: the server notes the time, and later measures the run's length itself. */
export function startAdventureRun(guest = false): Promise<ApiSchema<"AdventureRunResponse">> {
  return bffClient.post(guest ? "guest-play/adventure/start" : "adventure/runs").json<ApiSchema<"AdventureRunResponse">>();
}

export function finishGuestAdventure({ runId, score, defeated }: ApiSchema<"AdventureRecordRequest">) {
  return bffClient.post("guest-play/adventure/finish", {
    json: { id: runId, score, defeated } satisfies ApiSchema<"AdventureFinish">,
  }).json<ApiSchema<"AdventureGrade">>();
}

export function claimGuestAdventure(id: string): Promise<AdventureRecordResult> {
  return bffClient.post("guest-play/adventure/claim", { json: { id } satisfies ApiSchema<"ClaimRequest"> }).json<AdventureRecordResult>();
}

export function saveAdventureRecord(body: ApiSchema<"AdventureRecordRequest">): Promise<AdventureRecordResult> {
  return bffClient.post("adventure/records", { json: body }).json<AdventureRecordResult>();
}
