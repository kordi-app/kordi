This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

Geist Mono and Press Start 2P are served from [`public/fonts`](public/fonts), with their license. Pretendard is loaded from its CDN at runtime.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## macOS 데스크톱 앱

Kordi는 macOS에서 Chrome 앱 창으로 실행할 수 있습니다. 앱은 Next.js 웹사이트에 접속하므로 배포 서버 또는 실행 중인 로컬 개발 서버가 필요합니다. Google Chrome을 설치한 Mac에서 실행할 수 있습니다.

빌드에는 Node.js와 Xcode Command Line Tools가 필요합니다. 이 디렉터리에서 실행합니다.

```sh
bash scripts/build-macos-app.sh
open build/Kordi.app
```

`build/Kordi.app`을 Finder에서 더블클릭해도 됩니다. 기본 접속 주소는 `https://kordi.online`입니다. 빌드 결과는 로컬 실행용으로 서명됩니다. 외부 배포용 Developer ID 서명과 공증은 포함되어 있지 않습니다.

로컬 개발에서는 먼저 별도 터미널에서 `pnpm dev`를 실행하고 아래 명령을 사용합니다. 계정과 기록을 확인하려면 Spring API도 실행해야 합니다. API 주소는 `.env.example`을 참고해 설정합니다.

```sh
bash scripts/build-macos-app.sh http://localhost:3000
open "build/Kordi Dev.app"
```

Web MIDI 장치를 연결하면 Chrome에서 해당 사이트의 MIDI 접근 권한을 요청할 수 있습니다. 로그인과 앱 데이터에는 기존 사이트의 Chrome 프로필과 권한이 사용됩니다.
