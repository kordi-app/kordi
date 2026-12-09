# Kordi Admin

독립 Next.js 앱입니다. 관리자 계정으로 유저를 검색하고 주화, 낚시 기록, 획득 아이템, 장착 상태를 조회합니다.
게임 웹에 이 앱을 마운트하지 않으며, 기존 Spring API와 DB는 그대로 사용합니다. 재화·아이템을 수정하는 기능은 없습니다.

## 별도 Vercel 프로젝트

같은 GitHub 저장소를 **새 Vercel 프로젝트**에 연결합니다. 기존 게임 프로젝트의 설정은 바꾸지 않습니다.

| 설정 | 값 |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `apps/admin` |
| Include source files outside of the Root Directory | 켜기. 공유 UI와 워크스페이스 패키지를 함께 빌드합니다. |
| Install / Build Command | 기본값 |
| `ADMIN_WEB_ORIGIN` | 예시 `https://kordi-admin.vercel.app`. 실제 프로젝트의 고정 주소를 사용합니다. |
| `KORDI_API_ORIGIN` | `https://api.kordi.online` |

두 환경변수는 **Production**에 서버 환경변수로 등록합니다. `NEXT_PUBLIC_` 접두어를 붙이지 않습니다.
환경변수를 바꾼 뒤에는 새로 배포합니다. 일회성 Preview URL을 Spring의 관리자 콜백으로 추가하지 않습니다.

### 기존 GCP VM

1. VM 배포 폴더의 `.env`에 Vercel과 같은 `ADMIN_WEB_ORIGIN`을 추가합니다. 빈 값이면 관리자 로그인 시작 주소는 비활성화됩니다.
2. 새 Spring 이미지를 배포합니다. 이미 새 이미지가 실행 중이라면 `.env` 변경을 적용하려고 `./dc up -d --no-deps --force-recreate --pull never api`로 API만 재생성합니다.
3. 기존 Kordi 계정 중 관리자로 승인한 계정의 ID와 Google 계정을 대조하고, 기존 DB 운영 절차에 따라 `users.role`을 `ADMIN`으로 지정합니다. 관리자를 자동 생성하거나 승격하는 API는 없습니다.
4. Vercel 프로덕션 주소에서 관리자 계정 로그인과 조회가 되는지, 일반 계정은 거부되는지 확인합니다.

**Google OAuth 시크릿을 Vercel에 넣지 않습니다.** Google은 계속 기존 Spring 콜백(`/login/oauth2/code/google`)으로 돌아옵니다.
Spring이 서명한 OAuth 요청에서 게임과 관리자 로그인을 구분한 뒤, 관리자 로그인인 경우에만 고정된 어드민 주소의 `/api/auth/callback`으로 이어줍니다.
기존 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, 게임의 프론트 콜백 주소는 바꾸지 않습니다.

## 인증 경계

- 관리자 앱의 호스트 전용 HttpOnly 쿠키로만 관리자 세션을 사용합니다. API 응답을 브라우저나 CDN에 캐시하지 않습니다.
- Spring은 관리자 로그인 코드와 세션을 게임 토큰과 별도의 저장소에 둡니다. 일반 게임 토큰은 계정 역할이 `ADMIN`이어도 관리자 API에서 거부합니다.
- 관리자 구글 로그인에서는 기존 사용자만 확인합니다. 새로운 Kordi 계정을 만들거나 게임 리프레시 토큰을 변경하지 않습니다.
- 관리자의 역할을 DB에서 회수하면 보유 중인 세션으로도 조회가 거부됩니다. 관리자 세션은 30분 후 만료되고, 로그아웃하면 서버에서 폐기됩니다. VM의 API 재시작 후에는 다시 로그인합니다.
- 게임 웹의 BFF는 `/api/backend/admin/*`를 전달하지 않습니다. 어드민 브라우저에서 Spring으로 직접 교차 출처 호출하는 방식도 쓰지 않습니다.

## 로컬 검증

`pnpm admin:dev`로 `http://localhost:3011`에서 실행합니다. 로컬 Spring의 `ADMIN_WEB_ORIGIN`은 `http://localhost:3011`로 설정합니다.

```bash
# client
pnpm admin:build
pnpm exec playwright test --config playwright.admin.config.ts

# server
./gradlew test --tests '*AdminPlayerFlowTest' --tests '*OAuth2LoginFlowTest'
```

브라우저 테스트는 로컬 테스트 API를, Spring 통합 테스트는 임시 MySQL과 모의 Google 응답을 사용합니다. 운영 계정이나 DB를 변경하지 않습니다.
