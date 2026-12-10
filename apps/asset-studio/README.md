# Kordi 3D 검사소

`client`에서 `pnpm studio`를 실행합니다. 검사소 상단의 **세션 미리보기**를 열면 기존 편집 탭을 유지한 채 Codex에서 보낸 모델을 볼 수 있습니다.

1. `kordi_studio.preview_workspace`에서 GLB를 내보낼 폴더와 화면 주소를 확인합니다.
2. Blender MCP로 제작할 때는 이 Mac에서 Blender를 열고, Codex에 모델을 편집한 뒤 해당 폴더에 독립 실행형 GLB로 내보내 달라고 요청합니다. Sculta MCP의 `eval` 또는 `export`도 사용할 수 있습니다.
3. `kordi_studio.preview_glb`에 파일명과 선택적으로 제목을 전달합니다. 열린 화면이 새로고침 없이 갱신됩니다.

미리보기는 로컬 개발 서버에서만 동작합니다. 검수 폴더는 Git에 올리지 않으며, 미리보기를 바꿔도 게임 에셋에는 반영되지 않습니다.

### Blender 도구함 예제

편집 원본은 [workshop-toolbox.blend](../../art/piano-world/workshop-toolbox.blend), 내보낸 모델은 [workshop-toolbox.glb](../../public/world/models/workshop-toolbox.glb)입니다. Blender에서 원본을 열면 황동 손잡이의 곡선과 양쪽 고정부를 따로 수정할 수 있습니다.

새 Mac에서 연결하려면 Blender에 [MCP for Blender 애드온](https://github.com/ahujasid/mcp-for-blender)을 설치하고 활성화합니다. `uvx`와 Codex CLI를 설치한 환경에서 `client` 디렉터리에서 아래 명령을 실행하고 새 Codex 세션을 엽니다.

```sh
codex mcp add blender --env DISABLE_TELEMETRY=true -- "$(command -v uvx)" --python 3.12 --from mcp-for-blender==2.5.2 mcp-for-blender
codex mcp add kordi_studio -- "$(command -v node)" "$PWD/apps/asset-studio/preview-mcp.mjs"
```
