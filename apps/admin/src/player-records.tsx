import type { ReactNode } from "react";
import messages from "@/shared/config/messages/ko.json";
import { DataTable, DataTableScroll } from "@/shared/ui/data-table";
import { MonoCard } from "@/shared/ui/mono-card";
import type { PlayerDetail } from "./api";

const number = new Intl.NumberFormat("ko-KR");
const seconds = new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });
const difficulty = { EASY: "쉬움", MEDIUM: "보통", HARD: "어려움" };
const course = { CLOUDS: "구름 건반", NIGHT: "밤의 건반", RUINS: "폭풍의 신전" };
const stage = { before: "연습 전", practice: "연습", after: "연습 후", followup: "다음 날" };
const warpNames: Record<string, string> = { plaza: "건반 광장", drums: "드럼 계곡", tower: "종탑", pipes: "파이프 숲", falls: "하프 폭포" };
const lessons: Record<string, { title: string }> = {
  ...messages.accompaniment.lessons,
  popshape: messages.popRoadmap.popshape, poppulse: messages.popRoadmap.poppulse,
  popchart: messages.popRoadmap.popchart, popfg: messages.popRoadmap.popfg,
};
const jazzTitles = messages.accompaniment.jazzCourse;
const jazzKeys = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

function lessonTitle(id: string) {
  if (Object.hasOwn(lessons, id)) return lessons[id].title;
  const jazz = /^j(intro|a|b|long|short)([0-9]|1[01])$/.exec(id);
  return jazz ? `${jazzKeys[Number(jazz[2])]}장조 · ${jazzTitles[jazz[1] as "intro" | "a" | "b" | "long" | "short"]}` : id;
}

function DateCell({ value }: { value: string }) {
  return <time dateTime={value}>{date.format(new Date(value))}</time>;
}

function RecordTable({ title, headers, children }: { title: string; headers: string[]; children: ReactNode }) {
  return <DataTableScroll className="kordi-ops-table-scroll" label={`${title} 표 스크롤`}>
    <DataTable className="kordi-ops-table kordi-ops-record-table" aria-label={title}>
      <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </DataTable>
  </DataTableScroll>;
}

export function PlayerRecords({ records }: { records: PlayerDetail["records"] }) {
  const { quiz, courses, adventure, accompaniment, reading, recentQuiz, review, awakeWarpStones } = records;

  return <>
    <MonoCard as="section" className="kordi-ops-card-content" aria-labelledby="ops-practice-title">
      <h3 id="ops-practice-title">연주·연습 기록</h3>
      <p className="kordi-ops-muted">계정에 저장된 반주와 코드표 연습 결과예요. 자유 연주 녹음은 저장되지 않아요.</p>
      <div className="kordi-ops-record-group">
        <h4>코드 반주</h4>
        {accompaniment.length ? <RecordTable title="코드 반주" headers={["과제", "연주 방식", "최고 코드 성공", "최고 첫 박 성공", "최근 연습 (KST)"]}>
          {accompaniment.map((entry) => <tr key={`${entry.lesson}-${entry.mode}`}>
            <th scope="row">{lessonTitle(entry.lesson)}</th>
            <td>{entry.mode === "guided" ? "건반 안내" : "안내 없이 연주"}</td>
            <td>{number.format(entry.bestMatched)}마디</td>
            <td>{entry.lesson === "popshape" ? "—" : `${number.format(entry.bestOnTime)}마디`}</td>
            <td><DateCell value={entry.lastPracticedAt} /></td>
          </tr>)}
        </RecordTable> : <p className="kordi-ops-muted">저장된 반주 연습이 없어요.</p>}
      </div>
      <div className="kordi-ops-record-group">
        <h4>코드표 읽기</h4>
        {reading.length ? <RecordTable title="코드표 읽기" headers={["단계", "진행", "정시 연주", "시작일 (KST)"]}>
          {reading.map((entry) => <tr key={entry.stage}>
            <th scope="row">{stage[entry.stage]}</th>
            <td>{entry.completed ? "완료" : "진행 중"}</td>
            <td>{entry.completed ? `${number.format(entry.onTime)}/${number.format(entry.measures)}마디` : "—"}</td>
            <td><DateCell value={entry.startedAt} /></td>
          </tr>)}
        </RecordTable> : <p className="kordi-ops-muted">저장된 코드표 읽기가 없어요.</p>}
      </div>
      {review && <div className="kordi-ops-record-group">
        <h4>코드 복습</h4>
        <p className="kordi-ops-muted">
          학습한 코드 {number.format(review.tracked)}개 · 복습할 코드 {number.format(review.due)}개
          {review.lastSeenAt && <> · 최근 학습 <DateCell value={review.lastSeenAt} /></>}
        </p>
      </div>}
    </MonoCard>

    <MonoCard as="section" className="kordi-ops-card-content" aria-labelledby="ops-game-records-title">
      <h3 id="ops-game-records-title">게임 최고 기록</h3>
      {quiz.length || courses.length || adventure ? <RecordTable title="게임 최고 기록" headers={["종류", "최고 기록", "달성일 (KST)"]}>
        {quiz.map((entry) => <tr key={entry.difficulty}>
          <th scope="row">코드 퀴즈 · {difficulty[entry.difficulty]}</th>
          <td>{number.format(entry.score)}점 · {entry.correct}/{entry.questions} 정답</td>
          <td><DateCell value={entry.achievedAt} /></td>
        </tr>)}
        {adventure && <tr>
          <th scope="row">코드 모험</th>
          <td>{number.format(adventure.score)}점 · {number.format(adventure.defeated)}마리 처치 · {seconds.format(adventure.durationMs / 1000)}초</td>
          <td><DateCell value={adventure.achievedAt} /></td>
        </tr>}
        {courses.map((entry) => <tr key={entry.course}>
          <th scope="row">점프 코스 · {course[entry.course]}</th>
          <td>{seconds.format(entry.timeMs / 1000)}초</td>
          <td><DateCell value={entry.achievedAt} /></td>
        </tr>)}
      </RecordTable> : <p className="kordi-ops-muted kordi-ops-empty-note">저장된 게임 기록이 없어요.</p>}
      {!!recentQuiz?.length && <div className="kordi-ops-record-group">
        <h4>최근 코드 퀴즈</h4>
        <RecordTable title="최근 코드 퀴즈" headers={["난이도", "점수", "정답", "시도일 (KST)"]}>
          {recentQuiz.map((entry, index) => <tr key={`${entry.attemptedAt}-${index}`}>
            <th scope="row">{difficulty[entry.difficulty]}</th>
            <td>{number.format(entry.score)}점</td><td>{entry.correct}/{entry.questions}</td>
            <td>{entry.attemptedAt ? <DateCell value={entry.attemptedAt} /> : "—"}</td>
          </tr>)}
        </RecordTable>
      </div>}
    </MonoCard>

    <MonoCard as="section" className="kordi-ops-card-content" aria-labelledby="ops-world-progress-title">
      <h3 id="ops-world-progress-title">월드 진행</h3>
      <div className="kordi-ops-record-group">
        <h4>이동 가능한 워프석</h4>
        {awakeWarpStones?.length ? <ul className="kordi-ops-warp-list">
          {awakeWarpStones.map((stone) => <li key={stone}>{Object.hasOwn(warpNames, stone) ? warpNames[stone] : stone}</li>)}
        </ul> : <p className="kordi-ops-muted">저장된 워프석 정보가 없어요.</p>}
      </div>
    </MonoCard>
  </>;
}
