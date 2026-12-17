# Kordi 3D 검사소

`client`에서 `pnpm studio`를 실행합니다. 검사소 상단의 **세션 미리보기**를 열면 기존 편집 탭을 유지한 채 Codex에서 보낸 모델을 볼 수 있습니다.

1. `kordi_studio.preview_workspace`에서 GLB를 내보낼 폴더와 화면 주소를 확인합니다.
2. Blender MCP로 제작할 때는 이 Mac에서 Blender를 열고, Codex에 모델을 편집한 뒤 해당 폴더에 독립 실행형 GLB로 내보내 달라고 요청합니다. Sculta MCP의 `eval` 또는 `export`도 사용할 수 있습니다.
3. `kordi_studio.preview_glb`에 파일명과 선택적으로 제목을 전달합니다. 열린 화면이 새로고침 없이 갱신됩니다.

미리보기는 로컬 개발 서버에서만 동작합니다. 검수 폴더는 Git에 올리지 않으며, 미리보기를 바꿔도 게임 에셋에는 반영되지 않습니다.

### 조명 검수와 PNG 저장

[세션 미리보기](http://127.0.0.1:6010/?preview=session)에서 **내 GLB 열기**를 누르면 메시와 텍스처를 내장한 24MB 이하 GLB를 검사할 수 있습니다. 파일은 현재 탭에서 열립니다. **세션 모델 보기**로 최신 MCP 모델에 돌아갑니다. AI 초안, 소품 조립, 가로등 작업 화면에서도 **검수 및 렌더**로 내보낼 GLB를 확인할 수 있습니다.

- **검수표 PNG**는 정면·사선·측면·후면을 스튜디오·노을·야간 조명으로 촬영해 12컷을 한 장에 담습니다. 환경광 반사는 미리보기와 검수표에 적용됩니다. 하단에서 모델의 삼각형 수, 재질, 텍스처, 정점 색상이 있는 메시 비율과 변형 이름을 확인합니다.
- **Full HD 렌더**는 현재 각도와 조명 프리셋으로 로컬 Blender Cycles에서 1920×1080 PNG를 만듭니다. 전체 모델이 들어오도록 구도를 다시 맞춥니다. 고유한 스튜디오 조명과 AgX를 사용하므로 미리보기와 색·반사가 다를 수 있습니다. **투명 배경**을 켜면 바닥도 제거됩니다.
- 로컬 서버는 한 번에 한 건만 렌더하며, 취소하거나 2분이 지나면 Blender를 종료합니다. 작업 폴더는 처리 후 삭제됩니다.

Blender 4.5 LTS로 확인했습니다. macOS에서는 `/Applications/Blender.app/Contents/MacOS/Blender`, 다른 환경에서는 PATH의 `blender`를 사용합니다. 설치 위치가 다르면 `KORDI_BLENDER`에 실행 파일의 절대 경로를 설정한 후 서버를 시작합니다. 백그라운드 렌더에는 Blender MCP가 필요하지 않습니다.

### Blender 도구함 예제

편집 원본은 [workshop-toolbox.blend](../../art/piano-world/workshop-toolbox.blend), 내보낸 모델은 [workshop-toolbox.glb](../../public/world/models/workshop-toolbox.glb)입니다. Blender에서 원본을 열면 황동 손잡이의 곡선과 양쪽 고정부를 따로 수정할 수 있습니다.

새 Mac에서 연결하려면 Blender에 [MCP for Blender 애드온](https://github.com/ahujasid/mcp-for-blender)을 설치하고 활성화합니다. `uvx`와 Codex CLI를 설치한 환경에서 `client` 디렉터리에서 아래 명령을 실행하고 새 Codex 세션을 엽니다.

```sh
codex mcp add blender --env DISABLE_TELEMETRY=true -- "$(command -v uvx)" --python 3.12 --from mcp-for-blender==2.5.2 mcp-for-blender
codex mcp add kordi_studio -- "$(command -v node)" "$PWD/apps/asset-studio/preview-mcp.mjs"
```

### 에셋 라이브러리와 최신화

[에셋 라이브러리](http://127.0.0.1:6010/?preview=library)는 `public/world` 아래의 GLB를 재귀적으로 찾습니다. 개발 서버는 파일 변경 시 목록 캐시를 비우고 열린 화면은 3초마다 변경을 확인합니다. 같은 경로의 파일을 교체해도 내용 해시로 새 버전을 구분합니다. 게임 장면은 실제 게임 컴포넌트를 가져오므로 소스 수정 시 Vite가 갱신합니다. 독립 정적 배포판은 `pnpm studio:build`로 다시 빌드합니다.

목록에서 여러 GLB를 선택하고 **선택 렌더**를 누르세요. 빠른 렌더는 1280×960 PNG, 로컬 Blender Cycles는 1920×1080 PNG를 만듭니다. [운영 검사소 사용법](../admin/README.md#게임-에셋-라이브러리)

### 게임 렌더링 실측

**1 MiB 이상**은 다운로드 용량 기준입니다. GLB 한 파일에 여러 단계의 LOD가 들어가거나 한 부품이 장면에서 반복될 수 있어 원본 삼각형 수와 용량만으로 최적화 대상을 정하지 않습니다. 원본 지오메트리 버퍼는 GLB의 정점·인덱스·모프 데이터를 담은 버퍼 뷰를 중복 없이 합산합니다. 텍스처와 런타임 복사본 등 실제 GPU 메모리 사용량은 포함하지 않습니다.

1. 게임에서 확인할 장면을 연 뒤 **F3 → 에셋 측정 (3초) → 에셋 JSON 저장**을 누릅니다.
2. 라이브러리의 **F3 기록 열기**에서 파일을 선택합니다. 현재 탭에서만 읽으며 같은 경로의 모델을 연결합니다. 모델을 수정하면 다시 측정하세요.
3. **실측 삼각형 순**과 **실측 드로우콜 순**으로 비교하고 상세 패널에서 화면·그림자·보조 카메라별 평균을 확인합니다. 비중의 분모는 코드로 생성한 지형 등 출처를 특정할 수 없는 작업까지 합한 월드 전체입니다. 각 평균에는 해당 모델을 그리지 않은 프레임도 포함합니다.

메시 인스턴스는 화면에 그린 부품 단위입니다. 나무 한 그루가 줄기와 잎으로 나뉘면 두 개가 될 수 있습니다. LOD 수치는 명시적으로 쌍을 이루는 상세·간소화 부품만 집계합니다. 프레임 간격과 CPU 평균, 최근 GPU 표본은 장면 전체의 값입니다. 실제 병목은 같은 기기와 시점, 인원, 화질에서 수정 전후를 비교해 판단하세요.
