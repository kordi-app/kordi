# Kordi 데스크톱

이 워크스페이스의 루트에서 빌드합니다. 첫 테스트 빌드는 Apple Silicon Mac을 대상으로 합니다.

```sh
pnpm install --frozen-lockfile
pnpm desktop:package
open apps/desktop/build/Kordi-darwin-arm64/Kordi.app
```

설치 번들은 연습 화면과 피아노 샘플을 포함합니다. 코드 반주, 코드 연습, 자유 연주는 서버 연결이나 로그인 없이 실행됩니다. 반주를 끝내면 앱의 사용자 데이터 폴더에 있는 `practice.sqlite`에 모드별 최고 기록이 저장됩니다.

웹은 기존 워크스페이스 루트에서 빌드합니다. 음악 규칙과 반주 진행은 `packages/music`과 `packages/practice`에 둡니다. 반주 화면과 건반 UI는 기존 웹 컴포넌트를 데스크톱에서도 직접 사용합니다. 화면은 하나이고, 탐색 메뉴와 진척도 저장만 플랫폼마다 다릅니다. 데스크톱의 코드 연습과 자유 연주는 아직 웹 전체 화면을 공유하지 않습니다.
