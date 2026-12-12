import messages from "@/shared/config/messages/ko.json";
import type { Ref } from "react";
import { buttonVariants } from "@/shared/ui/button-variants";
import { DataTable, DataTableScroll } from "@/shared/ui/data-table";
import { MonoCard } from "@/shared/ui/mono-card";
import type { PlayerDetail } from "./api";
import { PlayerAvatar } from "./player-avatar";
import { PlayerRecords } from "./player-records";

const number = new Intl.NumberFormat("ko-KR");
const date = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });
const itemNames: Record<string, string> = {
  ...messages.character.hat,
  ...messages.character.accessory,
  ...messages.character.pet,
  ...Object.fromEntries(Object.entries(messages.tailor.items).map(([id, item]) => [id, item.name])),
};

function itemName(id: string) {
  return Object.hasOwn(itemNames, id) ? itemNames[id] : id;
}

function fishName(id: string) {
  const labels: Record<string, unknown> = messages.neonFishing;
  const name = Object.hasOwn(labels, id) ? labels[id] : undefined;
  return typeof name === "string" ? name : id;
}

export function PlayerDetails({ data, titleRef }: { data: PlayerDetail; titleRef: Ref<HTMLHeadingElement> }) {
  const caught = data.fish.reduce((sum, row) => sum + row.caught, 0);
  const owned = [...new Set([...data.wardrobe, ...data.unlocked])];
  const joins = data.player.createdAt && new Date(data.player.createdAt);
  const facts = [
    { label: "노트 잔액", amount: number.format(BigInt(data.coins)), unit: "노트" },
    { label: "누적 포획", amount: number.format(caught), unit: "마리" },
    { label: "획득 아이템", amount: number.format(owned.length), unit: "개" },
  ];

  return (
    <article className="kordi-ops-detail" aria-labelledby="profile-title">
      <MonoCard className="kordi-ops-profile kordi-ops-player-head">
        <header>
          <p className="kordi-ops-kicker">유저 <span className="kordi-ops-id">#{data.player.id}</span></p>
          <h2 id="profile-title" ref={titleRef} tabIndex={-1}>{data.player.nickname}</h2>
          <p className="kordi-ops-muted">
            {data.player.role === "ADMIN" ? "관리자" : "일반 유저"}
            {joins && !Number.isNaN(joins.getTime()) ? ` · ${date.format(joins)} 가입` : ""}
          </p>
          <dl className="kordi-ops-facts" aria-label="보유 현황">
            {facts.map(({ label, amount, unit }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{amount} <small>{unit}</small></dd>
              </div>
            ))}
          </dl>
          {data.records && <nav aria-label="플레이어 상세 빠른 이동" className="kordi-ops-profile-links">
            <a className={buttonVariants({ variant: "outline", size: "sm" })} href="#ops-practice-title">연주·연습</a>
            <a className={buttonVariants({ variant: "outline", size: "sm" })} href="#ops-game-records-title">게임 기록</a>
            <a className={buttonVariants({ variant: "outline", size: "sm" })} href="#ops-world-progress-title">월드 진행</a>
          </nav>}
        </header>
        <section className="kordi-ops-avatar" aria-labelledby="ops-avatar-title">
          <h3 id="ops-avatar-title">캐릭터 모습</h3>
          <PlayerAvatar data={data} />
        </section>
      </MonoCard>

      {data.records ? <PlayerRecords records={data.records} /> : (
        <p className="kordi-ops-muted" role="status">운영 API에서 아직 게임·연주 기록을 제공하지 않아요.</p>
      )}

      <MonoCard as="section" className="kordi-ops-card-content" aria-labelledby="fish-title">
        <div className="kordi-ops-section-title">
          <h3 id="fish-title">낚시 기록</h3>
          <span className="kordi-ops-muted">떡밥 {number.format(data.bait)}개</span>
        </div>
        {data.fish.length ? (
          <DataTableScroll className="kordi-ops-table-scroll" label="낚시 기록 표 스크롤">
            <DataTable className="kordi-ops-table" aria-labelledby="fish-title">
              <thead><tr>
                <th scope="col">어종</th><th scope="col">보유</th><th scope="col">포획</th>
                <th scope="col">기증</th><th scope="col">모형</th>
              </tr></thead>
              <tbody>{data.fish.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{fishName(row.id)} <small className="kordi-ops-id">{row.id}</small></th>
                  <td>{number.format(row.held)}</td><td>{number.format(row.caught)}</td>
                  <td>{row.donated ? "완료" : "없음"}</td><td>{row.model ? "보유" : "없음"}</td>
                </tr>
              ))}</tbody>
            </DataTable>
          </DataTableScroll>
        ) : <p className="kordi-ops-muted kordi-ops-empty-note">저장된 낚시 기록이 없어요.</p>}
      </MonoCard>

      <MonoCard as="section" className="kordi-ops-card-content" aria-labelledby="inventory-title">
        <h3 id="inventory-title">획득 아이템</h3>
        {owned.length ? <ul className="kordi-ops-items">
          {owned.map((id) => <li key={id}>{itemName(id)} <small className="kordi-ops-id">{id}</small></li>)}
        </ul> : <p className="kordi-ops-muted kordi-ops-empty-note">획득한 의상이나 보상 아이템이 없어요.</p>}
      </MonoCard>
    </article>
  );
}
