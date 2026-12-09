import messages from "@/shared/config/messages/ko.json";
import type { Ref } from "react";
import type { PlayerDetail } from "./api";

const number = new Intl.NumberFormat("ko-KR");
const date = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });
const itemNames: Record<string, string> = {
  ...messages.character.hat,
  ...messages.character.accessory,
  ...messages.character.pet,
  ...Object.fromEntries(Object.entries(messages.tailor.items).map(([id, item]) => [id, item.name])),
};
const appearanceNames = { body: "몸 색", hat: "모자", face: "얼굴", accessory: "장신구", pet: "펫" };
const fashionNames: Record<string, string> = messages.tailor.slots;

function itemName(id: string) {
  return Object.hasOwn(itemNames, id) ? itemNames[id] : id;
}

function fishName(id: string) {
  const fish = messages.neonFishing as Record<string, string>;
  return Object.hasOwn(fish, id) ? fish[id] : id;
}

export function PlayerDetails({ data, titleRef }: { data: PlayerDetail; titleRef: Ref<HTMLHeadingElement> }) {
  const caught = data.fish.reduce((sum, row) => sum + row.caught, 0);
  const owned = [...new Set([...data.wardrobe, ...data.unlocked])];
  const joins = data.player.createdAt && new Date(data.player.createdAt);
  const facts = [
    { label: "항구 주화", amount: number.format(BigInt(data.coins)), unit: "주화" },
    { label: "누적 포획", amount: number.format(caught), unit: "마리" },
    { label: "획득 아이템", amount: number.format(owned.length), unit: "개" },
  ];

  return (
    <article className="kordi-ops-detail" aria-labelledby="profile-title">
      <header className="kordi-ops-profile">
        <p className="kordi-ops-kicker">유저 <span className="kordi-ops-id">#{data.player.id}</span></p>
        <h2 id="profile-title" ref={titleRef} tabIndex={-1}>{data.player.nickname}</h2>
        <p className="kordi-ops-muted">
          {data.player.role === "ADMIN" ? "관리자" : "일반 유저"}
          {joins && !Number.isNaN(joins.getTime()) ? ` · ${date.format(joins)} 가입` : ""}
        </p>
      </header>

      <dl className="kordi-ops-facts" aria-label="보유 현황">
        {facts.map(({ label, amount, unit }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{amount} <small>{unit}</small></dd>
          </div>
        ))}
      </dl>

      <section className="kordi-ops-block" aria-labelledby="fish-title">
        <div className="kordi-ops-section-title">
          <h3 id="fish-title">낚시 기록</h3>
          <span className="kordi-ops-muted">떡밥 {number.format(data.bait)}개</span>
        </div>
        {data.fish.length ? (
          <div className="kordi-ops-table-scroll" role="region" aria-label="낚시 기록 표" tabIndex={0}>
            <table className="kordi-ops-table" aria-labelledby="fish-title">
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
            </table>
          </div>
        ) : <p className="kordi-ops-muted kordi-ops-empty-note">저장된 낚시 기록이 없어요.</p>}
      </section>

      <div className="kordi-ops-cards">
        <section className="kordi-ops-block" aria-labelledby="inventory-title">
          <h3 id="inventory-title">획득 아이템</h3>
          {owned.length ? <ul className="kordi-ops-items">
            {owned.map((id) => <li key={id}>{itemName(id)} <small className="kordi-ops-id">{id}</small></li>)}
          </ul> : <p className="kordi-ops-muted kordi-ops-empty-note">획득한 의상이나 보상 아이템이 없어요.</p>}
        </section>
        <section className="kordi-ops-block" aria-labelledby="equipped-title">
          <h3 id="equipped-title">현재 장착</h3>
          <dl className="kordi-ops-equipment">
            {Object.entries(appearanceNames).map(([slot, label]) => {
              const key = slot as keyof typeof appearanceNames;
              const value = data.appearance[key];
              const labels = messages.character[key] as Record<string, string>;
              return <div key={slot}><dt>{label}</dt><dd>{value ? labels[value] ?? value : "없음"}</dd></div>;
            })}
            {Object.entries(data.equippedFashion).map(([slot, id]) => (
              <div key={slot}><dt>{fashionNames[slot] ?? slot}</dt><dd>{itemName(id)}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </article>
  );
}
